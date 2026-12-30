// src/frontend/pages/Grid.jsx

import React, { useCallback, useMemo, useState, lazy, Suspense } from "react";
import JustifiedGallery from "../components/JustifiedGallery";
import FilterBar from "../components/FilterBar";
import { filterItems } from "../../shared/galleryFilters.mjs";
import { useItems } from "../hooks/useItems";
import { useItemViewer } from "../hooks/useItemViewer";
import { useClickCounter } from "../hooks/useClickCounter";
import LoadingOverlay from "../components/LoadingOverlay";
import ErrorBoundary from "../components/ErrorBoundary";
import styles from "../styles/Grid.module.css";
import {
  mailtoUrl,
  SUPPORT_URL,
  SUPPORT_LABEL,
  PROJECTS,
  PHOTOGRAPHER,
} from "../../shared/links.mjs";

// Lazy because this subtree statically imports OpenSeadragon (~333 KB) and
// Marzipano. It used to sit in a chunk shared by Home and Grid, so every
// visitor downloaded the deep-zoom viewer whether or not they ever opened a
// photo. Safe to defer: PopupViewer is only rendered once an item is
// selected, and stays mounted afterwards — the lazy wrapper resolves once,
// so the WebGL context preservation below is unaffected.
const loadPopupViewer = () => import("../components/PopupViewer");
const PopupViewer = lazy(loadPopupViewer);

// Fetch the viewer's code as soon as the pointer is over the gallery (or a
// tile gets keyboard focus), usually well before the click, so opening does
// not wait for it. Visitors who never go near a picture still never load it.
let viewerPreloaded = false;
const preloadViewer = () => {
  if (viewerPreloaded) return;
  viewerPreloaded = true;
  loadPopupViewer().catch(() => {
    viewerPreloaded = false; // try again next time
  });
};

function Grid() {
  const { items, isLoading, error, refetch } = useItems();

  // Filters live in state only: the URL already carries /photo/<slug>, and a
  // reload showing the whole gallery again is the least surprising default.
  const [filters, setFilters] = useState({});
  const visibleItems = useMemo(
    () => filterItems(items, filters),
    [items, filters],
  );

  const {
    selectedItem,
    navigationList,
    isModalOpen,
    handleItemClick,
    handleClosePopup,
    handleNextItem,
    handlePreviousItem,
  } = useItemViewer(items, visibleItems);

  const { recordClick } = useClickCounter();

  const currentIndex = navigationList.findIndex(
    (item) => item.id === selectedItem?.id,
  );
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === navigationList.length - 1;

  const onItemClick = useCallback(
    (item) => {
      recordClick(item.id);
      handleItemClick(item);
    },
    [handleItemClick, recordClick],
  );
  if (isLoading) return <LoadingOverlay />;

  if (error) {
    return (
      <div className={styles.Grid} role="alert">
        <p>Error: {error}</p>
        <button onClick={refetch}>Retry</button>
      </div>
    );
  }

  // Build the item to pass — keep the last selectedItem alive even while
  // isModalOpen is false so ViewerPanorama is never unmounted mid-session.
  const viewerItem = selectedItem ? { ...selectedItem, isFirst, isLast } : null;

  return (
    <>
      <div className={styles.Grid}>
        {items.length > 0 ? (
          <ErrorBoundary>
            <FilterBar
              items={items}
              filters={filters}
              onChange={setFilters}
              shown={visibleItems.length}
            />
            <div onPointerOver={preloadViewer} onFocus={preloadViewer}>
              <JustifiedGallery
                items={visibleItems}
                onItemClick={onItemClick}
              />
            </div>
          </ErrorBoundary>
        ) : (
          <p>No items to display.</p>
        )}

        <footer className={styles.finalFooter}>
          <div className={styles.footerContent}>
            <div className={styles.footerLinks}>
              <a href={mailtoUrl()} className={styles.contactLink}>
                Get in touch
              </a>

              <a href="/license/" className={styles.contactLink}>
                Licensing
              </a>

              {/* External, so it opens away from the gallery — closing a tab
                  is cheaper than losing the viewer's place in the grid. */}
              <a
                href={SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.contactLink}
              >
                {SUPPORT_LABEL}
              </a>
            </div>

            <ul className={styles.creditsList}>
              {[
                { href: "https://www.dji.com", label: "DJI" },
                { href: "https://ptgui.com", label: "PTGui Pro" },
                { href: "https://www.marzipano.net/", label: "Marzipano" },
                {
                  href: "https://openseadragon.github.io/",
                  label: "OpenSeadragon",
                },
                {
                  href: "https://www.adobe.com/products/photoshop-lightroom.html",
                  label: "Adobe Lightroom",
                },
              ].map(({ href, label }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            {/* Separate from the credits above: those are the tools behind
                the photographs, these are other things I have built. */}
            <ul className={styles.creditsList}>
              <li className={styles.creditsLabel}>Also by me</li>
              {PROJECTS.map(({ href, label, note }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={note}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>

            <p className={styles.copyright}>
              © 2026 {PHOTOGRAPHER} · Abstract Altitudes
            </p>
          </div>
        </footer>
      </div>

      {/* Always mounted once an item has been selected — never conditionally
          removed so ViewerPanorama keeps its WebGL context alive. */}
      {viewerItem && (
        // No fallback: the gallery is already dimmed (fadeIntoViewer), with
        // its own spinner if it takes a while; a loading screen here flashed
        // up for a moment on the first opening.
        <Suspense fallback={null}>
          <PopupViewer
            item={viewerItem}
            isOpen={isModalOpen}
            onClose={handleClosePopup}
            onNext={handleNextItem}
            onPrevious={handlePreviousItem}
          />
        </Suspense>
      )}
    </>
  );
}

export default React.memo(Grid);
