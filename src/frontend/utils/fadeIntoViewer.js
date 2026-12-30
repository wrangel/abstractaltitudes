// src/frontend/utils/fadeIntoViewer.js
//
// Opening a photo or panorama from the gallery: the gallery fades to black,
// then the viewer opens. The viewer itself keeps black (with a spinner) until
// its picture is completely drawn and then fades onto it, so the whole
// sequence is black → finished picture, without stand-ins.
//
// Tried and dropped (2026-12-30): flying the thumbnail into the viewer. It
// could not land on what the viewer then shows (a panorama's thumbnail is the
// unrolled 360° strip; photos are fitted differently), so every hand-over
// read as a jump.
//
// Returns false where it does nothing (reduced motion, no Web Animations),
// so the caller opens the viewer directly.

const FADE_MS = 320;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * Removes the black backdrop only once the viewer is really on screen. On
 * the first click of a visit the viewer's code still has to load, and
 * removing the backdrop at once let the gallery flash back for ~0.3 s.
 */
async function removeOnceViewerOpen(el) {
  const deadline = performance.now() + 3000;
  while (
    !document.querySelector("[data-viewer]") &&
    performance.now() < deadline
  ) {
    await nextFrame();
  }
  await nextFrame();
  el.remove();
}

export function fadeIntoViewer(onFaded) {
  if (
    typeof document.body.animate !== "function" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return false;
  }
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

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    onFaded();
    removeOnceViewerOpen(backdrop);
  };
  backdrop
    .animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: FADE_MS,
      easing: "ease-in",
      fill: "forwards",
    })
    .finished.catch(() => {})
    .finally(finish);
  return true;
}
