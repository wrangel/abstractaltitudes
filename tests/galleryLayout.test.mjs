import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByYear, justifyRows } from "../src/shared/galleryLayout.mjs";
import { placeLine } from "../src/shared/photoFacts.mjs";

const item = (id, ratio, viewer = "img") => ({ id, ratio, viewer });
const ratioOf = (it) => it.ratio;

test("justifyRows: full rows fill the width exactly, order kept", () => {
  const items = [item(1, 1.5), item(2, 1), item(3, 2), item(4, 0.75), item(5, 1.5), item(6, 1.5)];
  const rows = justifyRows(items, ratioOf, { width: 1000, rowHeight: 300, gap: 10, featureEvery: 0 });
  const order = rows.flatMap((r) => r.cells.map((c) => c.item.id));
  assert.deepEqual(order, [1, 2, 3, 4, 5, 6]);
  for (const row of rows.slice(0, -1)) {
    const total = row.cells.reduce((s, c) => s + c.width, 0) + 10 * (row.cells.length - 1);
    assert.ok(Math.abs(total - 1000) < 0.01, `row width ${total}`);
  }
});

test("justifyRows: a short last row is not blown up", () => {
  const rows = justifyRows([item(1, 1.5)], ratioOf, { width: 1200, rowHeight: 300 });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].height, 300);
});

test("justifyRows: a panorama goes full width after N rows, only if next in line", () => {
  const items = [
    ...Array.from({ length: 8 }, (_, i) => item(i, 1.5)),
    item("p", 2, "pano"),
    item("x", 1.5),
  ];
  const rows = justifyRows(items, ratioOf, { width: 900, rowHeight: 300, gap: 0, featureEvery: 4 });
  const feature = rows.find((r) => r.feature);
  assert.ok(feature, "expected a feature row");
  assert.equal(feature.cells[0].item.id, "p");
  assert.equal(feature.cells[0].width, 900);
  assert.equal(feature.height, 450);
  assert.deepEqual(rows.flatMap((r) => r.cells.map((c) => c.item.id)), items.map((i) => i.id));
});

test("justifyRows: phones get one picture per row at full width", () => {
  const rows = justifyRows([item(1, 2), item(2, 0.5)], ratioOf, { width: 360, single: true });
  assert.deepEqual(rows.map((r) => r.height), [180, 720]);
});

test("groupByYear: newest first, countries by number of photos", () => {
  const s = groupByYear([
    { dateTime: "2026-12-22T10:00:00Z", country: "Sweden" },
    { dateTime: "2026-07-01T10:00:00Z", country: "Switzerland" },
    { dateTime: "2026-06-01T10:00:00Z", country: "Switzerland" },
    { dateTime: "2025-08-13T10:00:00Z", country: "Greece" },
  ]);
  assert.deepEqual(s.map((x) => x.year), [2026, 2025]);
  assert.deepEqual(s[0].countries, ["Switzerland", "Sweden"]);
});

test("placeLine: place · country · altitude, no duplicates", () => {
  assert.equal(placeLine({ location: "Unteriberg", country: "Switzerland", altitude: 2281.4 }), "Unteriberg · Switzerland · 2281 m");
  assert.equal(placeLine({ location: "Monaco", country: "Monaco" }), "Monaco");
});
