// src/frontend/components/PortfolioItem.jsx

import { memo, useCallback, useRef } from "react";
import PropTypes from "prop-types";
import styles from "../styles/PortfolioItem.module.css";
import { describeItem } from "../../shared/describeItem.mjs";
import { sizedImageUrl, thumbnailSrcSet } from "../../shared/imageUrl.mjs";
import { placeLine } from "../../shared/photoFacts.mjs";
import { fadeIntoViewer, prefetchForViewer } from "../utils/fadeIntoViewer";

/**
 * One clickable gallery tile at a fixed size (set by the justified rows),
 * with a place caption on hover, a gentle reveal while scrolling, and a fade
 * to black into the viewer on click. Renders nothing if the item has no
 * image.
 */
const PortfolioItem = memo(({ item, onItemClick, width, height }) => {

  // While the fade runs, further clicks are ignored.
  const flyingRef = useRef(false);

  const open = useCallback(() => {
    if (flyingRef.current) return;
    const openViewer = () => onItemClick(item);
    const settled = () => {
      flyingRef.current = false;
    };
    flyingRef.current = true;
    if (!fadeIntoViewer(openViewer, settled)) {
      openViewer();
      settled();
    }
  }, [item, onItemClick]);

  const handleClick = open;
  const prefetch = useCallback(() => prefetchForViewer(item), [item]);

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    },
    [open]
  );

  if (!item || !item.thumbnailUrl) {
    console.warn("PortfolioItem: Invalid item data");
    return null;
  }

  // Both of these used to be the raw Mongo ObjectId — useless to screen
  // readers and to Google Images alike.
  const description = describeItem(item);
  const caption = placeLine(item);

  return (
    <div
      className={styles.portfolioItem}
      style={{ width: `${width}px`, height: `${height}px` }}
      onClick={handleClick}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`View ${description}`}
    >
      {/* Ambient glow: the photo's own colours, blurred, spilling into the
          gap around it. A 64 px variant is plenty once blurred (~1 KB). */}
      <img
        className={styles.glow}
        src={sizedImageUrl(item.thumbnailUrl, 64)}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
      />
      <div className={styles.frame}>
        <img
          src={sizedImageUrl(item.thumbnailUrl, 480)}
          srcSet={thumbnailSrcSet(item.thumbnailUrl)}
          sizes={`${Math.ceil(width)}px`}
          alt={description}
          loading="lazy"
          decoding="async"
        />
        {caption && (
          <span className={styles.caption} aria-hidden="true">
            {caption}
          </span>
        )}
      </div>
    </div>
  );
});

PortfolioItem.propTypes = {
  item: PropTypes.shape({
    id: PropTypes.string.isRequired,
    thumbnailUrl: PropTypes.string.isRequired,
    viewer: PropTypes.oneOf(["pano", "img"]),
    location: PropTypes.string,
    region: PropTypes.string,
    country: PropTypes.string,
    altitude: PropTypes.number,
  }).isRequired,
  onItemClick: PropTypes.func.isRequired,
  width: PropTypes.number.isRequired,
  height: PropTypes.number.isRequired,
};

export default PortfolioItem;
