// src/config/palettes.ts
var PALETTES = {
  fluorescent: {
    name: "fluorescent",
    swatches: {
      yellow: "#fff14d",
      green: "#9bff5a",
      orange: "#ffb24d",
      pink: "#ff6fae",
      blue: "#5ad7ff",
      purple: "#c08bff"
    }
  },
  mild: {
    name: "mild",
    swatches: {
      yellow: "#f5e6a8",
      green: "#bfe0b2",
      blue: "#aacfe0",
      pink: "#eec2cf",
      orange: "#f0cdb0",
      purple: "#cdc1e0"
    }
  },
  vintage: {
    name: "vintage",
    swatches: {
      mustard: "#e3c567",
      olive: "#bcc06a",
      rust: "#d99873",
      rose: "#d39ba0",
      teal: "#7fb3a8",
      plum: "#a98bb0"
    }
  },
  neutral: {
    name: "neutral",
    swatches: {
      sand: "#e7dcc4",
      stone: "#d8d2c4",
      clay: "#dcc3b0",
      sage: "#cdd6c2",
      slate: "#c4ccd2",
      taupe: "#d3c8c2"
    }
  },
  calm: {
    name: "calm",
    swatches: {
      sky: "#bcd6ec",
      mint: "#bfe4d6",
      lavender: "#cfcae8",
      blush: "#ecd2da",
      seafoam: "#c6e3df",
      periwinkle: "#c2cce8"
    }
  }
};
var DEFAULT_SWATCH_NAMES = {
  fluorescent: "yellow",
  mild: "yellow",
  vintage: "mustard",
  neutral: "sand",
  calm: "sky"
};
function getPalette(name) {
  const palette = PALETTES[name];
  if (!palette) {
    throw new Error(`@highlighters: unknown palette "${name}"`);
  }
  return palette;
}
function resolveSwatch(ref) {
  const palette = getPalette(ref.palette);
  const color = palette.swatches[ref.swatch];
  if (color === void 0) {
    throw new Error(
      `@highlighters: unknown swatch "${ref.swatch}" in palette "${ref.palette}"`
    );
  }
  return color;
}
function defaultSwatch(name) {
  return resolveSwatch({ palette: name, swatch: DEFAULT_SWATCH_NAMES[name] });
}

// src/config/defaults.ts
var DEFAULT_OPTIONS = Object.freeze({
  markType: "highlight",
  color: defaultSwatch("mild"),
  gradient: null,
  opacity: 0.55,
  blendMode: "multiply",
  vivid: false,
  tip: Object.freeze({
    type: "chisel",
    width: 16,
    thickness: 4,
    angle: 35,
    overshoot: 2,
    overshootJitter: 1,
    angleJitter: 0
  }),
  ink: Object.freeze({
    flow: 0.45,
    viscosity: 0.5,
    feathering: 0.2,
    streakiness: 0.25,
    dryout: 0.1,
    startEndBuildup: 0.1,
    flowFade: 0.5
  }),
  speed: Object.freeze({
    enabled: false,
    sensitivity: 1,
    slowSpeed: 2.5,
    fastSpeed: 10.5,
    minDeposit: 0.4,
    smoothing: 1,
    resolution: 24,
    dryoutBoost: 1,
    streakBoost: 0.08,
    featherReduce: 1,
    poolBoost: 1
  }),
  edge: Object.freeze({
    waviness: 1,
    frequency: 22,
    roughness: 0.2,
    cap: "round",
    radius: 5
  }),
  paper: Object.freeze({
    absorbency: 0.3
  }),
  glow: Object.freeze({
    enabled: false,
    intensity: 0.5,
    spread: 4,
    color: ""
  }),
  snap: "word",
  fadeOnClear: true,
  renderer: "auto",
  animation: Object.freeze({
    draw: true,
    duration: 420,
    easing: "ease-out",
    direction: "left-to-right",
    stagger: 90,
    trigger: "immediate",
    threshold: 0.2,
    rootMargin: "0px",
    repeat: false
  }),
  semantic: false,
  contrastBackground: null,
  seed: null
});

// src/internal/math.ts
function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

// src/config/merge.ts
function finiteOr(value, fallback) {
  return value !== void 0 && Number.isFinite(value) ? value : fallback;
}
function positiveOr(value, fallback) {
  return value !== void 0 && Number.isFinite(value) && value > 0 ? value : fallback;
}
var GROUP_KEYS = ["tip", "ink", "speed", "edge", "paper", "glow", "animation"];
function mergeOptions(base, override) {
  const result = { ...base, ...override };
  for (const key of GROUP_KEYS) {
    const a = base[key];
    const b = override[key];
    const merged = a && b ? { ...a, ...b } : a ?? b;
    if (merged === void 0) delete result[key];
    else result[key] = merged;
  }
  const markType = override.markType ?? base.markType;
  if (markType !== void 0) result.markType = markType;
  return result;
}
function resolveColor(color, palette, fallback) {
  if (color && typeof color === "object") return resolveSwatch(color);
  if (color && color.trim() !== "") return color;
  return palette ? defaultSwatch(palette) : fallback;
}
function resolveOptions(input = {}) {
  const d = DEFAULT_OPTIONS;
  const tip = input.tip ?? {};
  const ink = input.ink ?? {};
  const sp = input.speed ?? {};
  const edge = input.edge ?? {};
  const glow = input.glow ?? {};
  const anim = input.animation ?? {};
  const color = resolveColor(input.color, input.palette, d.color);
  const rawSlow = Math.max(0, finiteOr(sp.slowSpeed, d.speed.slowSpeed));
  const rawFast = Math.max(0, finiteOr(sp.fastSpeed, d.speed.fastSpeed));
  return {
    markType: input.markType ?? d.markType,
    color,
    gradient: input.gradient ?? d.gradient,
    opacity: clamp(finiteOr(input.opacity, d.opacity), 0, 1),
    blendMode: input.blendMode ?? d.blendMode,
    vivid: input.vivid ?? d.vivid,
    tip: {
      type: tip.type ?? d.tip.type,
      width: finiteOr(tip.width, d.tip.width),
      thickness: finiteOr(tip.thickness, d.tip.thickness),
      angle: finiteOr(tip.angle, d.tip.angle),
      overshoot: finiteOr(tip.overshoot, d.tip.overshoot),
      overshootJitter: finiteOr(tip.overshootJitter, d.tip.overshootJitter),
      angleJitter: finiteOr(tip.angleJitter, d.tip.angleJitter)
    },
    ink: {
      flow: finiteOr(ink.flow, d.ink.flow),
      viscosity: finiteOr(ink.viscosity, d.ink.viscosity),
      feathering: finiteOr(ink.feathering, d.ink.feathering),
      streakiness: finiteOr(ink.streakiness, d.ink.streakiness),
      dryout: finiteOr(ink.dryout, d.ink.dryout),
      startEndBuildup: finiteOr(ink.startEndBuildup, d.ink.startEndBuildup),
      flowFade: finiteOr(ink.flowFade, d.ink.flowFade)
    },
    speed: {
      enabled: sp.enabled ?? d.speed.enabled,
      sensitivity: clamp(finiteOr(sp.sensitivity, d.speed.sensitivity), 0, 1),
      slowSpeed: Math.min(rawSlow, rawFast),
      fastSpeed: Math.max(rawSlow, rawFast),
      minDeposit: clamp(finiteOr(sp.minDeposit, d.speed.minDeposit), 0, 1),
      smoothing: clamp(finiteOr(sp.smoothing, d.speed.smoothing), 0, 1),
      resolution: clamp(Math.round(finiteOr(sp.resolution, d.speed.resolution)), 4, 24),
      dryoutBoost: clamp(finiteOr(sp.dryoutBoost, d.speed.dryoutBoost), 0, 1),
      streakBoost: clamp(finiteOr(sp.streakBoost, d.speed.streakBoost), 0, 1),
      featherReduce: clamp(finiteOr(sp.featherReduce, d.speed.featherReduce), 0, 1),
      poolBoost: clamp(finiteOr(sp.poolBoost, d.speed.poolBoost), 0, 1)
    },
    edge: {
      waviness: finiteOr(edge.waviness, d.edge.waviness),
      frequency: finiteOr(edge.frequency, d.edge.frequency),
      roughness: finiteOr(edge.roughness, d.edge.roughness),
      cap: edge.cap ?? d.edge.cap,
      radius: finiteOr(edge.radius, d.edge.radius)
    },
    paper: { absorbency: finiteOr(input.paper?.absorbency, d.paper.absorbency) },
    glow: {
      enabled: glow.enabled ?? d.glow.enabled,
      intensity: finiteOr(glow.intensity, d.glow.intensity),
      spread: finiteOr(glow.spread, d.glow.spread),
      color: glow.color ?? (d.glow.color || color)
    },
    snap: input.snap ?? d.snap,
    fadeOnClear: input.fadeOnClear ?? d.fadeOnClear,
    renderer: input.renderer ?? d.renderer,
    animation: {
      draw: anim.draw ?? d.animation.draw,
      duration: positiveOr(anim.duration, d.animation.duration),
      easing: anim.easing ?? d.animation.easing,
      direction: anim.direction ?? d.animation.direction,
      stagger: finiteOr(anim.stagger, d.animation.stagger),
      trigger: anim.trigger ?? d.animation.trigger,
      threshold: finiteOr(anim.threshold, d.animation.threshold),
      rootMargin: anim.rootMargin ?? d.animation.rootMargin,
      repeat: anim.repeat ?? d.animation.repeat
    },
    semantic: input.semantic ?? d.semantic,
    contrastBackground: input.contrastBackground ?? d.contrastBackground,
    seed: input.seed ?? d.seed
  };
}

// src/geometry/clip-path.ts
var EMPTY_CLIP = 'path("M 0 0 Z")';
function fx(value) {
  return value.toFixed(1);
}
function fy(value) {
  return value.toFixed(2);
}
function chiselSlant(tip, width, height) {
  if (tip.type !== "chisel") return 0;
  const norm = Math.min(Math.abs(tip.angle), 90) / 90;
  return Math.min(norm * height * 0.9, width * 0.5);
}
function resolveSlantAndRadius(tip, cap, width, height, radius) {
  const slant = chiselSlant(tip, width, height);
  const usableWidth = Math.max(0, width - slant);
  const maxByWidth = usableWidth / 2;
  const maxByHeight = height / 2;
  const radiusCeil = Math.max(0, Math.min(maxByWidth, maxByHeight));
  let r;
  if (cap === "flat" || cap === "square") {
    r = 0;
  } else if (tip.type === "bullet") {
    r = radiusCeil;
  } else if (tip.type === "fine") {
    r = Math.min(radius, radiusCeil, height * 0.25);
  } else {
    r = Math.min(Math.max(0, radius), radiusCeil);
  }
  return { slant, r };
}
function minVisibleFront(tip, cap, width, height, radius) {
  const { slant, r } = resolveSlantAndRadius(tip, cap, width, height, radius);
  return slant + 2 * r;
}
function smoothEdge(vertices, reverse, minX, maxX, ex, ey) {
  const step = reverse ? -1 : 1;
  const end = reverse ? -1 : vertices.length;
  let i = reverse ? vertices.length - 1 : 0;
  while (i !== end && (vertices[i].x <= minX || vertices[i].x >= maxX)) i += step;
  if (i === end) return `L ${fx(ex)} ${fy(ey)} `;
  let out = "";
  for (; ; ) {
    const v = vertices[i];
    let j = i + step;
    while (j !== end && (vertices[j].x <= minX || vertices[j].x >= maxX)) j += step;
    if (j === end) return out + `Q ${fx(v.x)} ${fy(v.y)} ${fx(ex)} ${fy(ey)} `;
    const u = vertices[j];
    out += `Q ${fx(v.x)} ${fy(v.y)} ${fx((v.x + u.x) / 2)} ${fy((v.y + u.y) / 2)} `;
    i = j;
  }
}
function buildClipPath(opts) {
  const { box, tip, topEdge, bottomEdge, cap, radius } = opts;
  const ow = box.width;
  const oh = box.height;
  const { slant: sl, r: R } = resolveSlantAndRadius(tip, cap, ow, oh, radius);
  const reqFront = opts.front ?? ow;
  if (reqFront <= 0) return EMPTY_CLIP;
  const minFront = sl + 2 * R;
  const F = Math.max(minFront, Math.min(reqFront, ow));
  const topStartX = sl + R;
  const topEndX = F - R;
  const bottomStartX = F - sl - R;
  const bottomEndX = R;
  return `path("M ${fx(topStartX)} 0 ` + smoothEdge(topEdge, false, topStartX, topEndX, topEndX, 0) + `Q ${fx(F)} 0 ${fx(F)} ${fy(R)} L ${fx(F - sl)} ${fy(oh - R)} Q ${fx(F - sl)} ${fy(oh)} ${fx(bottomStartX)} ${fy(oh)} ` + smoothEdge(bottomEdge, true, bottomEndX, bottomStartX, bottomEndX, oh) + `Q 0 ${fy(oh)} 0 ${fy(oh - R)} L ${fx(sl)} ${fy(R)} Q ${fx(sl)} 0 ${fx(topStartX)} 0 Z")`;
}

// src/geometry/rng.ts
function hashJitter(seed) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return (x - Math.floor(x)) * 2 - 1;
}
function hashU32(seed) {
  let z = (seed | 0) + 1831565813;
  z = Math.imul(z ^ z >>> 15, z | 1);
  z ^= z + Math.imul(z ^ z >>> 7, z | 61);
  return (z ^ z >>> 14) >>> 0;
}
function mulberry(seed) {
  let a = seed | 0;
  return function next() {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, a | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// src/geometry/edges.ts
var BASE_WAVE_OFFSET = 17;
var ROUGHNESS_OFFSET = 911;
function buildEdge(opts) {
  const { startX, endX, baseY, segmentLength, amplitude, roughness, seed } = opts;
  if (!(segmentLength > 0)) return [];
  const lo = Math.min(startX, endX);
  const hi = Math.max(startX, endX);
  const firstIdx = Math.ceil((lo + 0.5) / segmentLength);
  const lastIdx = Math.floor((hi - 0.5) / segmentLength);
  const vertices = [];
  const roughAmp = amplitude * 0.3 * roughness;
  for (let i = firstIdx; i <= lastIdx; i++) {
    const x = i * segmentLength;
    let y = baseY + hashJitter(seed + i * BASE_WAVE_OFFSET) * amplitude;
    if (roughAmp !== 0) {
      y += hashJitter(seed + i * BASE_WAVE_OFFSET + ROUGHNESS_OFFSET) * roughAmp;
    }
    vertices.push({ x, y, gridIndex: i });
  }
  return vertices;
}

// src/geometry/pool.ts
var DEFAULT_ANGLE = 85;
var START_INSET_PX = 2;
var CORE_PX = 10;
var START_CORE_PCT = 40;
var END_CORE_PCT = 60;
var END_INSET_PX = 2;
function roundAlpha(value) {
  return Math.round(clamp(value, 0, 1) * 1e3) / 1e3;
}
function buildPoolGradient(opts) {
  const buildup = clamp(opts.startEndBuildup, -1, 1);
  const base = clamp(opts.opacity, 0, 1);
  const fade = clamp(opts.flowFade ?? 0, 0, 1);
  const endBase = base * (1 + 0.7 * buildup);
  const coreBase = base;
  const dryAt = (offset) => 1 - fade * (opts.flowReversed ? 1 - offset : offset);
  const color = opts.color;
  const meta = {
    angle: opts.angle ?? DEFAULT_ANGLE,
    startInsetPx: START_INSET_PX,
    startCorePx: CORE_PX,
    startCorePct: START_CORE_PCT,
    endCorePx: CORE_PX,
    endCorePct: END_CORE_PCT,
    endInsetPx: END_INSET_PX
  };
  if (opts.coreStopCount == null && opts.depositAt == null && opts.decelBuildup == null) {
    return {
      ...meta,
      stops: [
        { offset: 0, color, opacity: roundAlpha(endBase * dryAt(0)) },
        { offset: 0.4, color, opacity: roundAlpha(coreBase * dryAt(0.4)) },
        { offset: 0.6, color, opacity: roundAlpha(coreBase * dryAt(0.6)) },
        { offset: 1, color, opacity: roundAlpha(endBase * dryAt(1)) }
      ]
    };
  }
  const n = Math.max(2, Math.round(opts.coreStopCount ?? 12));
  const deposit = opts.depositAt ?? (() => 1);
  const endBuildup = clamp(buildup + (opts.decelBuildup ?? 0), -1, 1);
  const endAlphaBase = base * (1 + 0.7 * endBuildup);
  const len = Math.max(1, opts.lengthPx);
  const startCorePos = Math.min(CORE_PX, START_CORE_PCT / 100 * len);
  const endCorePos = Math.max(len - CORE_PX, END_CORE_PCT / 100 * len);
  const span = Math.max(0, endCorePos - startCorePos);
  const stops = [];
  const coreStopsPositionsPx = [];
  const leadBaked = endAlphaBase * dryAt(0) * deposit(0);
  const trailBaked = endAlphaBase * dryAt(1) * deposit(1);
  let maxBaked = Math.max(leadBaked, trailBaked);
  let maxBare = Math.max(endBase * dryAt(0), endBase * dryAt(1));
  stops.push({ offset: 0, color, opacity: roundAlpha(leadBaked) });
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0.5 : i / (n - 1);
    const baked = coreBase * dryAt(f) * deposit(f);
    const bare = coreBase * dryAt(f);
    if (baked > maxBaked) maxBaked = baked;
    if (bare > maxBare) maxBare = bare;
    stops.push({ offset: f, color, opacity: roundAlpha(baked) });
    coreStopsPositionsPx.push(startCorePos + f * span);
  }
  stops.push({ offset: 1, color, opacity: roundAlpha(trailBaked) });
  const layerScale = maxBare > 0 ? clamp(maxBaked / maxBare, 0, 1) : 1;
  return {
    ...meta,
    stops,
    coreStopCount: n,
    coreStopsPositionsPx,
    layerScale
  };
}

// src/geometry/mark-space.ts
var VERT_PAD = 2;
var SEED_LEFT_OVER = 0;
var SEED_RIGHT_OVER = 11;
var SEED_TOP_EDGE = 200;
var SEED_BOTTOM_EDGE = 300;
var SEED_ANGLE = 400;
function resolveBand(markType, lineHeight) {
  const thin = Math.max(2, lineHeight * 0.12);
  if (markType === "underline") return { offsetY: lineHeight - thin, height: thin };
  if (markType === "overline") return { offsetY: 0, height: thin };
  if (markType === "strike-through") return { offsetY: (lineHeight - thin) / 2, height: thin };
  return { offsetY: 0, height: lineHeight };
}
function buildMarkGeometry(lineRect, options, seed, flowReversed = false, speedProfile) {
  const { edge, ink, tip, paper, speed } = options;
  const endOver = (s) => tip.overshoot + hashJitter(s) * tip.overshootJitter;
  const leftExt = endOver(seed + SEED_LEFT_OVER);
  const rightExt = endOver(seed + SEED_RIGHT_OVER);
  const slantTip = tip.angleJitter > 0 ? { ...tip, angle: tip.angle + hashJitter(seed + SEED_ANGLE) * tip.angleJitter } : tip;
  const band = resolveBand(options.markType, lineRect.height);
  const box = {
    x: lineRect.left - leftExt,
    y: lineRect.top - VERT_PAD + band.offsetY,
    width: Math.max(1, lineRect.width + leftExt + rightExt),
    height: band.height + VERT_PAD * 2
  };
  const edgeInput = {
    startX: box.x,
    endX: box.x + box.width,
    segmentLength: edge.frequency,
    amplitude: edge.waviness * (1 + paper.absorbency * 0.5),
    roughness: edge.roughness
  };
  const topEdge = buildEdge({ ...edgeInput, baseY: 0, seed: seed + SEED_TOP_EDGE });
  const bottomEdge = buildEdge({ ...edgeInput, baseY: box.height, seed: seed + SEED_BOTTOM_EDGE });
  for (const v of topEdge) v.x -= box.x;
  for (const v of bottomEdge) v.x -= box.x;
  const clipAtFront = (front) => buildClipPath({
    box,
    tip: slantTip,
    topEdge,
    bottomEdge,
    cap: edge.cap,
    radius: edge.radius,
    front
  });
  const clipPath = clipAtFront(box.width);
  const sp = speedProfile;
  const sens = speed.sensitivity;
  const poolInput = {
    lengthPx: box.width,
    startEndBuildup: ink.startEndBuildup,
    color: options.color,
    opacity: options.opacity,
    angle: options.gradient?.angle ?? void 0,
    flowFade: ink.flowFade,
    flowReversed
  };
  if (sp) {
    poolInput.coreStopCount = speed.resolution;
    poolInput.depositAt = sp.depositAt;
    poolInput.decelBuildup = speed.poolBoost * sens * sp.decel;
  }
  const pool = buildPoolGradient(poolInput);
  return {
    box,
    seed,
    clipPath,
    clipAtFront,
    slant: chiselSlant(slantTip, box.width, box.height),
    minFront: Math.min(minVisibleFront(slantTip, edge.cap, box.width, box.height, edge.radius), box.width),
    topEdge,
    bottomEdge,
    pool
  };
}

export {
  clamp,
  PALETTES,
  getPalette,
  resolveSwatch,
  defaultSwatch,
  DEFAULT_OPTIONS,
  mergeOptions,
  resolveOptions,
  buildClipPath,
  hashJitter,
  hashU32,
  mulberry,
  buildEdge,
  buildPoolGradient,
  buildMarkGeometry
};
