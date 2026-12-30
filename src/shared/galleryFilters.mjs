// src/shared/galleryFilters.mjs
//
// Facets for the gallery filter bar, derived from fields every photo already
// has (dateTime in UTC, latitude, longitude, country, viewer). Nothing here
// needs new data in MongoDB.

const RAD = Math.PI / 180;

/**
 * Sun elevation above the horizon in degrees, for a UTC instant and a place.
 * NOAA's simplified solar position (accurate to well under a degree), which
 * is plenty to tell daylight from golden hour from night.
 */
export function sunElevation(date, latitude, longitude) {
  const t = date instanceof Date ? date : new Date(date);
  const days = t.getTime() / 864e5 + 2440587.5 - 2451545.0; // since J2000
  const g = (357.529 + 0.98560028 * days) * RAD; // mean anomaly
  const q = 280.459 + 0.98564736 * days; // mean longitude
  const lambda = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const epsilon = (23.439 - 0.00000036 * days) * RAD;
  const declination = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const rightAscension = Math.atan2(
    Math.cos(epsilon) * Math.sin(lambda),
    Math.cos(lambda),
  );
  // Greenwich mean sidereal time, in degrees.
  const gmst = (280.46061837 + 360.98564736629 * days) % 360;
  const hourAngle = (gmst + longitude) * RAD - rightAscension;
  const lat = latitude * RAD;
  const sinElevation =
    Math.sin(lat) * Math.sin(declination) +
    Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  return Math.asin(sinElevation) / RAD;
}

/**
 * Light at the moment of the shot. Golden hour is the usual -4°..6° band;
 * below -4° the sky turns blue, below -12° it is night.
 */
export const LIGHT = [
  { key: "day", label: "Daylight" },
  { key: "golden", label: "Golden hour" },
  { key: "blue", label: "Blue hour" },
  { key: "night", label: "Night" },
];

export function lightOf(item) {
  const { dateTime, latitude, longitude } = item ?? {};
  if (!dateTime || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  const e = sunElevation(dateTime, latitude, longitude);
  if (!Number.isFinite(e)) return null;
  if (e >= 6) return "day";
  if (e >= -4) return "golden";
  if (e >= -12) return "blue";
  return "night";
}

export const SEASONS = [
  { key: "spring", label: "Spring" },
  { key: "summer", label: "Summer" },
  { key: "autumn", label: "Autumn" },
  { key: "winter", label: "Winter" },
];

const NORTHERN = ["winter", "winter", "spring", "spring", "spring", "summer",
  "summer", "summer", "autumn", "autumn", "autumn", "winter"];
const FLIP = { winter: "summer", summer: "winter", spring: "autumn", autumn: "spring" };

/** Meteorological season, flipped south of the equator. */
export function seasonOf(item) {
  const { dateTime, latitude } = item ?? {};
  if (!dateTime) return null;
  const month = new Date(dateTime).getUTCMonth();
  if (!Number.isInteger(month)) return null;
  const northern = NORTHERN[month];
  return Number.isFinite(latitude) && latitude < 0 ? FLIP[northern] : northern;
}

export const TYPES = [
  { key: "pano", label: "360° panoramas" },
  { key: "img", label: "Photos" },
];

export const typeOf = (item) => item?.viewer ?? null;
export const countryOf = (item) => item?.country || null;

/**
 * Altitude above sea level (where the drone was), in bands chosen so each
 * holds a fair share of the collection: lowlands and lakes, hills and the
 * Prealps, the Alps, high alpine. Upper bounds are exclusive.
 */
export const ALTITUDES = [
  { key: "low", label: "Below 500 m", below: 500 },
  { key: "hills", label: "500–1000 m", below: 1000 },
  { key: "alpine", label: "1000–2000 m", below: 2000 },
  { key: "high", label: "Above 2000 m", below: Infinity },
];

export function altitudeOf(item) {
  const m = item?.altitude;
  if (!Number.isFinite(m)) return null;
  return ALTITUDES.find((band) => m < band.below).key;
}

/** Facet name → how to read it from an item. */
export const FACETS = {
  season: seasonOf,
  light: lightOf,
  altitude: altitudeOf,
  type: typeOf,
  country: countryOf,
};

/** Items matching every chosen facet value. Empty or missing = no filter. */
export function filterItems(items, filters = {}) {
  const active = Object.entries(filters).filter(([, v]) => v);
  if (active.length === 0) return items;
  return items.filter((item) =>
    active.every(([facet, value]) => FACETS[facet]?.(item) === value),
  );
}

/**
 * How many items each value of a facet would show, given the *other* chosen
 * facets. Lets the bar dim choices that would come up empty.
 */
export function facetCounts(items, filters, facet) {
  const others = { ...filters, [facet]: null };
  const counts = {};
  for (const item of filterItems(items, others)) {
    const v = FACETS[facet](item);
    if (v) counts[v] = (counts[v] ?? 0) + 1;
  }
  return counts;
}

/** Countries by number of photos, most first. */
export function countriesOf(items) {
  const counts = {};
  for (const item of items) {
    const c = countryOf(item);
    if (c) counts[c] = (counts[c] ?? 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key]) => ({ key, label: key }));
}
