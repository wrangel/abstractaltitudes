import { test } from "node:test";
import assert from "node:assert/strict";
import { altitudeOf, filterItems, facetCounts } from "../src/shared/galleryFilters.mjs";

test("altitudeOf: bands by metres above sea level, upper bound exclusive", () => {
  assert.equal(altitudeOf({ altitude: 3 }), "low");
  assert.equal(altitudeOf({ altitude: 999.9 }), "low");
  assert.equal(altitudeOf({ altitude: 1000 }), "alpine");
  assert.equal(altitudeOf({ altitude: 1999 }), "alpine");
  assert.equal(altitudeOf({ altitude: 3427 }), "high");
  assert.equal(altitudeOf({}), null);
});

test("altitude combines with the other facets", () => {
  const items = [
    { altitude: 2100, country: "Switzerland" },
    { altitude: 300, country: "Switzerland" },
    { altitude: 2400, country: "Austria" },
  ];
  assert.equal(filterItems(items, { altitude: "high", country: "Switzerland" }).length, 1);
  assert.deepEqual(facetCounts(items, { country: "Switzerland" }, "altitude"), { high: 1, low: 1 });
});
