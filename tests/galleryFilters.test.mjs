import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sunElevation,
  lightOf,
  seasonOf,
  filterItems,
  facetCounts,
  countriesOf,
} from "../src/shared/galleryFilters.mjs";

const near = (actual, expected, tolerance = 1) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} not within ${tolerance} of ${expected}`);

test("sun elevation matches known positions", () => {
  // Zurich, solar noon at the June solstice: 90 - 47.37 + 23.44.
  near(sunElevation("2026-06-21T11:25:00Z", 47.37, 8.54), 66.1);
  // Kiruna at midday in polar night stays just below the horizon.
  near(sunElevation("2026-12-22T10:07:44Z", 67.86, 20.23), -1.4);
  // Midnight in Zurich in winter is deep night.
  assert.ok(sunElevation("2026-12-21T23:00:00Z", 47.37, 8.54) < -60);
});

test("light buckets follow the sun's elevation", () => {
  const at = (dateTime, latitude, longitude) => lightOf({ dateTime, latitude, longitude });
  assert.equal(at("2026-06-21T11:25:00Z", 47.37, 8.54), "day");
  assert.equal(at("2026-12-22T10:07:44Z", 67.86, 20.23), "golden");
  // Real gallery photos: Jukkasjärvi at 15:28 local in December, and at night.
  assert.equal(at("2026-12-20T14:28:58Z", 67.85, 20.6), "blue");
  assert.equal(at("2026-12-21T22:19:32Z", 67.85, 20.6), "night");
  // Missing position or time: no bucket rather than a wrong one.
  assert.equal(lightOf({ dateTime: "2026-06-21T11:25:00Z" }), null);
  assert.equal(lightOf({ latitude: 1, longitude: 1 }), null);
});

test("seasons are meteorological and flip south of the equator", () => {
  assert.equal(seasonOf({ dateTime: "2026-12-22T10:00:00Z", latitude: 67 }), "winter");
  assert.equal(seasonOf({ dateTime: "2026-03-01T00:00:00Z", latitude: 47 }), "spring");
  assert.equal(seasonOf({ dateTime: "2026-08-31T23:59:59Z", latitude: 47 }), "summer");
  assert.equal(seasonOf({ dateTime: "2026-11-30T12:00:00Z", latitude: 47 }), "autumn");
  assert.equal(seasonOf({ dateTime: "2026-01-15T12:00:00Z", latitude: -33.9 }), "summer");
  assert.equal(seasonOf({}), null);
});

const items = [
  { id: "a", viewer: "pano", country: "Iceland", dateTime: "2026-06-21T12:00:00Z", latitude: 64, longitude: -21 },
  { id: "b", viewer: "img", country: "Iceland", dateTime: "2026-12-21T12:00:00Z", latitude: 64, longitude: -21 },
  { id: "c", viewer: "img", country: "Switzerland", dateTime: "2026-07-01T10:00:00Z", latitude: 47, longitude: 8 },
  { id: "d", viewer: "pano", country: "Switzerland", dateTime: "2026-07-02T10:00:00Z", latitude: 47, longitude: 8 },
  { id: "e", viewer: "pano", country: "Switzerland", dateTime: "2026-01-02T10:00:00Z", latitude: 47, longitude: 8 },
];
const ids = (list) => list.map((i) => i.id).join("");

test("filters combine with AND, and empty filters change nothing", () => {
  assert.equal(filterItems(items, {}), items);
  assert.equal(filterItems(items, { type: null, season: "" }), items);
  assert.equal(ids(filterItems(items, { type: "pano" })), "ade");
  assert.equal(ids(filterItems(items, { type: "pano", country: "Switzerland" })), "de");
  assert.equal(ids(filterItems(items, { type: "pano", country: "Switzerland", season: "summer" })), "d");
  assert.equal(ids(filterItems(items, { country: "Greece" })), "");
});

test("facet counts ignore the facet's own choice but respect the others", () => {
  // Type is chosen, so type counts still show both types within Switzerland.
  assert.deepEqual(facetCounts(items, { type: "pano", country: "Switzerland" }, "type"), { img: 1, pano: 2 });
  assert.deepEqual(facetCounts(items, { type: "pano" }, "country"), { Iceland: 1, Switzerland: 2 });
});

test("countries are listed by number of photos", () => {
  assert.deepEqual(countriesOf(items).map((c) => c.key), ["Switzerland", "Iceland"]);
});

import { photoFacts } from "../src/shared/photoFacts.mjs";

test("photoFacts: place heading, UTC date and time, altitude, no road row", () => {
  const f = photoFacts({
    location: "Kiruna", region: "Norrbotten", country: "Sweden",
    road: "Paksuniemivägen", altitude: 565.4,
    dateTime: "2026-12-22T10:07:44Z", latitude: 67.85, longitude: 20.2,
  });
  assert.equal(f.title, "Kiruna");
  assert.equal(f.subtitle, "Norrbotten · Sweden");
  const row = (l) => f.rows.find((r) => r.label === l)?.value;
  assert.equal(row("Taken"), "22 December 2026");
  assert.equal(row("Time"), "10:07 UTC");
  assert.equal(row("Altitude"), "565 m a.s.l.");
  assert.equal(row("Near"), undefined); // the pin on the map says where
  assert.equal(row("Light"), undefined);
});

test("photoFacts: no duplicate subtitle, missing fields left out", () => {
  const f = photoFacts({ location: "Monaco", region: "Monaco", country: "Monaco" });
  assert.equal(f.title, "Monaco");
  assert.equal(f.subtitle, "");
  assert.deepEqual(f.rows, []);
});
