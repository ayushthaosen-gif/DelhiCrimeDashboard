// Guards data/staged/open_buildings_ward_heights/ward_buildings_2023.json.
//   node --test test/ward_buildings.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/staged/open_buildings_ward_heights/ward_buildings_2023.json'), 'utf8'));
const wards = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/delhi_wards_infra.geojson'), 'utf8')).features;

test('one row per legacy ward, same ids', () => {
  assert.strictEqual(d.wards.length, wards.length);
  assert.deepStrictEqual(d.wards.map(w => w.Ward_No).sort(), wards.map(w => w.properties.Ward_No).sort());
});
test('values are in plausible ranges and almost every cell has data', () => {
  for (const w of d.wards) {
    assert.ok(w.coverage >= 0.95 && w.coverage <= 1, 'coverage ' + w.Ward_No);
    assert.ok(w.builtShare >= 0 && w.builtShare <= 1, 'built share ' + w.Ward_No);
    assert.ok(w.meanBuildingHeightM > 2 && w.meanBuildingHeightM < 40, 'height ' + w.Ward_No);
    assert.ok(w.footprintKm2 <= w.cellsKm2 + 1e-6, 'footprint ' + w.Ward_No);
  }
  const total = d.wards.reduce((a, w) => a + w.cellsKm2, 0);
  assert.ok(total > 1400 && total < 1550, 'Delhi area ' + total);
});
test('every tile has an address, a size and a SHA-256', () => {
  assert.strictEqual(d.tiles.length, 27);
  for (const t of d.tiles) { assert.match(t.uri, /^https:\/\/storage\.googleapis\.com\/open-buildings-temporal-data\//); assert.ok(t.bytes > 0); assert.match(t.sha256, /^[0-9a-f]{64}$/); }
});

test('ward profiles carry the same building and ground-height figures', () => {
  const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/profiles/ward_profiles.json'), 'utf8'));
  const by = {}; d.wards.forEach(w => { by[w.Ward_No] = w; });
  assert.strictEqual(p.rows.length, d.wards.length);
  for (const r of p.rows) {
    assert.strictEqual(r.building_height_m, by[r.ward_no].meanBuildingHeightM, r.ward_no);
    assert.ok(Math.abs(r.building_cover_pct - by[r.ward_no].builtShare * 100) <= 0.06, r.ward_no);
    assert.ok(r.ground_height_m > 180 && r.ground_height_m < 330, r.ward_no);
  }
});
