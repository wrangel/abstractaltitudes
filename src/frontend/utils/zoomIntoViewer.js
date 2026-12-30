// src/frontend/utils/zoomIntoViewer.js
//
// The clicked thumbnail grows from its place in the grid to full screen.
// Only when it has landed is the viewer opened (onLanded), underneath it;
// the copy then fades away once the viewer has had a moment to show its own
// picture. Opening the viewer first showed the full-size picture for a split
// second before the small copy flew in.
// Returns false (and does nothing) for prefers-reduced-motion or where Web
// Animations are missing, so the caller opens the viewer directly.

const GROW_MS = 420;
const HOLD_MS = 260;
const FADE_MS = 320;

export function zoomIntoViewer(img, onLanded) {
  if (
    !img ||
    typeof img.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return false;
  }
  const from = img.getBoundingClientRect();
  if (!from.width || !from.height) return false;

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

  // The gallery darkens to the viewer's black while the picture flies, so
  // the viewer then appears without a hard cut.
  const backdrop = document.createElement("div");
  backdrop.setAttribute("aria-hidden", "true");
  Object.assign(backdrop.style, {
    position: "fixed",
    inset: "0",
    zIndex: "1999",
    background: "#000",
    pointerEvents: "none",
  });
  document.body.appendChild(backdrop);
  backdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: GROW_MS,
    easing: "ease-out",
    fill: "forwards",
  });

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

  let landed = false;
  const land = () => {
    if (landed) return;
    landed = true;
    onLanded();
    // The viewer (black) now sits underneath; the backdrop is no longer needed.
    requestAnimationFrame(() => backdrop.remove());
  };

  grow.finished
    .then(() => {
      land();
      return ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: FADE_MS,
          delay: HOLD_MS,
          easing: "ease-out",
        fill: "forwards",
      }).finished;
    })
    .catch(() => {})
    .finally(() => {
      land(); // even if an animation was interrupted, the viewer must open
      ghost.remove();
    });
  return true;
}
