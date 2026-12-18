"""Ward elevation from the two Copernicus GLO-30 tiles that cover Delhi (N28 E076 and N28 E077).
Usage: python -I derive_ward_elevation.py <dir with the two .tif tiles> <out.json>
Elevation is in metres above the EGM2008 geoid and is a surface model (it includes buildings and trees), at 30 m."""
import sys, json, hashlib, os
import numpy as np, rasterio
from rasterio.merge import merge
from rasterio.mask import mask
d, out = sys.argv[1], sys.argv[2]
tiles = ['Copernicus_DSM_COG_10_N28_00_E076_00_DEM.tif', 'Copernicus_DSM_COG_10_N28_00_E077_00_DEM.tif']
src = [rasterio.open(os.path.join(d, t)) for t in tiles]
arr, tr = merge(src); prof = src[0].profile
mem = rasterio.io.MemoryFile(); 
with mem.open(driver='GTiff', height=arr.shape[1], width=arr.shape[2], count=1, dtype=arr.dtype, crs=src[0].crs, transform=tr) as ds: ds.write(arr)
ds = mem.open()
g = json.load(open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), '..', 'data', 'delhi_wards_infra.geojson')))
rows = []
for f in g['features']:
    p = f['properties']
    try:
        a, _ = mask(ds, [f['geometry']], crop=True, filled=False)
    except ValueError:
        continue
    v = a.compressed().astype('float64')
    if v.size == 0: continue
    rows.append({'ward_no': p.get('Ward_No'), 'ward_name': p.get('Ward_Name'), 'cells': int(v.size), 'min_m': round(float(v.min()), 1), 'mean_m': round(float(v.mean()), 1), 'max_m': round(float(v.max()), 1), 'relief_m': round(float(v.max() - v.min()), 1)})
doc = {'source': {'dataset': 'Copernicus DEM GLO-30 (COP-DEM GLO-30), 30 m', 'tiles': [{'file': t, 'url': 'https://copernicus-dem-30m.s3.amazonaws.com/' + t[:-4] + '/' + t, 'bytes': os.path.getsize(os.path.join(d, t)), 'sha256': hashlib.sha256(open(os.path.join(d, t), 'rb').read()).hexdigest()} for t in tiles], 'licence': 'Free for any use with the Copernicus attribution: Contains modified Copernicus data. Check the current licence before redistributing the tiles.', 'read_on': '2026-12-18'},
       'wards': 'legacy 290 wards, data/delhi_wards_infra.geojson', 'measure': 'metres above the EGM2008 geoid; a surface model that includes buildings and trees', 'rows': rows}
json.dump(doc, open(out, 'w'), indent=1)
print(len(rows), 'wards', min(r['min_m'] for r in rows), max(r['max_m'] for r in rows))
