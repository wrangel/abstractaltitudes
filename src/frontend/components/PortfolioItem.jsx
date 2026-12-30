// src/frontend/components/PortfolioItem.jsx

import { memo, useCallback, useRef } from "react";
import PropTypes from "prop-types";
import styles from "../styles/PortfolioItem.module.css";
import { describeItem } from "../../shared/describeItem.mjs";
import { sizedImageUrl, thumbnailSrcSet } from "../../shared/imageUrl.mjs";
import { placeLine } from "../../shared/photoFacts.mjs";
import { zoomIntoViewer } from "../utils/zoomIntoViewer";

/**
 * One clickable gallery thumbnail. Renders nothing if the item has no image.
 *
 * With width and height (the justified gallery) it is a fixed-size tile with
 * a place caption on hover, a gentle reveal while scrolling, and a zoom into
 * the viewer on click. Without them (the classic masonry) it behaves as
 * before.
 */
const PortfolioItem = memo(({ item, onItemClick, width, height }) => {
  const imgRef = useRef(null);
  const isTile = Number.isFinite(width) && Number.isFinite(height);

  // While a zoom is in flight, further clicks are ignored.
  const flyingRef = useRef(false);

  const open = useCallback(() => {
    if (flyingRef.current) return;
    const openViewer = () => {
      flyingRef.current = false;
      onItemClick(item);
    };
    if (isTile) {
      flyingRef.current = true;
      if (zoomIntoViewer(imgRef.current, openViewer)) return;
    }
    openViewer();
  }, [isTile, item, onItemClick]);

  const handleClick = open;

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
  const caption = isTile ? placeLine(item) : "";

  return (
    <div
      className={`${styles.portfolioItem} ${isTile ? styles.tile : ""}`}
      style={isTile ? { width: `${width}px`, height: `${height}px` } : undefined}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`View ${description}`}
    >
      {/* sizes mirrors PortfolioGrid's column maths: 1 column up to 768px,
          2 up to 900px, 3 above. Without it the browser assumes 100vw and
          picks a needlessly large variant. */}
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
          ref={imgRef}
          src={sizedImageUrl(item.thumbnailUrl, 480)}
          srcSet={thumbnailSrcSet(item.thumbnailUrl)}
          sizes={
            isTile
              ? `${Math.ceil(width)}px`
              : "(max-width: 768px) 100vw, (max-width: 900px) 50vw, 33vw"
          }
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
  width: PropTypes.number,
  height: PropTypes.number,
};

export default PortfolioItem;
