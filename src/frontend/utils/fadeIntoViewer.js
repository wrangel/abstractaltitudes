// src/frontend/utils/fadeIntoViewer.js
//
// Opening a photo or panorama from the gallery: the gallery dims, the viewer
// opens invisibly, and once its picture is drawn it dissolves in over the
// dimmed gallery (Viewer's "entering" state). A spinner appears on the dimmed
// gallery only if that takes a while.
//
// Tried and dropped (2026-12-30): flying the thumbnail into the viewer (the
// hand-over always read as a jump), and fading to full black first (the
// bright → black → bright dip read as a flash).
//
// Returns false where it does nothing (reduced motion, no Web Animations),
// so the caller opens the viewer directly.

const DIM_MS = 250;
const DIM_OPACITY = 0.5;
const VIEWER_DISSOLVE_MS = 700; // Viewer.module.css
const SPINNER_DELAY_MS = 900;
const GIVE_UP_MS = 10000;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Waits until the viewer has dissolved in (or is gone), then removes el. */
async function removeOnceViewerShown(el) {
  const deadline = performance.now() + GIVE_UP_MS;
  let state;
  while (performance.now() < deadline) {
    state = document.querySelector("[data-viewer]")?.dataset.viewer;
    if (state === "entered") break;
    await nextFrame();
  }
  if (state === "entered") {
    await new Promise((resolve) => setTimeout(resolve, VIEWER_DISSOLVE_MS));
  }
  el.remove();
}

function spinner() {
  const el = document.createElement("div");
  Object.assign(el.style, {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: "36px",
    height: "36px",
    margin: "-18px 0 0 -18px",
    borderRadius: "50%",
    border: "2px solid rgba(255, 255, 255, 0.2)",
    borderTopColor: "rgba(255, 255, 255, 0.8)",
    opacity: "0",
  });
  el.animate([{ rotate: "0deg" }, { rotate: "360deg" }], {
    duration: 1000,
    iterations: Infinity,
  });
  el.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 300,
    delay: SPINNER_DELAY_MS,
    fill: "forwards",
  });
  return el;
}

export function fadeIntoViewer(onDimmed) {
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
    zIndex: "999", // under the viewer (1000), over the gallery
    pointerEvents: "none",
  });
  const shade = document.createElement("div");
  Object.assign(shade.style, {
    position: "absolute",
    inset: "0",
    background: "#000",
    opacity: String(DIM_OPACITY),
  });
  backdrop.append(shade, spinner());
  document.body.appendChild(backdrop);

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    onDimmed();
    removeOnceViewerShown(backdrop);
  };
  shade
    .animate([{ opacity: 0 }, { opacity: DIM_OPACITY }], {
      duration: DIM_MS,
      easing: "ease-out",
    })
    .finished.catch(() => {})
    .finally(finish);
  return true;
}
