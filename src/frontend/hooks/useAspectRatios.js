// src/frontend/hooks/useAspectRatios.js
//
// Width/height of each thumbnail, needed before layout so justified rows do
// not jump as pictures arrive. The records carry no dimensions, so this reads
// them from the 64 px variant the glow loads anyway (~1 KB each, and then
// already in the browser cache for the glow).

import { useEffect, useState } from "react";
import { sizedImageUrl } from "../../shared/imageUrl.mjs";

// Shared across remounts (a filter change remounts the gallery).
const cache = new Map();

function probe(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () =>
      resolve(img.naturalHeight ? img.naturalWidth / img.naturalHeight : null);
    img.onerror = () => resolve(null);
    img.src = sizedImageUrl(url, 64);
  });
}

/**
 * @param {Object[]} items
 * @returns {{ ratioOf: (item: Object) => number, ready: boolean }}
 */
export function useAspectRatios(items) {
  const missing = items.filter(
    (item) => item.thumbnailUrl && !cache.has(item.thumbnailUrl),
  );
  const [, setVersion] = useState(0);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (missing.length === 0) return undefined;
    let cancelled = false;
    // Lay out anyway after a few seconds; unknown ratios fall back to 3:2.
    const timer = setTimeout(() => !cancelled && setTimedOut(true), 4000);
    Promise.all(
      missing.map((item) =>
        probe(item.thumbnailUrl).then((ratio) => {
          cache.set(item.thumbnailUrl, ratio);
        }),
      ),
    ).then(() => {
      if (!cancelled) setVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing.map((item) => item.thumbnailUrl).join("|")]);

  return {
    ratioOf: (item) => cache.get(item.thumbnailUrl) ?? 1.5,
    ready: missing.length === 0 || timedOut,
  };
}
