import {
  DEFAULT_OPTIONS,
  PALETTES,
  buildClipPath,
  buildEdge,
  buildMarkGeometry,
  buildPoolGradient,
  clamp,
  defaultSwatch,
  getPalette,
  hashJitter,
  hashU32,
  mergeOptions,
  mulberry,
  resolveOptions,
  resolveSwatch
} from "./chunk-5ZFKAPGV.js";

// src/internal/dom.ts
function hasGlobal(name) {
  return name in globalThis;
}
function hasDom() {
  return hasGlobal("document") && hasGlobal("window");
}
function hasDomWithRange() {
  return hasGlobal("document") && hasGlobal("Range");
}
function isTextNode(node) {
  return node != null && node.nodeType === 3;
}
function nextTextNode(walker) {
  const node = walker.nextNode();
  return isTextNode(node) ? node : null;
}
var SHOW_TEXT = 4;
var FILTER_ACCEPT = 1;
var FILTER_REJECT = 2;
var NON_RENDERED_TAGS = /* @__PURE__ */ new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "HEAD", "TITLE"]);
function isInNonRenderedSubtree(node) {
  for (let el = node.parentElement; el; el = el.parentElement) {
    if (NON_RENDERED_TAGS.has(el.tagName)) return true;
  }
  return false;
}

// src/geometry/snap.ts
var WHITESPACE = /\s/;
var WORD_CHAR = /[\p{L}\p{N}_-]/u;
function snapRangeToBounds(range, mode) {
  if (mode === "none") return range;
  const out = range.cloneRange();
  const { startContainer, endContainer } = out;
  if (isTextNode(startContainer)) {
    const text = startContainer.data;
    let i = out.startOffset;
    while (i < text.length && WHITESPACE.test(text.charAt(i))) i++;
    if (mode === "word") while (i > 0 && WORD_CHAR.test(text.charAt(i - 1))) i--;
    if (i !== out.startOffset) out.setStart(startContainer, i);
  }
  if (isTextNode(endContainer)) {
    const text = endContainer.data;
    let j = out.endOffset;
    while (j > 0 && WHITESPACE.test(text.charAt(j - 1))) j--;
    if (mode === "word") while (j < text.length && WORD_CHAR.test(text.charAt(j))) j++;
    if (j !== out.endOffset) out.setEnd(endContainer, j);
  }
  if (out.collapsed && !range.collapsed) out.collapse(true);
  return out;
}

// src/targeting/text-search.ts
function collectText(root) {
  const nodes = [];
  const starts = [];
  let text = "";
  const walker = document.createTreeWalker(root, SHOW_TEXT, {
    acceptNode: (n) => isInNonRenderedSubtree(n) ? FILTER_REJECT : FILTER_ACCEPT
  });
  for (let node = nextTextNode(walker); node; node = nextTextNode(walker)) {
    nodes.push(node);
    starts.push(text.length);
    text += node.data;
  }
  return { text, nodes, starts };
}
function nodeAt(starts, index) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = lo + hi + 1 >> 1;
    if (starts[mid] <= index) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
function rangeForSpan({ nodes, starts }, start, end) {
  const range = document.createRange();
  const s = nodeAt(starts, start);
  const e = nodeAt(starts, end - 1);
  range.setStart(nodes[s], start - starts[s]);
  range.setEnd(nodes[e], end - starts[e]);
  return range;
}
function findTextRanges(root, query) {
  if (!hasDomWithRange() || !root) return [];
  const collected = collectText(root);
  const { text } = collected;
  if (text.length === 0) return [];
  const ranges = [];
  if (!(query instanceof RegExp)) {
    if (query.length === 0) return [];
    for (let index = text.indexOf(query); index !== -1; index = text.indexOf(query, index + query.length)) {
      ranges.push(rangeForSpan(collected, index, index + query.length));
    }
    return ranges;
  }
  const base = query.flags.replace("y", "");
  const re = new RegExp(query.source, base.includes("g") ? base : base + "g");
  let match;
  while ((match = re.exec(text)) !== null) {
    const len = match[0].length;
    if (len === 0) {
      re.lastIndex += 1;
      continue;
    }
    ranges.push(rangeForSpan(collected, match.index, match.index + len));
  }
  return ranges;
}

// src/targeting/include-exclude.ts
var EXCLUDE_SELECTOR = "[data-highlight-exclude]";
function elementOf(node) {
  return node instanceof Element ? node : node.parentElement;
}
function matchesAny(el, selectors) {
  for (const selector of selectors) {
    try {
      if (selector && el.closest(selector)) return true;
    } catch {
    }
  }
  return false;
}
function isExcluded(node, excludeSelectors) {
  const el = elementOf(node);
  return !!el && (!!el.closest(EXCLUDE_SELECTOR) || matchesAny(el, excludeSelectors));
}
function excludeMarkedSubtrees(ranges) {
  if (!hasDomWithRange()) return ranges;
  const out = [];
  for (const range of ranges) {
    if (range.collapsed) continue;
    const root = elementOf(range.commonAncestorContainer);
    if (root?.closest(EXCLUDE_SELECTOR)) continue;
    const hits = root ? Array.from(root.querySelectorAll(EXCLUDE_SELECTOR)).filter(
      (el) => range.intersectsNode(el) && !el.parentElement?.closest(EXCLUDE_SELECTOR)
    ) : [];
    if (hits.length === 0) {
      out.push(range);
      continue;
    }
    const cursor = range.cloneRange();
    for (const el of hits) {
      const gap = cursor.cloneRange();
      gap.setEndBefore(el);
      if (!gap.collapsed) out.push(gap);
      cursor.setStartAfter(el);
    }
    if (!cursor.collapsed) out.push(cursor);
  }
  return out;
}
function collectPageRanges(target) {
  if (!hasDomWithRange()) return [];
  const root = target.root ?? document.body;
  if (!root) return [];
  const include = target.include ?? [];
  const exclude = target.exclude ?? [];
  const walker = document.createTreeWalker(root, SHOW_TEXT, {
    acceptNode(node) {
      const text = node;
      if (text.data.trim().length === 0 || isInNonRenderedSubtree(text)) return FILTER_REJECT;
      if (isExcluded(text, exclude)) return FILTER_REJECT;
      if (include.length > 0 && !matchesAny(text.parentElement, include)) return FILTER_REJECT;
      return FILTER_ACCEPT;
    }
  });
  const ranges = [];
  for (let node = nextTextNode(walker); node; node = nextTextNode(walker)) {
    const data = node.data;
    const start = data.length - data.trimStart().length;
    const end = data.trimEnd().length;
    if (end > start) {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      ranges.push(range);
    }
  }
  return ranges;
}

// src/targeting/normalize.ts
function isRange(value) {
  return hasGlobal("Range") && value instanceof Range;
}
function isSelection(value) {
  return value instanceof Object && "getRangeAt" in value && "rangeCount" in value;
}
function isElement(value) {
  return value instanceof Object && "nodeType" in value && value.nodeType === 1 && "querySelectorAll" in value;
}
function isTextTarget(value) {
  return value instanceof Object && "text" in value;
}
function rangeForElement(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range;
}
function toRanges(target) {
  if (!hasDomWithRange() || target == null) return [];
  if (isRange(target)) {
    return target.collapsed ? [] : [target];
  }
  if (isSelection(target)) {
    const out2 = [];
    for (let i = 0; i < target.rangeCount; i++) {
      const range = target.getRangeAt(i);
      if (!range.collapsed) out2.push(range);
    }
    return out2;
  }
  if (isElement(target)) {
    return [rangeForElement(target)];
  }
  if (isTextTarget(target)) {
    const root = target.root ?? document.body;
    if (!root) return [];
    return findTextRanges(root, target.text);
  }
  if (target instanceof Object) {
    return collectPageRanges(target);
  }
  if (target.length === 0) return [];
  let elements;
  try {
    elements = document.querySelectorAll(target);
  } catch {
    return [];
  }
  const out = [];
  elements.forEach((el) => out.push(rangeForElement(el)));
  return out;
}

// src/targeting/line-rects.ts
function isHiddenText(node) {
  const parent = node.parentElement;
  return !!parent && getComputedStyle(parent).visibility === "hidden";
}
function collectRangeRects(range, scope) {
  const common = scope ?? range.commonAncestorContainer;
  if (!scope && common.nodeType === 3) return Array.from(range.getClientRects());
  const walker = document.createTreeWalker(common, SHOW_TEXT, {
    acceptNode: (node) => !isInNonRenderedSubtree(node) && !isHiddenText(node) && range.intersectsNode(node) ? FILTER_ACCEPT : FILTER_REJECT
  });
  const texts = [];
  for (let n = nextTextNode(walker); n; n = nextTextNode(walker)) texts.push(n);
  if (texts.length <= 1) return Array.from(range.getClientRects());
  const out = [];
  for (const text of texts) {
    const start = text === range.startContainer ? range.startOffset : 0;
    const end = text === range.endContainer ? range.endOffset : text.length;
    if (end <= start) continue;
    const sub = document.createRange();
    sub.setStart(text, start);
    sub.setEnd(text, end);
    out.push(...sub.getClientRects());
  }
  return out;
}
var BBOX_REJECT_RATIO = 3;
var MERGE_TOLERANCE = 0.5;
var MERGE_MAX_GAP_RATIO = 1.5;
var COLUMN_SLOP = 24;
var SEED_SCALE = 7;
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}
function mergeRectsToBoxes(rects) {
  if (rects.length === 0) return [];
  const med = median(rects.map((r) => r.height));
  const tol = med * MERGE_TOLERANCE;
  const maxH = med * BBOX_REJECT_RATIO;
  const maxGap = med * MERGE_MAX_GAP_RATIO;
  const lines = [];
  for (const r of rects) {
    if (med > 0 && r.height > maxH) continue;
    const cy = (r.top + r.bottom) / 2;
    let merged = false;
    for (const line of lines) {
      if (Math.abs(cy - (line.top + line.bottom) / 2) >= tol) continue;
      if (Math.max(r.left - line.right, line.left - r.right) > maxGap) continue;
      line.top = Math.min(line.top, r.top);
      line.bottom = Math.max(line.bottom, r.bottom);
      line.left = Math.min(line.left, r.left);
      line.right = Math.max(line.right, r.right);
      merged = true;
      break;
    }
    if (!merged) lines.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
  }
  return lines.sort((a, b) => a.top - b.top || a.left - b.left);
}
function computeAnchor(ranges) {
  let top = Infinity;
  let left = Infinity;
  if (hasDomWithRange()) {
    for (const range of ranges) {
      for (const r of collectRangeRects(range)) {
        if (r.width < 1 || r.height < 1) continue;
        top = Math.min(top, r.top);
        left = Math.min(left, r.left);
      }
    }
  }
  return { top: Number.isFinite(top) ? top : 0, left: Number.isFinite(left) ? left : 0 };
}
function rangesToLineRects(ranges, anchor, originTop = 0, options) {
  if (!hasDomWithRange() || ranges.length === 0) return [];
  const raw = [];
  for (const range of ranges) {
    for (const r of collectRangeRects(range, options?.scope)) {
      if (r.width >= 1 && r.height >= 1) raw.push(r);
    }
  }
  if (raw.length === 0) return [];
  const bounds = options?.columnBounds;
  let column = raw;
  if (bounds || anchor) {
    let maxRight = -Infinity;
    for (const r of raw) maxRight = Math.max(maxRight, r.right);
    const minLeft = (bounds?.left ?? anchor.left) - COLUMN_SLOP;
    const maxRightBound = (bounds?.right ?? maxRight) + COLUMN_SLOP;
    const filtered = raw.filter((r) => r.right >= minLeft && r.left <= maxRightBound);
    if (filtered.length > 0) column = filtered;
  }
  const lines = mergeRectsToBoxes(column);
  const last = lines.length - 1;
  const used = /* @__PURE__ */ new Set();
  return lines.map((box, index) => {
    let seed = Math.round((box.top - originTop) * SEED_SCALE);
    while (used.has(seed)) seed++;
    used.add(seed);
    return {
      left: box.left,
      top: box.top,
      width: box.right - box.left,
      height: box.bottom - box.top,
      seed,
      isFirst: index === 0,
      isLast: index === last
    };
  });
}

// src/targeting/velocity.ts
var MAX_SAMPLES = 500;
var DEDUP_PX = 2;
var DEDUP_LOOKBACK = 8;
var DT_FLOOR_MS = 1;
function caretLocal(node, offset, originLeft, originTop) {
  try {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    let rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
    if (!rect || rect.width === 0 && rect.height === 0) {
      const len = isTextNode(node) ? node.length : node.childNodes.length;
      const start = Math.max(0, Math.min(offset, len) - 1);
      const end = Math.min(len, start + 1);
      if (end > start) {
        range.setStart(node, start);
        range.setEnd(node, end);
        rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
      }
    }
    if (!rect || rect.width === 0 && rect.height === 0) return null;
    return { x: rect.right - originLeft, y: (rect.top + rect.bottom) / 2 - originTop };
  } catch {
    return null;
  }
}
var SelectionVelocityTracker = class {
  constructor() {
    this.samples = [];
    this.prevX = 0;
    this.prevY = 0;
    this.prevT = 0;
    this.hasPrev = false;
    this.ema = 0;
  }
  reset() {
    this.samples = [];
    this.hasPrev = false;
    this.ema = 0;
  }
  hasData() {
    return this.samples.length > 0;
  }
  recordSample(selection, originLeft, originTop, now, smoothing) {
    const { focusNode, focusOffset } = selection;
    if (!focusNode) return;
    const pos = caretLocal(focusNode, focusOffset, originLeft, originTop);
    if (!pos) return;
    if (!this.hasPrev) {
      this.prevX = pos.x;
      this.prevY = pos.y;
      this.prevT = now;
      this.hasPrev = true;
      return;
    }
    const dt = Math.max(DT_FLOOR_MS, now - this.prevT);
    const dist = Math.hypot(pos.x - this.prevX, pos.y - this.prevY);
    const instant = dist / dt;
    const a = clamp(smoothing, 0, 1);
    this.ema = this.hasData() ? (1 - a) * this.ema + a * instant : instant;
    this.prevX = pos.x;
    this.prevY = pos.y;
    this.prevT = now;
    this.push({ x: pos.x, y: pos.y, v: this.ema });
  }
  push(sample) {
    const from = Math.max(0, this.samples.length - DEDUP_LOOKBACK);
    for (let i = this.samples.length - 1; i >= from; i--) {
      const o = this.samples[i];
      if (Math.abs(o.x - sample.x) <= DEDUP_PX && Math.abs(o.y - sample.y) <= DEDUP_PX) {
        this.samples[i] = sample;
        return;
      }
    }
    this.samples.push(sample);
    if (this.samples.length > MAX_SAMPLES) {
      this.samples = this.samples.slice(this.samples.length - Math.floor(MAX_SAMPLES / 2));
    }
  }
  profileForLine(line, sd) {
    const top = line.top;
    const bottom = line.top + line.height;
    const band = [];
    for (const s of this.samples) {
      if (s.y >= top && s.y < bottom) band.push(s);
    }
    if (band.length === 0) return void 0;
    const vTemporalStart = band[0].v;
    const vTemporalEnd = band[band.length - 1].v;
    band.sort((p, q) => p.x - q.x);
    const left = line.left;
    const width = Math.max(1, line.width);
    const denom = Math.max(1e-3, sd.fastSpeed - sd.slowSpeed);
    const norm = (v) => clamp((v - sd.slowSpeed) / denom, 0, 1);
    const deposit = (v) => 1 - sd.sensitivity * norm(v) * (1 - sd.minDeposit);
    const vAtX = (absX) => {
      const first = band[0];
      const last = band[band.length - 1];
      if (absX <= first.x) return first.v;
      if (absX >= last.x) return last.v;
      let lo = 0;
      let hi = band.length - 1;
      while (hi - lo > 1) {
        const mid = lo + hi >> 1;
        if (band[mid].x <= absX) lo = mid;
        else hi = mid;
      }
      const a = band[lo];
      const b = band[hi];
      const t = (absX - a.x) / Math.max(1e-6, b.x - a.x);
      return a.v + t * (b.v - a.v);
    };
    let sum = 0;
    for (const s of band) sum += s.v;
    const meanNorm = norm(sum / band.length);
    const decel = clamp((vTemporalStart - vTemporalEnd) / Math.max(1e-3, vTemporalStart), 0, 1);
    return {
      depositAt: (f) => deposit(vAtX(left + clamp(f, 0, 1) * width)),
      meanNorm,
      decel
    };
  }
};

// src/targeting/anchor.ts
function findSelectionAnchor(node) {
  let el = node instanceof Element ? node : node.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const position = getComputedStyle(el).position;
    if (position && position !== "static" && el instanceof HTMLElement) return el;
    el = el.parentElement;
  }
  return document.querySelector("article") ?? document.querySelector("main") ?? document.body;
}

// src/render/blend.ts
var NEAR_WHITE_MIN = 217;
var OFF_WHITE = "#d6d6d6";
function parseRgba(color) {
  const c = color.trim();
  if (c[0] === "#") {
    const h = c.slice(1);
    const short = h.length === 3 || h.length === 4;
    if (!short && h.length !== 6 && h.length !== 8) return null;
    const step = short ? 1 : 2;
    const at = (i) => parseInt(short ? h[i].repeat(2) : h.slice(i, i + 2), 16);
    const hasAlpha = h.length === 4 || h.length === 8;
    const out = [at(0), at(step), at(2 * step), hasAlpha ? at(3 * step) / 255 : 1];
    return out.some(Number.isNaN) ? null : out;
  }
  const m = /^rgba?\(([^)]+)\)/i.exec(c);
  if (!m) return null;
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return p.length >= 3 && p.slice(0, 3).every(Number.isFinite) ? [p[0], p[1], p[2], p[3] ?? 1] : null;
}
function colorMinChannel(color) {
  const c = parseRgba(color);
  return c ? Math.min(c[0], c[1], c[2]) : null;
}
var probe;
function minChannel(color, doc) {
  const direct = colorMinChannel(color);
  if (direct !== null) return direct;
  try {
    if (probe === void 0) probe = doc.createElement("canvas").getContext("2d");
    if (probe) {
      probe.fillStyle = "#000";
      probe.fillStyle = color;
      return colorMinChannel(String(probe.fillStyle));
    }
  } catch {
    probe = void 0;
  }
  return null;
}
function backdropIsLight(el, doc) {
  const view = doc.defaultView;
  if (!view) return true;
  for (let node = el; node; node = node.parentElement) {
    const c = parseRgba(view.getComputedStyle(node).backgroundColor);
    if (c && c[3] > 0.5) return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 >= 0.5;
  }
  return true;
}
function effectiveInk(blendMode, color, backdrop, doc, vivid = false) {
  if (vivid) return { layer: vivid === "screen" ? "screen" : "normal", color };
  if (blendMode !== "multiply") return { layer: null, color };
  const min = minChannel(color, doc);
  if (min === null || min < NEAR_WHITE_MIN) return { layer: null, color };
  return backdropIsLight(backdrop, doc) ? { layer: null, color: OFF_WHITE } : { layer: "normal", color };
}

// src/render/renderer.ts
var OVERLAY_FLAG = "data-highlighters-overlay";
var LAYER_FLAG = "data-highlighters-layer";
var OWN_NODE_SELECTOR = `[${OVERLAY_FLAG}],[${LAYER_FLAG}]`;
var appliedStyles = /* @__PURE__ */ new WeakMap();
function changed(el, prop, value) {
  let cache = appliedStyles.get(el);
  if (!cache) appliedStyles.set(el, cache = {});
  if (cache[prop] === value) return false;
  cache[prop] = value;
  return true;
}
function setStyleOnce(el, prop, value) {
  if (changed(el, prop, value)) el.style.setProperty(prop, value);
}
function setVendorPrefixed(el, prop, value) {
  if (!changed(el, prop, value)) return;
  el.style.setProperty(prop, value);
  el.style.setProperty(`-webkit-${prop}`, value);
}
function fillParent(el) {
  setStyleOnce(el, "position", "absolute");
  setStyleOnce(el, "left", "0");
  setStyleOnce(el, "top", "0");
  setStyleOnce(el, "width", "100%");
  setStyleOnce(el, "height", "100%");
  setStyleOnce(el, "pointer-events", "none");
}
function applyBoxPosition(el, box) {
  setStyleOnce(el, "position", "absolute");
  setStyleOnce(el, "left", `${box.x}px`);
  setStyleOnce(el, "top", `${box.y}px`);
  setStyleOnce(el, "width", `${box.width}px`);
  setStyleOnce(el, "height", `${box.height}px`);
}
function hiddenDiv(doc) {
  const el = doc.createElement("div");
  el.setAttribute("aria-hidden", "true");
  return el;
}
function ensurePositioned(el) {
  const view = el.ownerDocument.defaultView;
  if (view && view.getComputedStyle(el).position === "static") el.style.position = "relative";
}
function styleOverlayLayer(el, blend) {
  el.setAttribute("aria-hidden", "true");
  const s = el.style;
  s.position = "absolute";
  s.top = "0";
  s.left = "0";
  s.width = "100%";
  s.height = "100%";
  s.pointerEvents = "none";
  s.isolation = "isolate";
  s.mixBlendMode = blend;
  s.overflow = "visible";
  s.userSelect = "none";
}
function createOverlayContainer(host) {
  const existing = host.querySelector(`:scope > [${OVERLAY_FLAG}]`);
  if (existing) return existing;
  const container = host.ownerDocument.createElement("div");
  container.setAttribute(OVERLAY_FLAG, "");
  styleOverlayLayer(container, "multiply");
  ensurePositioned(host);
  host.appendChild(container);
  return container;
}
function teardownContainer(container) {
  if (!container.firstChild) container.remove();
}
function resolveBlendTarget(host, container, current, layerBlend) {
  if (!layerBlend || !host) {
    current?.remove();
    return { target: container, layer: null };
  }
  if (current && current.style.mixBlendMode === layerBlend) {
    if (current.parentElement !== host) host.appendChild(current);
    return { target: current, layer: current };
  }
  current?.remove();
  const layer = host.ownerDocument.createElement("div");
  layer.setAttribute(LAYER_FLAG, "");
  styleOverlayLayer(layer, layerBlend);
  host.appendChild(layer);
  return { target: layer, layer };
}
var NodePool = class {
  constructor() {
    this.nodes = /* @__PURE__ */ new Map();
  }
  get(key) {
    return this.nodes.get(key);
  }
  set(key, node) {
    this.nodes.set(key, node);
  }
  retain(keep, dispose) {
    for (const [key, node] of this.nodes) {
      if (!keep.has(key)) {
        dispose(node);
        this.nodes.delete(key);
      }
    }
  }
  clear(dispose) {
    for (const node of this.nodes.values()) dispose(node);
    this.nodes.clear();
  }
};
function createBandRenderer(tier, beginRender) {
  const wrappers = new NodePool();
  let blendLayer = null;
  function render(context) {
    const { container, options } = context;
    const doc = container.ownerDocument;
    const node = context.ranges[0]?.commonAncestorContainer;
    const backdrop = (node instanceof Element ? node : node?.parentElement) ?? container.parentElement;
    const plan = effectiveInk(options.blendMode, options.color, backdrop, doc, options.vivid);
    const { target, layer } = resolveBlendTarget(container.parentElement, container, blendLayer, plan.layer);
    blendLayer = layer;
    const paint = beginRender(context, plan.color === options.color ? void 0 : plan.color);
    const keep = /* @__PURE__ */ new Set();
    for (const line of context.lines) {
      keep.add(line.seed);
      let wrapper = wrappers.get(line.seed);
      if (!wrapper) {
        wrapper = hiddenDiv(doc);
        wrapper.style.pointerEvents = "none";
        wrappers.set(line.seed, wrapper);
      }
      if (wrapper.parentElement !== target) target.appendChild(wrapper);
      applyBoxPosition(wrapper, line.box);
      paint(wrapper, line);
    }
    wrappers.retain(keep, (el) => el.remove());
  }
  return {
    tier,
    get layer() {
      return blendLayer;
    },
    mount: render,
    update: render,
    bandFor: (seed) => wrappers.get(seed) ?? null,
    unmount() {
      wrappers.clear((el) => el.remove());
      blendLayer?.remove();
      blendLayer = null;
    }
  };
}

// src/targeting/observers.ts
var MUTATION_DEBOUNCE_MS = 50;
function nearestPositionedContainer(el) {
  for (let cur = el.parentElement; cur && cur !== document.documentElement; cur = cur.parentElement) {
    const position = getComputedStyle(cur).position;
    if (position && position !== "static") return cur;
  }
  return null;
}
function createReflowObserver(targets, callback) {
  if (!hasGlobal("window")) return () => {
  };
  let disposed = false;
  let rafId;
  const schedule = () => {
    if (disposed || rafId !== void 0) return;
    rafId = requestAnimationFrame(() => {
      rafId = void 0;
      if (!disposed) callback();
    });
  };
  let resizeObserver;
  if (hasGlobal("ResizeObserver")) {
    resizeObserver = new ResizeObserver(schedule);
    const observed = /* @__PURE__ */ new Set();
    for (const target of targets) {
      const container = nearestPositionedContainer(target);
      for (const el of container ? [target, container] : [target]) {
        if (!observed.has(el)) {
          observed.add(el);
          resizeObserver.observe(el);
        }
      }
    }
  }
  window.addEventListener("resize", schedule);
  const vv = window.visualViewport;
  vv?.addEventListener("resize", schedule);
  document.fonts?.ready?.then(() => {
    if (!disposed) schedule();
  });
  return () => {
    if (disposed) return;
    disposed = true;
    resizeObserver?.disconnect();
    window.removeEventListener("resize", schedule);
    vv?.removeEventListener("resize", schedule);
    if (rafId !== void 0) cancelAnimationFrame(rafId);
    rafId = void 0;
  };
}
function isOwnNode(node) {
  const el = node instanceof Element ? node : node.parentElement;
  return !!el?.closest(OWN_NODE_SELECTOR);
}
function isOwnMutation(record) {
  if (isOwnNode(record.target)) return true;
  if (record.type !== "childList") return false;
  const nodes = [...record.addedNodes, ...record.removedNodes];
  return nodes.length > 0 && nodes.every(isOwnNode);
}
function createMutationWatcher(root, callback) {
  if (!hasGlobal("MutationObserver")) return () => {
  };
  let disposed = false;
  let timer;
  let pending = [];
  const flush = () => {
    timer = void 0;
    if (disposed) return;
    const records = pending;
    pending = [];
    if (records.length > 0) callback(records);
  };
  const observer = new MutationObserver((records) => {
    if (disposed) return;
    const foreign = records.filter((r) => !isOwnMutation(r));
    if (foreign.length === 0) return;
    pending.push(...foreign);
    if (timer !== void 0) clearTimeout(timer);
    timer = setTimeout(flush, MUTATION_DEBOUNCE_MS);
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    if (timer !== void 0) clearTimeout(timer);
    timer = void 0;
    pending = [];
  };
}

// src/render/tier-select.ts
var DEFAULT_DEGRADE_THRESHOLD = 50;
var TIER_ORDER = ["svg", "css", "highlight-api"];
var SUPPORT_FLAG = {
  svg: "supportsSvgFilters",
  css: "supportsCssBlend",
  "highlight-api": "supportsHighlightApi"
};
var SSR_ENVIRONMENT = {
  supportsSvgFilters: false,
  supportsCssBlend: false,
  supportsHighlightApi: false,
  prefersReducedMotion: false,
  prefersReducedData: false,
  coarsePointer: false,
  degradeThreshold: DEFAULT_DEGRADE_THRESHOLD
};
function cssSupports(property, value) {
  try {
    return hasGlobal("CSS") && CSS.supports(property, value);
  } catch {
    return false;
  }
}
function mediaMatches(query) {
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}
function detectHighlightApi() {
  return hasGlobal("CSS") && "highlights" in CSS && hasGlobal("Highlight");
}
function detectEnvironment() {
  if (!hasDom() || !("matchMedia" in window)) return SSR_ENVIRONMENT;
  const clip = cssSupports("clip-path", "path('M0 0')") || cssSupports("clip-path", "inset(0)") || cssSupports("-webkit-clip-path", "inset(0)");
  const clone = cssSupports("box-decoration-break", "clone") || cssSupports("-webkit-box-decoration-break", "clone");
  return {
    supportsSvgFilters: clip && hasGlobal("SVGFETurbulenceElement"),
    supportsCssBlend: cssSupports("mix-blend-mode", "multiply") && clone,
    supportsHighlightApi: detectHighlightApi(),
    prefersReducedMotion: mediaMatches("(prefers-reduced-motion: reduce)"),
    prefersReducedData: mediaMatches("(prefers-reduced-data: reduce)"),
    coarsePointer: mediaMatches("(pointer: coarse)") || mediaMatches("(hover: none)"),
    degradeThreshold: DEFAULT_DEGRADE_THRESHOLD
  };
}
function firstSupportedFrom(start, env) {
  const from = TIER_ORDER.indexOf(start);
  for (let i = 0; i < TIER_ORDER.length; i++) {
    const tier = TIER_ORDER[(from + i) % TIER_ORDER.length];
    if (env[SUPPORT_FLAG[tier]]) return tier;
  }
  return "css";
}
function selectTier(requested, env, markCount) {
  if (requested !== "auto") return firstSupportedFrom(requested, env);
  const degrade = env.prefersReducedMotion || env.prefersReducedData || markCount > env.degradeThreshold;
  return firstSupportedFrom(degrade ? "css" : "svg", env);
}

// src/render/tier-b-css.ts
function poolGradientToCss(pool, colorOverride) {
  const stops = pool.stops;
  let maxAlpha = 0;
  for (const s of stops) maxAlpha = Math.max(maxAlpha, s.opacity ?? 1);
  const fill = (i) => {
    const stop = stops[i] ?? stops[0];
    const rel = maxAlpha > 0 ? (stop?.opacity ?? 1) / maxAlpha : 1;
    const color = colorOverride ?? stop?.color ?? "transparent";
    return `color-mix(in srgb, ${color} ${Math.round(rel * 100)}%, transparent)`;
  };
  const parts = [`linear-gradient(${pool.angle}deg`, `${fill(0)} ${pool.startInsetPx}px`];
  const positions = pool.coreStopsPositionsPx;
  if (positions) {
    for (let i = 0; i < positions.length; i++) {
      parts.push(`${fill(i + 1)} ${Math.round(positions[i] * 100) / 100}px`);
    }
    parts.push(`${fill(stops.length - 1)} calc(100% - ${pool.endInsetPx}px))`);
  } else {
    parts.push(
      `${fill(1)} min(${pool.startCorePx}px, ${pool.startCorePct}%)`,
      `${fill(2)} max(calc(100% - ${pool.endCorePx}px), ${pool.endCorePct}%)`,
      `${fill(3)} calc(100% - ${pool.endInsetPx}px))`
    );
  }
  return parts.join(", ");
}
function createCssRenderer() {
  return createBandRenderer("css", ({ options }, inkColor) => (wrapper, line) => {
    let band = wrapper.firstElementChild;
    if (!band) wrapper.appendChild(band = hiddenDiv(wrapper.ownerDocument));
    fillParent(band);
    setStyleOnce(band, "mix-blend-mode", options.blendMode);
    setStyleOnce(band, "opacity", String(options.opacity * (line.pool.layerScale ?? 1)));
    setStyleOnce(band, "background-image", poolGradientToCss(line.pool, inkColor));
    setStyleOnce(band, "background-repeat", "no-repeat");
    setStyleOnce(band, "box-decoration-break", "clone");
    setStyleOnce(band, "border-radius", `${options.edge.radius}px`);
  });
}

// src/render/tier-a-svg.ts
var SVG_NS = "http://www.w3.org/2000/svg";
var SHARED_SVG_ID = "highlighters-shared-defs";
function getSharedDefs(doc) {
  const defs = doc.getElementById(SHARED_SVG_ID)?.querySelector("defs");
  if (defs) return defs;
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("id", SHARED_SVG_ID);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  const s = svg.style;
  s.position = "absolute";
  s.width = "0";
  s.height = "0";
  s.overflow = "hidden";
  s.pointerEvents = "none";
  const fresh = doc.createElementNS(SVG_NS, "defs");
  svg.appendChild(fresh);
  (doc.body ?? doc.documentElement).appendChild(svg);
  return fresh;
}
function quantize(value, steps) {
  return Math.round(clamp(value, 0, 1) * steps) / steps;
}
function round3(v) {
  return Math.round(v * 1e3) / 1e3;
}
function resolveEdgeFilter({ edge, ink, paper }) {
  const softness = ink.feathering + ink.flow * 0.4 - ink.viscosity * 0.35 + paper.absorbency * 0.4;
  const blur = quantize(Math.max(0, softness), 8) * 4;
  const spread = ink.feathering * 0.8 + paper.absorbency * 0.5 + ink.flow * 0.25 - 0.15;
  const morph = quantize(Math.max(0, spread), 6) * 1.8;
  const fray = edge.waviness * 0.8 + edge.roughness * 4 + paper.absorbency * 2;
  const scale = Math.min(8, Math.round(fray * 2) / 2);
  if (blur <= 0 && morph <= 0 && scale <= 0) return null;
  return { scale, morph, blur };
}
function ensureEdgeFilter(doc, params) {
  const id = `highlighters-edge-${`${params.scale}-${params.morph}-${params.blur}`.replace(/\./g, "p")}`;
  if (doc.getElementById(id)) return id;
  const el = (tag, attrs) => {
    const node = doc.createElementNS(SVG_NS, tag);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  };
  const filter = el("filter", {
    id,
    x: "-20%",
    y: "-20%",
    width: "140%",
    height: "140%",
    filterUnits: "objectBoundingBox"
  });
  filter.appendChild(
    el("feTurbulence", {
      type: "fractalNoise",
      baseFrequency: "0.012 0.04",
      numOctaves: "2",
      seed: "7",
      stitchTiles: "stitch",
      result: "noise"
    })
  );
  filter.appendChild(
    el("feDisplacementMap", {
      in: "SourceGraphic",
      in2: "noise",
      scale: String(params.scale),
      xChannelSelector: "R",
      yChannelSelector: "G",
      result: "displaced"
    })
  );
  let last = "displaced";
  if (params.morph > 0) {
    filter.appendChild(
      el("feMorphology", { in: last, operator: "dilate", radius: String(params.morph), result: "bled" })
    );
    last = "bled";
  }
  if (params.blur > 0) {
    filter.appendChild(el("feGaussianBlur", { in: last, stdDeviation: String(params.blur) }));
  }
  getSharedDefs(doc).appendChild(filter);
  return id;
}
function createSvgRenderer() {
  return createBandRenderer("svg", ({ container, options }, inkColor) => {
    const doc = container.ownerDocument;
    const { ink, glow } = options;
    const filterParams = resolveEdgeFilter(options);
    const filter = filterParams ? `url(#${ensureEdgeFilter(doc, filterParams)})` : "";
    const view = doc.defaultView;
    const gecko = view !== null && "mozInnerScreenX" in view;
    const flowGain = 1 + 0.35 * (clamp(ink.flow, 0, 1) - clamp(ink.viscosity, 0, 1));
    const glowOpacity = String(round3(clamp(glow.intensity * 0.82, 0, 1)));
    return (wrapper, line) => {
      let inkEl = wrapper.lastElementChild;
      if (!inkEl) wrapper.appendChild(inkEl = hiddenDiv(doc));
      let glowEl = wrapper.firstElementChild === inkEl ? null : wrapper.firstElementChild;
      if (!glow.enabled) {
        glowEl?.remove();
      } else {
        if (!glowEl) wrapper.insertBefore(glowEl = hiddenDiv(doc), inkEl);
        fillParent(glowEl);
        setStyleOnce(glowEl, "mix-blend-mode", "screen");
        setStyleOnce(glowEl, "opacity", glowOpacity);
        setStyleOnce(glowEl, "background-color", glow.color);
        setVendorPrefixed(glowEl, "clip-path", line.clipPath);
        setStyleOnce(glowEl, "filter", `blur(${glow.spread}px)`);
      }
      const alpha = clamp(options.opacity * 0.805 * flowGain * (line.pool.layerScale ?? 1), 0, 1);
      fillParent(inkEl);
      setStyleOnce(inkEl, "mix-blend-mode", options.blendMode);
      setStyleOnce(inkEl, "opacity", String(round3(alpha)));
      setStyleOnce(inkEl, "background-image", poolGradientToCss(line.pool, inkColor));
      setStyleOnce(inkEl, "background-repeat", "no-repeat");
      setVendorPrefixed(inkEl, "clip-path", line.clipPath);
      setStyleOnce(inkEl, "filter", gecko && (view?.devicePixelRatio ?? 1) > 2 ? "" : filter);
    };
  });
}

// src/render/tier-c-highlight-api.ts
var STYLE_ID = "highlighters-highlight-api-styles";
var highlightSeq = 0;
function getSharedStyle(doc) {
  const existing = doc.getElementById(STYLE_ID);
  if (existing instanceof HTMLStyleElement) return existing;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  (doc.head ?? doc.documentElement).appendChild(style);
  return style;
}
function createHighlightApiRenderer() {
  const name = `highlighters-${++highlightSeq}`;
  const ownRule = new RegExp(`\\s*::highlight\\(${name}\\)\\s*\\{[^}]*\\}`, "g");
  let highlight2 = null;
  let styleEl = null;
  function writeRule(rule) {
    if (!styleEl) return;
    const base = (styleEl.textContent ?? "").replace(ownRule, "").trim();
    styleEl.textContent = base ? `${base}
${rule}` : rule;
  }
  function render({ container, options, ranges }) {
    if (detectHighlightApi()) {
      if (!highlight2) CSS.highlights.set(name, highlight2 = new Highlight());
      else highlight2.clear();
      for (const range of ranges) highlight2.add(range);
    }
    const raw = String(options.color);
    const color = hasGlobal("CSS") && CSS.supports?.("color", raw) ? raw : "transparent";
    const alpha = Math.round(Math.max(0, Math.min(1, options.opacity)) * 100);
    styleEl ?? (styleEl = getSharedStyle(container.ownerDocument));
    writeRule(
      `::highlight(${name}) { background-color: color-mix(in srgb, ${color} ${alpha}%, transparent); color: inherit; }`
    );
  }
  return {
    tier: "highlight-api",
    mount: render,
    update: render,
    bandFor: () => null,
    unmount() {
      if (detectHighlightApi()) CSS.highlights.delete(name);
      highlight2 = null;
      if (!styleEl) return;
      writeRule("");
      if (!styleEl.textContent?.trim()) styleEl.remove();
      styleEl = null;
    }
  };
}

// src/render/animation.ts
var EASE_OUT = [0, 0, 0.58, 1];
var NAMED_EASINGS = /* @__PURE__ */ new Map([
  ["ease", [0.25, 0.1, 0.25, 1]],
  ["ease-in", [0.42, 0, 1, 1]],
  ["ease-out", EASE_OUT],
  ["ease-in-out", [0.42, 0, 0.58, 1]]
]);
function cubicBezierEaser(p1x, p1y, p2x, p2y) {
  const cx = 3 * p1x;
  const bx = 3 * (p2x - p1x) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * p1y;
  const by = 3 * (p2y - p1y) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-4) break;
      const d = slopeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sampleY(t);
  };
}
function parseEasing(easing) {
  if (easing === "linear") return (t) => t;
  const m = /cubic-bezier\(([^)]+)\)/.exec(easing);
  const parsed = m ? m[1].split(",").map(Number) : null;
  const pts = NAMED_EASINGS.get(easing) ?? (parsed && parsed.length === 4 && parsed.every(Number.isFinite) ? parsed : EASE_OUT);
  return cubicBezierEaser(pts[0], pts[1], pts[2], pts[3]);
}
function setClip(el, path) {
  el.style.clipPath = path;
  el.style.setProperty("-webkit-clip-path", path);
}
var FADE_IN_MS = 50;
function drawItems(bandFor, lines, stagger) {
  const items = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const node = bandFor(line.seed);
    if (!node) continue;
    items.push({
      node,
      full: line.clipPath,
      build: line.clipAtFront,
      width: line.box.width,
      minFront: line.minFront,
      startMs: i * stagger
    });
  }
  return items;
}
function showFull(items) {
  for (const it of items) {
    setClip(it.node, it.full);
    it.node.style.opacity = "";
  }
}
function primeClosed(items) {
  for (const it of items) setClip(it.node, it.build(0));
}
function applyDrawOn(container, bandFor, lines, animation, env) {
  let items = drawItems(bandFor, lines, animation.stagger);
  const inert = items.length === 0 || env.prefersReducedMotion || !animation.draw || !hasGlobal("requestAnimationFrame");
  if (inert) {
    showFull(items);
    return Object.assign(() => {
    }, {
      retarget: (next) => showFull(drawItems(bandFor, next, animation.stagger)),
      replay: () => showFull(items)
    });
  }
  const ease = parseEasing(animation.easing);
  const duration = Math.max(1, animation.duration);
  const fadeMs = Math.min(FADE_IN_MS, duration * 0.5);
  let raf = 0;
  let startTime = 0;
  let observer = null;
  let played = false;
  function frame(now) {
    if (startTime === 0) startTime = now;
    let done = true;
    for (const it of items) {
      const elapsed = now - startTime - it.startMs;
      const t = elapsed / duration;
      if (t >= 1) {
        setClip(it.node, it.full);
        it.node.style.opacity = "";
        continue;
      }
      done = false;
      const p = t <= 0 ? 0 : ease(t);
      const front = p <= 0 ? 0 : it.minFront + p * (it.width - it.minFront);
      setClip(it.node, it.build(front));
      it.node.style.opacity = elapsed >= fadeMs ? "" : (Math.max(0, elapsed) / fadeMs).toFixed(3);
    }
    raf = done ? 0 : requestAnimationFrame(frame);
  }
  function play() {
    startTime = 0;
    primeClosed(items);
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  if (animation.trigger === "in-view" && hasGlobal("IntersectionObserver")) {
    primeClosed(items);
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (played && !animation.repeat) return;
        if (animation.repeat) stop();
        played = true;
        play();
        if (!animation.repeat) {
          observer?.disconnect();
          observer = null;
        }
      },
      { threshold: animation.threshold, rootMargin: animation.rootMargin }
    );
    observer.observe(container);
  } else {
    played = true;
    play();
  }
  return Object.assign(
    () => {
      stop();
      observer?.disconnect();
      observer = null;
      showFull(items);
    },
    {
      retarget(next) {
        items = drawItems(bandFor, next, animation.stagger);
        if (raf !== 0) return;
        if (played) showFull(items);
        else primeClosed(items);
      },
      replay() {
        stop();
        played = true;
        play();
      }
    }
  );
}

// src/render/mark-handle.ts
function createMarkHandle(init) {
  const { renderer, container, reflow, rebuild, replay, retarget } = init;
  const cleanups = init.cleanup ? [...init.cleanup] : [];
  let userOptions = { ...init.userOptions };
  let resolved = init.options;
  let showing = true;
  let removed = false;
  return {
    get tier() {
      return renderer.tier;
    },
    show() {
      if (removed) return;
      showing = true;
      container.style.visibility = "";
      replay?.();
    },
    hide() {
      if (removed) return;
      showing = false;
      container.style.visibility = "hidden";
    },
    isShowing() {
      return showing && !removed;
    },
    update(opts) {
      if (removed) return;
      userOptions = mergeOptions(userOptions, opts);
      resolved = resolveOptions(userOptions);
      const ctx = rebuild(resolved);
      renderer.update(ctx);
      retarget?.(ctx.lines);
      container.style.visibility = showing ? "" : "hidden";
    },
    remove() {
      if (removed) return;
      removed = true;
      showing = false;
      reflow();
      for (const dispose of cleanups) {
        try {
          dispose();
        } catch {
        }
      }
      cleanups.length = 0;
      renderer.unmount();
      teardownContainer(container);
    }
  };
}

// src/render/highlight.ts
var INERT_HANDLE = {
  tier: "css",
  show() {
  },
  hide() {
  },
  update() {
  },
  remove() {
  },
  isShowing: () => false
};
var RENDERERS = {
  svg: createSvgRenderer,
  css: createCssRenderer,
  "highlight-api": createHighlightApiRenderer
};
function defaultSnap(target) {
  if (!(target instanceof Object) || target instanceof Element) return "line";
  if (hasGlobal("Range") && target instanceof Range) return "word";
  if (hasGlobal("Selection") && target instanceof Selection) return "word";
  return "text" in target ? "word" : "line";
}
function snapRanges(ranges, mode) {
  return mode === "none" ? ranges : ranges.map((r) => snapRangeToBounds(r, mode));
}
function elementOf2(node) {
  return node instanceof Element ? node : node.parentElement;
}
function reflowTargets(host, ranges) {
  const seen = /* @__PURE__ */ new Set([host]);
  for (const range of ranges) {
    for (const node of [range.startContainer, range.endContainer, range.commonAncestorContainer]) {
      const el = elementOf2(node);
      if (el) seen.add(el);
    }
  }
  return [...seen];
}
function hostFor(ranges) {
  for (const range of ranges) {
    const el = elementOf2(range.commonAncestorContainer);
    if (el) return el.ownerDocument.body ?? el.ownerDocument.documentElement;
  }
  return null;
}
function measureLines(ranges, container, cachedOrigin, anchorHost) {
  if (ranges.length === 0) return [];
  const origin = cachedOrigin ?? container.getBoundingClientRect();
  const hostRect = anchorHost?.getBoundingClientRect();
  const lineRects = rangesToLineRects(
    ranges,
    void 0,
    origin.top,
    anchorHost && hostRect ? { scope: anchorHost, columnBounds: { left: hostRect.left, right: hostRect.right } } : void 0
  );
  for (const rect of lineRects) {
    rect.left -= origin.left;
    rect.top -= origin.top;
  }
  return lineRects;
}
function linesToGeometry(locals, options, flowReversed = false, profileFor) {
  return locals.map((local) => {
    const seed = options.seed == null ? local.seed : hashU32(options.seed + local.seed);
    return buildMarkGeometry(local, options, seed, flowReversed, profileFor?.(local));
  });
}
function isSelectionBackward(selection) {
  const { anchorNode, focusNode } = selection;
  if (selection.isCollapsed || !anchorNode || !focusNode) return false;
  if (anchorNode === focusNode) return selection.focusOffset < selection.anchorOffset;
  return (anchorNode.compareDocumentPosition(focusNode) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
}
function mountMark(ranges, userOptions, resolved, host = hostFor(ranges), rangeSource, cleanup = []) {
  if (!host) return INERT_HANDLE;
  const container = createOverlayContainer(host);
  const env = detectEnvironment();
  let activeRanges = ranges;
  let cached = null;
  const buildContext = (opts) => {
    if (cached === null || cached.snap !== opts.snap) {
      cached = { snap: opts.snap, lines: measureLines(snapRanges(activeRanges, opts.snap), container) };
    }
    return { container, options: opts, lines: linesToGeometry(cached.lines, opts), ranges: activeRanges };
  };
  const initialContext = buildContext(resolved);
  const renderer = RENDERERS[selectTier(resolved.renderer, env, initialContext.lines.length)]();
  renderer.mount(initialContext);
  const anim = applyDrawOn(
    container,
    (seed) => renderer.bandFor(seed),
    initialContext.lines,
    resolved.animation,
    env
  );
  const reflow = createReflowObserver(reflowTargets(host, activeRanges), () => {
    cached = null;
    const ctx = buildContext(resolved);
    renderer.update(ctx);
    anim.retarget(ctx.lines);
  });
  return createMarkHandle({
    options: resolved,
    userOptions,
    renderer,
    container,
    reflow,
    cleanup: [anim, ...cleanup],
    replay: anim.replay,
    retarget: anim.retarget,
    rebuild: (opts) => {
      Object.assign(resolved, opts);
      if (rangeSource) {
        activeRanges = rangeSource();
        cached = null;
      }
      return buildContext(resolved);
    }
  });
}
function highlight(target, options, host) {
  if (!hasDom()) return INERT_HANDLE;
  const userOptions = { snap: defaultSnap(target), ...options };
  const resolved = resolveOptions(userOptions);
  const ranges = toRanges(target);
  if (ranges.length === 0) return INERT_HANDLE;
  return mountMark(ranges, userOptions, resolved, host ?? void 0);
}
function highlightAll(options) {
  if (!hasDom()) return INERT_HANDLE;
  const root = document.body ?? document.documentElement;
  const userOptions = { snap: "line", ...options };
  const resolved = resolveOptions(userOptions);
  const collect = () => {
    const ranges = collectPageRanges({ root });
    for (const el of root.querySelectorAll("[data-highlight]")) ranges.push(...toRanges(el));
    return ranges;
  };
  let handle;
  const watcher = createMutationWatcher(root, () => handle.update({}));
  handle = mountMark(collect(), userOptions, resolved, root, collect, [watcher]);
  return handle;
}
var CLEAR_FADE_MS = 200;
var activeSelection = /* @__PURE__ */ new WeakMap();
function highlightSelection(options) {
  if (!hasDom()) return INERT_HANDLE;
  const env = detectEnvironment();
  if (env.coarsePointer) return INERT_HANDLE;
  activeSelection.get(document)?.remove();
  let userOptions = { snap: "word", ...options };
  let resolved = resolveOptions(userOptions);
  let currentHost = null;
  let container = null;
  let reflowDisconnect = () => {
  };
  let renderer = null;
  let currentRanges = [];
  let rafId = 0;
  let clearTimer = null;
  const ensureAnchor = (anchor) => {
    if (anchor === currentHost && container) return false;
    if (container) {
      ensurePositioned(anchor);
      anchor.appendChild(container);
    } else {
      container = createOverlayContainer(anchor);
    }
    currentHost = anchor;
    return true;
  };
  const tracker = env.prefersReducedMotion ? null : new SelectionVelocityTracker();
  let dragging = false;
  const onPointerDown = (e) => {
    if (e.button !== 0 || e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    dragging = true;
    tracker?.reset();
  };
  const endDrag = () => {
    if (rafId) renderNow();
    dragging = false;
  };
  if (tracker) {
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", endDrag, true);
    document.addEventListener("pointercancel", endDrag, true);
    window.addEventListener("blur", endDrag);
  }
  const rebuild = (ranges, flowReversed, origin) => {
    const snapped = snapRanges(ranges, resolved.snap);
    const profileFor = tracker && resolved.speed.enabled && dragging ? (local) => tracker.profileForLine(
      { top: local.top, height: local.height, left: local.left, width: local.width },
      resolved.speed
    ) : void 0;
    const lines = linesToGeometry(
      measureLines(snapped, container, origin, currentHost ?? void 0),
      resolved,
      flowReversed,
      profileFor
    );
    return { container, options: resolved, lines, ranges };
  };
  const fadeTargets = () => {
    const targets = [];
    if (container) targets.push(container);
    if (renderer?.layer) targets.push(renderer.layer);
    return targets;
  };
  const resetFade = (targets) => {
    for (const el of targets) {
      el.style.transition = "";
      el.style.opacity = "";
    }
  };
  const sample = () => {
    if (!tracker || !dragging || !resolved.speed.enabled || !container) return;
    const selection = document.getSelection();
    if (!selection || selection.isCollapsed) return;
    const origin = container.getBoundingClientRect();
    tracker.recordSample(selection, origin.left, origin.top, performance.now(), resolved.speed.smoothing);
  };
  const renderSelection = () => {
    const selection = document.getSelection();
    const ranges = [];
    let flowReversed = false;
    if (selection && !selection.isCollapsed) {
      flowReversed = isSelectionBackward(selection);
      for (let i = 0; i < selection.rangeCount; i++) ranges.push(selection.getRangeAt(i).cloneRange());
    }
    const painted = excludeMarkedSubtrees(ranges);
    const cleared = painted.length === 0 && currentRanges.length > 0;
    currentRanges = painted;
    if (cleared && resolved.fadeOnClear && renderer && !env.prefersReducedMotion) {
      const targets = fadeTargets();
      for (const el of targets) {
        el.style.transition = `opacity ${CLEAR_FADE_MS}ms ease-out`;
        el.style.opacity = "0";
      }
      clearTimer = setTimeout(() => {
        clearTimer = null;
        if (!container) return;
        renderer?.update(rebuild([], false));
        resetFade(targets);
      }, CLEAR_FADE_MS);
      return;
    }
    if (clearTimer !== null) {
      clearTimeout(clearTimer);
      clearTimer = null;
    }
    resetFade(fadeTargets());
    if (painted.length > 0) {
      const anchor = findSelectionAnchor(painted[0].commonAncestorContainer);
      if (ensureAnchor(anchor)) {
        reflowDisconnect();
        reflowDisconnect = createReflowObserver(reflowTargets(anchor, painted), () => {
          if (currentRanges.length > 0) renderNow();
        });
      }
    }
    if (!container) return;
    const context = rebuild(painted, flowReversed, container.getBoundingClientRect());
    if (renderer) {
      renderer.update(context);
    } else {
      renderer = RENDERERS[selectTier(resolved.renderer, env, context.lines.length)]();
      renderer.mount(context);
    }
  };
  const renderNow = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    renderSelection();
  };
  const onSelectionChange = () => {
    sample();
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      renderSelection();
    });
  };
  document.addEventListener("selectionchange", onSelectionChange);
  renderSelection();
  let showing = true;
  let removed = false;
  const handle = {
    get tier() {
      return renderer?.tier ?? "css";
    },
    show() {
      if (removed) return;
      showing = true;
      if (container) container.style.visibility = "";
    },
    hide() {
      if (removed) return;
      showing = false;
      if (container) container.style.visibility = "hidden";
    },
    isShowing() {
      return showing && !removed && currentRanges.length > 0;
    },
    update(opts) {
      if (removed) return;
      userOptions = mergeOptions(userOptions, opts);
      resolved = resolveOptions(userOptions);
      renderNow();
    },
    remove() {
      if (removed) return;
      removed = true;
      showing = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (clearTimer !== null) clearTimeout(clearTimer);
      reflowDisconnect();
      document.removeEventListener("selectionchange", onSelectionChange);
      if (tracker) {
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("pointerup", endDrag, true);
        document.removeEventListener("pointercancel", endDrag, true);
        window.removeEventListener("blur", endDrag);
        tracker.reset();
      }
      renderer?.unmount();
      renderer = null;
      if (container) {
        teardownContainer(container);
        container = null;
        currentHost = null;
      }
      if (activeSelection.get(document) === handle) activeSelection.delete(document);
    }
  };
  activeSelection.set(document, handle);
  return handle;
}
function group(handles) {
  const marks = [...handles];
  return {
    get marks() {
      return marks;
    },
    show() {
      for (const handle of marks) handle.show();
    },
    hide() {
      for (const handle of marks) handle.hide();
    },
    remove() {
      for (const handle of marks) handle.remove();
    }
  };
}
export {
  DEFAULT_OPTIONS,
  PALETTES,
  buildClipPath,
  buildEdge,
  buildMarkGeometry,
  buildPoolGradient,
  collectPageRanges,
  computeAnchor,
  createCssRenderer,
  createHighlightApiRenderer,
  createMutationWatcher,
  createReflowObserver,
  createSvgRenderer,
  defaultSwatch,
  detectEnvironment,
  findSelectionAnchor,
  findTextRanges,
  getPalette,
  group,
  hashJitter,
  hashU32,
  highlight,
  highlightAll,
  highlightSelection,
  mergeOptions,
  mulberry,
  rangesToLineRects,
  resolveOptions,
  resolveSwatch,
  selectTier,
  snapRangeToBounds,
  toRanges
};
