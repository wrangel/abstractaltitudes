// src/frontend/utils/zoomIntoViewer.js
//
// The clicked thumbnail grows from its place in the grid to full screen,
// above the viewer that opens underneath, then fades away once the viewer
// has had a moment to show its own picture. Independent of how fast the
// viewer loads (WebGL panoramas take a while), so it never stalls or jumps.
// Skipped for prefers-reduced-motion and where Web Animations are missing.

const GROW_MS = 420;
const HOLD_MS = 260;
const FADE_MS = 320;

export function zoomIntoViewer(img) {
  if (
    !img ||
    typeof img.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  const from = img.getBoundingClientRect();
  if (!from.width || !from.height) return;

  const ratio =
    img.naturalWidth && img.naturalHeight
      ? img.naturalWidth / img.naturalHeight
      : from.width / from.height;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let w = vw;
  let h = vw / ratio;
  if (h > vh) {
    h = vh;
    w = vh * ratio;
  }

  const ghost = document.createElement("img");
  ghost.src = img.currentSrc || img.src;
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    margin: "0",
    zIndex: "2000",
    pointerEvents: "none",
    objectFit: "cover",
    borderRadius: "3px",
    left: `${(vw - w) / 2}px`,
    top: `${(vh - h) / 2}px`,
    width: `${w}px`,
    height: `${h}px`,
  });
  document.body.appendChild(ghost);

  const grow = ghost.animate(
    [
      {
        left: `${from.left}px`,
        top: `${from.top}px`,
        width: `${from.width}px`,
        height: `${from.height}px`,
      },
      {
        left: `${(vw - w) / 2}px`,
        top: `${(vh - h) / 2}px`,
        width: `${w}px`,
        height: `${h}px`,
      },
    ],
    { duration: GROW_MS, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
  );

  grow.finished
    .then(
      () =>
        ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: FADE_MS,
          delay: HOLD_MS,
          easing: "ease-out",
          fill: "forwards",
        }).finished,
    )
    .catch(() => {})
    .finally(() => ghost.remove());
}
