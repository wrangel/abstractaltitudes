// src/frontend/components/PopupMetadata.jsx

import { useState, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import styles from "../styles/PopupMetadata.module.css";
import { photoFacts } from "../../shared/photoFacts.mjs";

/**
 * Info panel for the open photo: the place as a heading, a few facts in the
 * filter bar's quiet small-caps style, and a satellite map with our own pin.
 * Draggable; the map becomes a plain link on short screens.
 */
const PopupMetadata = ({ item, onClose, isVisible }) => {
  const { latitude, longitude } = item;
  const zoomLevel = 13;
  const [isBelowThreshold, setIsBelowThreshold] = useState(false);
  const [popupPosition, setPopupPosition] = useState({ x: 16, y: 16 });
  const popupRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setIsBelowThreshold(window.innerHeight < 500);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Focus management when popup opens/closes for accessibility
  useEffect(() => {
    if (isVisible) {
      triggerRef.current = document.activeElement;
      popupRef.current?.focus();
    } else {
      if (triggerRef.current && document.activeElement !== triggerRef.current) {
        triggerRef.current.focus();
      }
    }
  }, [isVisible]);

  // Draggable popup handlers
  const handleDragStart = (e) => {
    const target = e.target;

    // 1) If the user starts on the close button or another interactive element,
    //    DON'T start dragging and DON'T prevent the click.
    if (
      target.closest &&
      (target.closest(`.${styles.closeIcon}`) || // your X button
        target.closest("button, a, input, textarea, select, [role='button']"))
    ) {
      return;
    }

    // 2) For real drags, we do the old behavior
    e.stopPropagation();
    e.preventDefault();

    const popup = popupRef.current;
    if (!popup) return;

    const startRect = popup.getBoundingClientRect();
    const parentRect = popup.offsetParent.getBoundingClientRect();

    let baseLeft = startRect.left - parentRect.left;
    let baseTop = startRect.top - parentRect.top;

    popup.style.transform = "none";
    popup.style.left = `${baseLeft}px`;
    popup.style.top = `${baseTop}px`;

    const isTouch = e.type === "touchstart";
    const pointer = isTouch ? e.touches[0] : e;
    let lastX = pointer.clientX;
    let lastY = pointer.clientY;

    const onMove = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      const p = isTouch ? ev.touches[0] : ev;
      baseLeft += p.clientX - lastX;
      baseTop += p.clientY - lastY;
      lastX = p.clientX;
      lastY = p.clientY;
      popup.style.left = `${baseLeft}px`;
      popup.style.top = `${baseTop}px`;
    };

    const onUp = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      setPopupPosition({ x: baseLeft, y: baseTop });
      document.removeEventListener(isTouch ? "touchmove" : "mousemove", onMove);
      document.removeEventListener(isTouch ? "touchend" : "mouseup", onUp);
    };

    document.addEventListener(isTouch ? "touchmove" : "mousemove", onMove, {
      passive: false,
    });
    document.addEventListener(isTouch ? "touchend" : "mouseup", onUp);
  };

  const style = {
    transform: "none",
    left: `${popupPosition.x}px`,
    top: `${popupPosition.y}px`,
    position: "absolute",
    opacity: isVisible ? 1 : 0,
    pointerEvents: isVisible ? "auto" : "none",
  };

  // "view" mode draws no marker of its own; our pin sits on the exact centre.
  // The map is a still picture (no pointer events), otherwise panning it
  // would leave the pin pointing at the wrong spot — the link below opens
  // the real thing.
  const googleMapsUrl = `https://www.google.com/maps/embed/v1/view?key=${
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY
  }&center=${latitude},${longitude}&zoom=${zoomLevel}&maptype=satellite`;
  // Opens Google Maps in satellite view with a pin on the spot. The
  // documented api=1 links offer either a pin (search) or satellite
  // (basemap, no pin), not both; this long form does, and has been stable
  // for years. "1500m" is the height of the view; "!3m1!1e3" the satellite
  // layer. The Google Maps app on phones may open it in its own default
  // layer.
  const googleMapsLink = `https://www.google.com/maps/place/${latitude},${longitude}/@${latitude},${longitude},1500m/data=!3m1!1e3`;

  const facts = photoFacts(item);

  return (
    <div
      className={styles.PopupMetadata}
      ref={popupRef}
      style={style}
      onMouseDown={handleDragStart}
      onTouchStart={handleDragStart}
      data-visible={isVisible}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-label="About this photo"
    >
      <button
        className={styles.closeIcon}
        onClick={onClose}
        aria-label="Close photo info"
        type="button"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          fill="currentColor"
          className="bi bi-x-lg"
          viewBox="0 0 16 16"
        >
          <path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8z" />
        </svg>
      </button>

      <div className={styles.content}>
        <header className={styles.place}>
          <h3 className={styles.placeName}>{facts.title}</h3>
          {facts.subtitle && (
            <p className={styles.placeSub}>{facts.subtitle}</p>
          )}
        </header>

        <dl className={styles.facts}>
          {facts.rows.map(({ label, value }) => (
            <div key={label} className={styles.fact}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        {isVisible && !isBelowThreshold && (
          <a
            className={styles.map}
            href={googleMapsLink}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${facts.title} in Google Maps`}
          >
            <iframe
              className={styles.mapIframe}
              src={googleMapsUrl}
              title={`Satellite map around ${facts.title}`}
              loading="lazy"
              tabIndex={-1}
            />
            {/* Royal-blue pin with two slow rings, like contour lines
                drawn around the spot. */}
            <svg
              className={styles.pin}
              viewBox="0 0 48 60"
              aria-hidden="true"
              focusable="false"
            >
              <circle className={styles.ring} cx="24" cy="46" r="6" />
              <circle className={`${styles.ring} ${styles.ringLate}`} cx="24" cy="46" r="6" />
              <path
                className={styles.pinBody}
                d="M24 4c-9.4 0-17 7.4-17 16.6C7 33 24 46 24 46s17-13 17-25.4C41 11.4 33.4 4 24 4z"
              />
              <circle className={styles.pinDot} cx="24" cy="20.5" r="5.5" />
            </svg>
          </a>
        )}

        <a
          href={googleMapsLink}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.maplink}
        >
          Open in Google Maps ↗
        </a>
      </div>
    </div>
  );
};

PopupMetadata.propTypes = {
  item: PropTypes.shape({
    latitude: PropTypes.number.isRequired,
    longitude: PropTypes.number.isRequired,
    dateTime: PropTypes.string,
    altitude: PropTypes.number,
    location: PropTypes.string,
    region: PropTypes.string,
    country: PropTypes.string,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  isVisible: PropTypes.bool.isRequired,
};

export default PopupMetadata;
