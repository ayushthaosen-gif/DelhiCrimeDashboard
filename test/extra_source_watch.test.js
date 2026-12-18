// Guards the extra source watch: it reports real changes, never reports an unreadable source as a change, and its baseline covers every source.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'source_watch_baseline.json'), 'utf8'));

test('baseline holds every watched source and no errors', async () => {
  const keys = Object.keys(base);
  for (const k of ['ncrb_traffic_tables_2023', 'ncrb_traffic_tables_2024', 'ncrb_traffic_tables_2025', 'open_buildings_delhi_manifests', 'morth_road_accidents_2024_file']) assert.ok(keys.includes(k), k);
  assert.equal(keys.filter(k => k.startsWith('copernicus_')).length, 2);
  for (const k of keys) assert.ok(!base[k].error, k);
});

test('compare: a new NCRB table is a change, an unreadable source is not', async () => {
  const { compare, markdown } = await import('../scripts/watch_extra_sources.mjs');
  assert.deepEqual(compare(base, base), []);
  const cur = JSON.parse(JSON.stringify(base)); cur.ncrb_traffic_tables_2023 = { table1A_pdf_links: 12 }; cur.morth_road_accidents_2024_file = { error: 'HTTP 503' };
  const ch = compare(base, cur);
  assert.deepEqual(ch.map(c => c.key + ':' + c.kind), ['ncrb_traffic_tables_2023:changed', 'morth_road_accidents_2024_file:unreachable']);
  assert.equal(markdown([], '2026-12-18'), '');
  assert.match(markdown(ch.filter(c => c.kind !== 'unreachable'), '2026-12-18'), /ncrb_traffic_tables_2023/);
});
