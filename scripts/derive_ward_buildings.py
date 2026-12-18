"""Per-ward building footprint and height from Google Open Buildings 2.5D Temporal (2023).

Usage:
  python -I scripts/derive_ward_buildings.py plan  MANIFEST_DIR            # lists tiles, HEADs sizes
  python -I scripts/derive_ward_buildings.py run   MANIFEST_DIR WORK_DIR   # downloads one tile at a time, reads it, deletes it

Needs numpy, rasterio. MANIFEST_DIR holds the Earth Engine manifests (39_2023.json, 3b_2023.json).
WORK_DIR must be a new empty folder. Each tile is downloaded, reduced to a 10 m grid, then deleted.
Bands: 1 building_fractional_count, 2 building_height (m above ground), 3 building_presence (0..1).
Overlapping tiles: a 10 m cell is taken from the first tile that has data for it.
"""
import json, math, os, sys, urllib.request, hashlib
import numpy as np
import rasterio
from rasterio import features
from rasterio.transform import from_origin
from rasterio.windows import Window

CELL = 10.0
PRES = 0.5
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WARDS = os.path.join(ROOT, 'data', 'delhi_wards_infra.geojson')
OUT = os.path.join(ROOT, 'data', 'staged', 'open_buildings_ward_heights', 'ward_buildings_2023.json')


def utm43(lat, lon):
    a = 6378137.0; f = 1 / 298.257223563; k0 = 0.9996; e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    lon0 = math.radians(75 + 0); phi = math.radians(lat); lam = math.radians(lon)
    N = a / math.sqrt(1 - e2 * math.sin(phi) ** 2); T = math.tan(phi) ** 2; C = ep2 * math.cos(phi) ** 2; A = math.cos(phi) * (lam - lon0)
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * phi) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * math.sin(6 * phi))
    x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (M + N * math.tan(phi) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24 + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y


def load_wards():
    g = json.load(open(WARDS, encoding='utf-8'))
    shapes = []; nos = []
    for i, f in enumerate(g['features']):
        geom = f['geometry']
        polys = [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']
        rings = [[[*utm43(lat, lon)] for lon, lat in ring] for poly in polys for ring in poly[:1]]
        for r in rings:
            shapes.append(({'type': 'Polygon', 'coordinates': [r]}, i + 1))
        nos.append(f['properties']['Ward_No'])
    xs = [p[0] for s, _ in shapes for p in s['coordinates'][0]]; ys = [p[1] for s, _ in shapes for p in s['coordinates'][0]]
    x0 = math.floor(min(xs) / CELL) * CELL; y1 = math.ceil(max(ys) / CELL) * CELL
    w = int(math.ceil((max(xs) - x0) / CELL)); h = int(math.ceil((y1 - min(ys)) / CELL))
    tr = from_origin(x0, y1, CELL, CELL)
    ids = features.rasterize(shapes, out_shape=(h, w), transform=tr, fill=0, dtype='int32')
    return nos, ids, tr, (x0, y1, w, h)


def tiles(mdir):
    out = []
    for fn in sorted(os.listdir(mdir)):
        if not fn.endswith('.json'):
            continue
        m = json.load(open(os.path.join(mdir, fn)))
        pre = m['uriPrefix'].replace('gs://open-buildings-temporal-data/', 'https://storage.googleapis.com/open-buildings-temporal-data/')
        assert '/v1/geotiffs/' in pre, pre
        for ts in m['tilesets']:
            for s in ts['sources']:
                t = s['affineTransform']; d = s['dimensions']
                bx0 = t['translateX']; by1 = t['translateY']
                bx1 = bx0 + t['scaleX'] * d['width']; by0 = by1 + t['scaleY'] * d['height']
                out.append((pre + s['uris'][0], (bx0, by0, bx1, by1), t['scaleX'], d))
    return out


def needed(mdir, ids, tr):
    h, w = ids.shape; x0 = tr.c; y1 = tr.f
    res = []
    for uri, (bx0, by0, bx1, by1), sc, d in tiles(mdir):
        c0 = max(0, int((bx0 - x0) // CELL)); c1 = min(w, int(math.ceil((bx1 - x0) / CELL)))
        r0 = max(0, int((y1 - by1) // CELL)); r1 = min(h, int(math.ceil((y1 - by0) / CELL)))
        if c0 < c1 and r0 < r1 and (ids[r0:r1, c0:c1] > 0).any():
            res.append((uri, (bx0, by0, bx1, by1), sc, d))
    return res


def head(uri):
    r = urllib.request.Request(uri, method='HEAD')
    with urllib.request.urlopen(r, timeout=60) as x:
        return int(x.headers['Content-Length'])


def main():
    mode, mdir = sys.argv[1], sys.argv[2]
    nos, ids, tr, (x0, y1, w, h) = load_wards()
    need = needed(mdir, ids, tr)
    if mode == 'plan':
        tot = 0
        for uri, *_ in need:
            n = head(uri); tot += n
        print('tiles', len(need), 'total bytes', tot)
        return
    work = sys.argv[3]
    assert os.path.isdir(work) and not os.listdir(work), 'WORK_DIR must be new and empty'
    # per 10 m cell: footprint fraction, mean height of building pixels
    foot = np.full((h, w), np.nan, np.float32); hgt = np.full((h, w), np.nan, np.float32)
    log = []
    for k, (uri, (bx0, by0, bx1, by1), sc, d) in enumerate(need):
        p = os.path.join(work, 'tile.tif')
        urllib.request.urlretrieve(uri, p)
        sha = hashlib.sha256(open(p, 'rb').read()).hexdigest(); size = os.path.getsize(p)
        f = int(round(CELL / sc))  # source pixels per cell
        with rasterio.open(p) as ds:
            assert abs(ds.transform.a - sc) < 1e-6 and ds.count >= 3
            ox = ds.transform.c; oy = ds.transform.f
            # cell grid aligned to global grid; read strips of whole cells
            gc0 = max(0, int(math.ceil((bx0 - x0) / CELL))); gc1 = min(w, int((bx1 - x0) // CELL))
            gr0 = max(0, int(math.ceil((y1 - by1) / CELL))); gr1 = min(h, int((y1 - by0) // CELL))
            for r in range(gr0, gr1, 50):
                re = min(gr1, r + 50)
                if not (ids[r:re, gc0:gc1] > 0).any():
                    continue
                py0 = int(round((y1 - r * CELL - oy) / -sc)); px0 = int(round((x0 + gc0 * CELL - ox) / sc))
                nr = (re - r) * f; nc = (gc1 - gc0) * f
                win = Window(px0, py0, nc, nr)
                a = ds.read([2, 3], window=win, boundless=False, masked=False)
                hh = a[0]; pr = a[1]
                ok = (hh != -99) & (pr != -99) & np.isfinite(hh) & np.isfinite(pr)
                b = ok & (pr >= PRES)
                nrr = re - r; ncc = gc1 - gc0
                bb = b.reshape(nrr, f, ncc, f); okk = ok.reshape(nrr, f, ncc, f)
                cnt_b = bb.sum(axis=(1, 3)); cnt_ok = okk.sum(axis=(1, 3))
                hs = np.where(b, hh, 0).reshape(nrr, f, ncc, f).sum(axis=(1, 3))
                fr = np.where(cnt_ok > 0, cnt_b / (f * f), np.nan).astype(np.float32)
                mh = np.where(cnt_b > 0, hs / np.maximum(cnt_b, 1), 0).astype(np.float32)
                tgtf = foot[r:re, gc0:gc1]; tgth = hgt[r:re, gc0:gc1]
                new = np.isnan(tgtf) & ~np.isnan(fr)
                tgtf[new] = fr[new]; tgth[new] = mh[new]
        os.remove(p)
        log.append({'uri': uri, 'bytes': size, 'sha256': sha})
        print(k + 1, '/', len(need), uri, size, flush=True)
    res = []
    for i, no in enumerate(nos):
        m = ids == i + 1
        n = int(m.sum()); fr = foot[m]; hh = hgt[m]
        okc = ~np.isnan(fr)
        cov = float(okc.sum()) / n if n else 0
        area_km2 = n * CELL * CELL / 1e6
        fa = np.where(okc, fr, 0) * CELL * CELL  # building footprint m2 per cell
        foot_m2 = float(fa.sum()); vol = float((fa * np.where(okc, hh, 0)).sum())
        bcells = okc & (fr > 0)
        mean_h = float((fa * hh)[bcells].sum() / fa[bcells].sum()) if bcells.any() and fa[bcells].sum() > 0 else None
        res.append({'Ward_No': no, 'cellsKm2': round(area_km2, 3), 'coverage': round(cov, 3),
                    'footprintKm2': round(foot_m2 / 1e6, 4), 'builtShare': round(foot_m2 / (n * CELL * CELL), 4) if n else None,
                    'meanBuildingHeightM': round(mean_h, 2) if mean_h is not None else None,
                    'volumeMillionM3': round(vol / 1e6, 3)})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({'source': 'Google Open Buildings 2.5D Temporal, 2023-06-30 inference', 'cellMetres': CELL, 'presenceThreshold': PRES,
               'tiles': log, 'wards': res}, open(OUT, 'w', encoding='utf-8'), indent=1)
    print('wrote', OUT)


if __name__ == '__main__':
    main()
