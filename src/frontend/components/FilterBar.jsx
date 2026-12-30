// src/frontend/components/FilterBar.jsx

import { Fragment, memo, useMemo } from "react";
import PropTypes from "prop-types";
import styles from "../styles/FilterBar.module.css";
import {
  SEASONS,
  LIGHT,
  ALTITUDES,
  TYPES,
  countriesOf,
  facetCounts,
} from "../../shared/galleryFilters.mjs";

/**
 * One quiet line of text chips above the gallery: season, light, type and
 * country. Choosing a chip again clears it. Chips that would show nothing
 * with the other choices are dimmed and disabled.
 */
const FilterBar = memo(({ items, filters, onChange, shown }) => {
  const groups = useMemo(
    () => [
      { facet: "season", label: "Season", options: SEASONS },
      { facet: "light", label: "Light", options: LIGHT },
      // newLine: wrap here on wide screens, so lines read Season · Light /
      // Altitude · Type / Country and no dot strands at a line start.
      { facet: "altitude", label: "Altitude", options: ALTITUDES, newLine: true },
      { facet: "type", label: "Type", options: TYPES },
      { facet: "country", label: "Country", options: countriesOf(items) },
    ],
    [items],
  );

  const counts = useMemo(
    () =>
      Object.fromEntries(
        groups.map(({ facet }) => [facet, facetCounts(items, filters, facet)]),
      ),
    [groups, items, filters],
  );

  const active = Object.values(filters).some(Boolean);
  const toggle = (facet, key) =>
    onChange({ ...filters, [facet]: filters[facet] === key ? null : key });

  return (
    <nav className={styles.bar} aria-label="Filter the gallery">
      {groups.map(({ facet, label, options, newLine }) => (
        <Fragment key={facet}>
        {newLine && <span className={styles.lineBreak} aria-hidden="true" />}
        <div className={styles.group} role="group" aria-label={label}>
          {options.map(({ key, label: optionLabel }) => {
            const selected = filters[facet] === key;
            const count = counts[facet][key] ?? 0;
            return (
              <button
                key={key}
                type="button"
                className={`${styles.chip} ${selected ? styles.selected : ""}`}
                aria-pressed={selected}
                disabled={!selected && count === 0}
                title={`${count} ${count === 1 ? "photo" : "photos"}`}
                onClick={() => toggle(facet, key)}
              >
                {optionLabel}
              </button>
            );
          })}
        </div>
        </Fragment>
      ))}

      {/* Always rendered so the line does not jump when it appears. */}
      <p className={styles.status} aria-live="polite">
        {active ? (
          <>
            {shown} of {items.length}
            <button
              type="button"
              className={styles.reset}
              onClick={() => onChange({})}
            >
              Show all
            </button>
          </>
        ) : (
          <span className={styles.hint}>{items.length} photographs</span>
        )}
      </p>
    </nav>
  );
});

FilterBar.propTypes = {
  items: PropTypes.array.isRequired,
  filters: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
  shown: PropTypes.number.isRequired,
};

export default FilterBar;
