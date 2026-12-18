// Watches the few outside sources the other monitor does not: NCRB traffic tables for 2023 onwards, the Copernicus elevation tiles for Delhi,
// the Open Buildings height manifests for Delhi's zone, and the Ministry of Road Transport and Highways report file we compared against.
// It only looks; it collects nothing and changes nothing. A person reviews what it reports.
//
//   node scripts/watch_extra_sources.mjs --out report.md [--write-baseline]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = path.join(ROOT, 'data', 'source_watch_baseline.json');
const NCRB_YEARS = [2023, 2024, 2025];
const DEM_TILES = ['Copernicus_DSM_COG_10_N28_00_E076_00_DEM', 'Copernicus_DSM_COG_10_N28_00_E077_00_DEM'];
const MORTH_FILE = 'https://morth.gov.in/backend/documents/uploaded/1781177676_V1gUW8tJWT.pdf';

// pure: what changed between two snapshots (an entry that could not be read is reported as unreachable, never as a change)
export function compare(base, cur) {
  const out = [];
  for (const k of Object.keys(cur)) {
    const c = cur[k], b = base ? base[k] : undefined;
    if (c && c.error) { out.push({ key: k, kind: 'unreachable', detail: c.error }); continue; }
    if (b === undefined) { out.push({ key: k, kind: 'new', detail: JSON.stringify(c) }); continue; }
    if (JSON.stringify(b) !== JSON.stringify(c)) out.push({ key: k, kind: 'changed', detail: 'was ' + JSON.stringify(b) + ', now ' + JSON.stringify(c) });
  }
  return out;
}

async function get(url, opt) { const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'delhi-observatory-source-watch' } }, opt)); return r; }

export async function snapshot() {
  const s = {};
  for (const y of NCRB_YEARS) {
    const key = 'ncrb_traffic_tables_' + y;
    try {
      const r = await get('https://www.ncrb.gov.in/accidental-deaths-suicides-in-india-table-content.html?year=' + y + '&category=TRAFFIC+ACCIDENTS');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const html = await r.text();
      s[key] = { table1A_pdf_links: new Set(html.match(/uploads\/[^"']+Table1A[^"']*\.pdf/gi) || []).size };
    } catch (e) { s[key] = { error: String(e.message || e) }; }
  }
  for (const t of DEM_TILES) {
    try { const r = await get('https://copernicus-dem-30m.s3.amazonaws.com/' + t + '/' + t + '.tif', { method: 'HEAD' }); if (!r.ok) throw new Error('HTTP ' + r.status); s['copernicus_' + t] = { lastModified: r.headers.get('last-modified'), bytes: r.headers.get('content-length') }; }
    catch (e) { s['copernicus_' + t] = { error: String(e.message || e) }; }
  }
  try {
    const r = await get('https://storage.googleapis.com/storage/v1/b/open-buildings-temporal-data/o?prefix=v1/manifests/&maxResults=1000&fields=items(name)'); if (!r.ok) throw new Error('HTTP ' + r.status);
    const names = (await r.json()).items.map(i => i.name).filter(n => /_EPSG_32643_/.test(n)).map(n => n.replace('v1/manifests/', '')).sort();
    s.open_buildings_delhi_manifests = { years: [...new Set(names.map(n => n.match(/_(\d{4})_06_30/)[1]))] };
  } catch (e) { s.open_buildings_delhi_manifests = { error: String(e.message || e) }; }
  try { const r = await get(MORTH_FILE, { method: 'HEAD' }); if (!r.ok) throw new Error('HTTP ' + r.status); s.morth_road_accidents_2024_file = { lastModified: r.headers.get('last-modified'), bytes: r.headers.get('content-length') }; }
  catch (e) { s.morth_road_accidents_2024_file = { error: String(e.message || e) }; }
  return s;
}

export function markdown(changes, when) {
  if (!changes.length) return '';
  const rows = changes.map(c => '- **' + c.key + '** (' + c.kind + '): ' + c.detail);
  return ['## Extra source watch, ' + when, '', ...rows, '',
    'A person reviews these. Nothing was collected. The Ministry of Road Transport and Highways publishes a new "Road Accidents in India" report each year on a page that this watch cannot read, so check morth.gov.in by hand each June.'].join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), out = args[args.indexOf('--out') + 1];
  const cur = await snapshot();
  if (args.includes('--write-baseline')) { fs.writeFileSync(BASELINE, JSON.stringify(cur, null, 2) + '\n'); console.log('baseline written'); process.exit(0); }
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const changes = compare(base, cur), real = changes.filter(c => c.kind !== 'unreachable');
  const md = markdown(real, new Date().toISOString().slice(0, 10));
  if (out) fs.writeFileSync(out, md);
  changes.filter(c => c.kind === 'unreachable').forEach(c => console.log('could not read ' + c.key + ': ' + c.detail));
  const go = process.env.GITHUB_OUTPUT; if (go) fs.appendFileSync(go, 'changed=' + (real.length ? 'true' : 'false') + '\n');
  console.log(real.length ? md : 'no change');
}
