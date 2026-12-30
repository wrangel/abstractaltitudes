#!/usr/bin/env node
// scripts/generate-contours.mjs
//
// Writes src/frontend/assets/contours.svg: topographic contour lines over an
// invented, seamlessly tiling terrain, used as the faint gallery background.
// Grid.module.css imports it, so Vite fingerprints it into /assets/ with a
// permanent cache. Runs offline and is deterministic (fixed seed), so the
// committed file only changes when this script does.
//
//   node scripts/generate-contours.mjs
//
// Terrain = a few sine waves with integer frequencies on the tile, so the
// field wraps at the edges; contours by marching squares, joined into
// polylines and lightly simplified. Every fifth line is an "index contour",
// drawn a little stronger, as on a survey map.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SIZE = 900; // tile size in px
const GRID = 180; // samples per side (5 px cells)
const LEVELS = 26; // contour lines across the value range
const SEED = 7;

// Small deterministic PRNG (mulberry32).
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = rng(SEED);
// Integer frequencies keep every wave periodic on the tile.
const waves = Array.from({ length: 9 }, (_, i) => {
  const fx = Math.floor(rand() * 3) + 1;
  const fy = Math.floor(rand() * 3) + (i < 3 ? 0 : 1);
  return {
    fx: rand() < 0.5 ? fx : -fx,
    fy,
    phase: rand() * Math.PI * 2,
    amp: 1 / (1 + i * 0.55),
  };
});

const field = (u, v) => {
  // Domain warp for less regular, more "natural" ridges (still periodic).
  const wu = u + 0.08 * Math.sin(2 * Math.PI * (2 * v + 0.3));
  const wv = v + 0.08 * Math.sin(2 * Math.PI * (3 * u + 0.7));
  let s = 0;
  for (const w of waves) {
    s += w.amp * Math.sin(2 * Math.PI * (w.fx * wu + w.fy * wv) + w.phase);
  }
  return s;
};

// Sample one extra row/column so cells at the edge close the loop.
const values = [];
let min = Infinity;
let max = -Infinity;
for (let j = 0; j <= GRID; j++) {
  const row = [];
  for (let i = 0; i <= GRID; i++) {
    const f = field(i / GRID, j / GRID);
    row.push(f);
    if (f < min) min = f;
    if (f > max) max = f;
  }
  values.push(row);
}

const cell = SIZE / GRID;
const key = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`;

function segmentsFor(level) {
  const segs = [];
  const lerp = (a, b, va, vb) => a + ((level - va) / (vb - va)) * (b - a);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const v0 = values[j][i]; // top-left
      const v1 = values[j][i + 1]; // top-right
      const v2 = values[j + 1][i + 1]; // bottom-right
      const v3 = values[j + 1][i]; // bottom-left
      const x = i * cell;
      const y = j * cell;
      const pts = [];
      if ((v0 < level) !== (v1 < level)) pts.push([lerp(x, x + cell, v0, v1), y]);
      if ((v1 < level) !== (v2 < level)) pts.push([x + cell, lerp(y, y + cell, v1, v2)]);
      if ((v3 < level) !== (v2 < level)) pts.push([lerp(x, x + cell, v3, v2), y + cell]);
      if ((v0 < level) !== (v3 < level)) pts.push([x, lerp(y, y + cell, v0, v3)]);
      if (pts.length === 2) segs.push(pts);
      else if (pts.length === 4) {
        segs.push([pts[0], pts[1]]);
        segs.push([pts[2], pts[3]]);
      }
    }
  }
  return segs;
}

// Join segments that share end points into polylines.
function join(segs) {
  const byPoint = new Map();
  segs.forEach((s, idx) => {
    for (const p of s) {
      const k = key(...p);
      if (!byPoint.has(k)) byPoint.set(k, []);
      byPoint.get(k).push(idx);
    }
  });
  const used = new Uint8Array(segs.length);
  const lines = [];
  for (let start = 0; start < segs.length; start++) {
    if (used[start]) continue;
    used[start] = 1;
    const line = [...segs[start]];
    for (const atEnd of [true, false]) {
      for (;;) {
        const tip = atEnd ? line[line.length - 1] : line[0];
        const next = (byPoint.get(key(...tip)) ?? []).find((n) => !used[n]);
        if (next === undefined) break;
        used[next] = 1;
        const [a, b] = segs[next];
        const other = key(...a) === key(...tip) ? b : a;
        if (atEnd) line.push(other);
        else line.unshift(other);
      }
    }
    lines.push(line);
  }
  return lines;
}

// Drop points closer than `d` to the last kept one: smaller file, same look.
function thin(line, d = 4) {
  const out = [line[0]];
  for (let n = 1; n < line.length - 1; n++) {
    const [px, py] = out[out.length - 1];
    if (Math.hypot(line[n][0] - px, line[n][1] - py) >= d) out.push(line[n]);
  }
  out.push(line[line.length - 1]);
  return out;
}

const toPath = (line) =>
  "M" + line.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join("L");

const minor = [];
const index = [];
for (let n = 1; n < LEVELS; n++) {
  const level = min + ((max - min) * n) / LEVELS;
  const paths = join(segmentsFor(level))
    .filter((l) => l.length > 3)
    .map((l) => toPath(thin(l)));
  (n % 5 === 0 ? index : minor).push(...paths);
}

// White strokes; the page sets the overall strength with opacity.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
<g fill="none" stroke="#fff" stroke-linejoin="round" stroke-linecap="round">
<path stroke-width="0.8" stroke-opacity="0.55" d="${minor.join("")}"/>
<path stroke-width="1.3" stroke-opacity="1" d="${index.join("")}"/>
</g>
</svg>
`;

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "frontend", "assets", "contours.svg");
writeFileSync(out, svg);
console.log(`Wrote ${path.relative(process.cwd(), out)} — ${(svg.length / 1024).toFixed(0)} KB, ${minor.length + index.length} lines`);
