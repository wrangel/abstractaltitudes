// src/shared/photoFacts.mjs
//
// What the info panel shows for one photo, as plain data: the place as a
// heading and a few labelled facts. Kept out of the component so it can be
// tested.

/**
 * @param {Object} item - Portfolio item from /api/combined-data.
 * @returns {{ title: string, subtitle: string, rows: {label: string, value: string}[] }}
 */
export function photoFacts(item = {}) {
  const { location, region, country, road, altitude, dateTime } = item;

  const title = location || region || country || "Somewhere";
  const subtitle = [region, country]
    .filter((part) => part && part !== title)
    .filter((part, i, all) => all.indexOf(part) === i)
    .join(" · ");

  const rows = [];
  const date = dateTime ? new Date(dateTime) : null;
  if (date && !Number.isNaN(date.getTime())) {
    // UTC, as stored and as on the prerendered photo pages.
    rows.push({
      label: "Taken",
      value: date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    });
    rows.push({
      label: "Time",
      value: `${date.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      })} UTC`,
    });
  }
  if (Number.isFinite(altitude)) {
    rows.push({ label: "Altitude", value: `${Math.round(altitude)} m a.s.l.` });
  }
  if (road) rows.push({ label: "Near", value: road });

  return { title, subtitle, rows };
}

/**
 * One quiet line naming a photo: "Unteriberg · Switzerland · 2281 m"
 * (altitude above sea level). Used under the home title and on gallery hover.
 */
export function placeLine(item = {}) {
  return [
    item.location || item.region,
    item.country,
    Number.isFinite(item.altitude) ? `${Math.round(item.altitude)} m` : null,
  ]
    .filter((part, i, all) => part && all.indexOf(part) === i)
    .join(" · ");
}
