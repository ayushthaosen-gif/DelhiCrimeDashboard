// Guards the staged ward elevation file: every ward once, plausible heights for Delhi, ordered min <= mean <= max, tiles recorded with hashes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const doc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'staged', 'copernicus_dem_ward_elevation', 'ward_elevation_2026.json'), 'utf8'));
const wards = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'delhi_wards_infra.geojson'), 'utf8')).features;

test('every ward appears once', () => {
  assert.equal(doc.rows.length, wards.length);
  assert.equal(new Set(doc.rows.map(r => r.ward_no)).size, doc.rows.length);
});
test('heights are plausible for Delhi and ordered', () => {
  for (const r of doc.rows) {
    assert.ok(r.min_m <= r.mean_m && r.mean_m <= r.max_m, r.ward_no);
    assert.ok(r.min_m > 180 && r.max_m < 330, r.ward_no + ' ' + r.min_m + ' ' + r.max_m);
    assert.ok(Math.abs((r.max_m - r.min_m) - r.relief_m) <= 0.11, r.ward_no);
  }
});
test('both tiles are recorded with a hash and size', () => {
  assert.equal(doc.source.tiles.length, 2);
  for (const t of doc.source.tiles) { assert.match(t.sha256, /^[0-9a-f]{64}$/); assert.ok(t.bytes > 1e7); assert.match(t.url, /^https:\/\/copernicus-dem-30m\.s3\.amazonaws\.com\//); }
});
