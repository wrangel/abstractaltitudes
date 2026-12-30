// src/frontend/components/JustifiedGallery.jsx
//
// The gallery as year sections of justified rows: every row the same height,
// both edges straight, each picture at its own shape, and now and then a
// panorama across the full width. Layout maths in src/shared/galleryLayout.mjs.

import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import PortfolioItem from "./PortfolioItem";
import { useAspectRatios } from "../hooks/useAspectRatios";
import { groupByYear, justifyRows } from "../../shared/galleryLayout.mjs";
import styles from "../styles/JustifiedGallery.module.css";

const GAP = 12;

/** Width of an element, kept up to date. */
function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // Content width, without the side padding.
    const cs = getComputedStyle(el);
    setWidth(
      Math.floor(
        el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      ),
    );
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width);
      setWidth((prev) => (prev === w ? prev : w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

function layoutFor(width) {
  if (width < 600) return { single: true, rowHeight: 0 };
  if (width < 1000) return { rowHeight: 230 };
  if (width < 1500) return { rowHeight: 300 };
  return { rowHeight: 340 };
}

const JustifiedGallery = ({ items, onItemClick }) => {
  const ref = useRef(null);
  const width = useWidth(ref);
  const { ratioOf, ready } = useAspectRatios(items);

  const sections = useMemo(() => {
    if (!ready || !width) return [];
    const opts = { width, gap: GAP, ...layoutFor(width) };
    return groupByYear(items).map((section) => ({
      ...section,
      rows: justifyRows(section.items, ratioOf, opts),
    }));
    // ratioOf reads a cache that only changes when ready flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, width, ready]);

  return (
    <div ref={ref} className={styles.gallery} aria-busy={!ready}>
      {sections.map((section) => (
        <section
          key={section.year ?? "undated"}
          className={styles.section}
          aria-labelledby={`year-${section.year}`}
        >
          <header className={styles.sectionHeader}>
            <h2 id={`year-${section.year}`} className={styles.year}>
              {section.year ?? "Undated"}
            </h2>
            <p className={styles.countries}>{section.countries.join(" · ")}</p>
          </header>

          {section.rows.map((row) => (
            <div
              key={row.cells[0].item.id}
              className={`${styles.row} ${row.feature ? styles.feature : ""}`}
              style={{ height: `${row.height}px` }}
            >
              {row.cells.map(({ item, width: cellWidth }) => (
                <PortfolioItem
                  key={item.id}
                  item={item}
                  onItemClick={onItemClick}
                  width={cellWidth}
                  height={row.height}
                />
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
};

JustifiedGallery.propTypes = {
  items: PropTypes.arrayOf(PropTypes.object).isRequired,
  onItemClick: PropTypes.func.isRequired,
};

export default memo(JustifiedGallery);
