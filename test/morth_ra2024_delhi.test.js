// Guards the Ministry of Road Transport and Highways Delhi national-highway figures (2021 to 2024): agreement with the Traffic Police series and internal sense.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildAll } = require('../scripts/lib/site_data.js');

const doc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'staged', 'morth_ra2024_delhi', 'delhi_national_highways_2021_2024.json'), 'utf8'));
const S = buildAll().SITE;

test('source is recorded with a hash and the four years are present', () => {
  assert.match(doc.source.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(Object.keys(doc.national_highways_delhi), ['2021', '2022', '2023', '2024']);
});

test('all-roads figures equal the Traffic Police series on the site', () => {
  const trends = S.trends;
  for (const y of Object.keys(doc.all_roads_delhi_as_printed)) {
    const t = trends.find(r => String(r.year) === y), a = doc.all_roads_delhi_as_printed[y];
    assert.ok(t, y);
    assert.equal(a.accidents, t.crashes, y);
    assert.equal(a.killed, t.killed, y);
    assert.equal(a.fatal_accidents, t.fatalCrashes, y);
    if (a.injured != null) assert.equal(a.injured, t.injured, y);
  }
});

test('national highways are part of, and never more than, all roads', () => {
  for (const y of Object.keys(doc.national_highways_delhi)) {
    const n = doc.national_highways_delhi[y], a = doc.all_roads_delhi_as_printed[y];
    assert.ok(n.accidents <= a.accidents && n.killed <= a.killed && n.fatal_accidents <= a.fatal_accidents, y);
    assert.ok(n.fatal_accidents <= n.accidents && n.fatal_accidents <= n.killed, y);
    if (a.injured != null) assert.ok(n.injured <= a.injured, y);
  }
});

test('the site exposes the series', () => {
  assert.deepEqual(Object.keys(S.morthRoad.nh), ['2021', '2022', '2023', '2024']);
});
