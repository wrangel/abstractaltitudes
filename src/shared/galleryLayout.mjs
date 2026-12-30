// src/shared/galleryLayout.mjs
//
// The gallery's arrangement as plain data, so it can be tested without a
// browser: year sections, and inside each, justified rows (every row the same
// height, both edges aligned, every picture at its own aspect ratio) with an
// occasional panorama across the full width.
//
// Order is never changed: the viewer's previous/next follows the same order
// as the page, so a feature row is only made when the next picture in line
// happens to be a panorama.

/**
 * Consecutive items grouped by the year they were taken (items arrive newest
 * first), each with the countries of that year, most photos first.
 */
export function groupByYear(items = []) {
  const sections = [];
  for (const item of items) {
    const d = item?.dateTime ? new Date(item.dateTime) : null;
    const year = d && !Number.isNaN(d.getTime()) ? d.getUTCFullYear() : null;
    let section = sections.at(-1);
    if (!section || section.year !== year) {
      section = { year, items: [], countries: [] };
      sections.push(section);
    }
    section.items.push(item);
  }
  for (const section of sections) {
    const counts = new Map();
    for (const item of section.items) {
      if (item.country) counts.set(item.country, (counts.get(item.country) ?? 0) + 1);
    }
    section.countries = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([country]) => country);
  }
  return sections;
}

/**
 * Lays items out in rows.
 *
 * @param {Object[]} items
 * @param {(item: Object) => number} ratioOf - width / height of an item.
 * @param {Object} opts
 * @param {number} opts.width - Available width in px.
 * @param {number} opts.rowHeight - Target row height in px.
 * @param {number} [opts.gap=12] - Gap between pictures, px.
 * @param {number} [opts.featureEvery=4] - Rows between full-width panoramas;
 *   0 turns them off.
 * @param {number} [opts.featureMaxHeight=560] - Cap for a feature row.
 * @param {boolean} [opts.single=false] - One picture per row (phones).
 * @returns {{ feature: boolean, height: number, cells: {item: Object, width: number}[] }[]}
 */
export function justifyRows(items, ratioOf, opts) {
  const {
    width,
    rowHeight,
    gap = 12,
    featureEvery = 4,
    featureMaxHeight = 560,
    single = false,
  } = opts;
  const rows = [];
  if (!width || width <= 0) return rows;

  const ratio = (item) => {
    const r = ratioOf(item);
    return Number.isFinite(r) && r > 0 ? r : 1.5;
  };

  if (single) {
    for (const item of items) {
      rows.push({ feature: false, height: width / ratio(item), cells: [{ item, width }] });
    }
    return rows;
  }

  let pending = [];
  let sinceFeature = 0;

  const flush = (last) => {
    if (pending.length === 0) return;
    const sum = pending.reduce((s, item) => s + ratio(item), 0);
    const gaps = gap * (pending.length - 1);
    // A short last row keeps the target height instead of being blown up.
    const height = last ? Math.min(rowHeight, (width - gaps) / sum) : (width - gaps) / sum;
    rows.push({
      feature: false,
      height,
      cells: pending.map((item) => ({ item, width: ratio(item) * height })),
    });
    pending = [];
    sinceFeature += 1;
  };

  for (const item of items) {
    if (
      featureEvery > 0 &&
      pending.length === 0 &&
      sinceFeature >= featureEvery &&
      item.viewer === "pano"
    ) {
      rows.push({
        feature: true,
        height: Math.min(width / ratio(item), featureMaxHeight),
        cells: [{ item, width }],
      });
      sinceFeature = 0;
      continue;
    }
    pending.push(item);
    const sum = pending.reduce((s, it) => s + ratio(it), 0);
    if (sum * rowHeight + gap * (pending.length - 1) >= width) flush(false);
  }
  flush(true);
  return rows;
}
