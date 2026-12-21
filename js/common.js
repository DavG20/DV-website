// Shared chart helpers. Load order: d3, common.js, then the page script.
// Colors live in the CSS; marks only get class names.

const tooltip = d3.select("#tooltip");
const DATA_ROOT = document.body.dataset.dataRoot || "data";
const pct = (v) => `${d3.format(".1f")(v)}%`;
const has = (selector) => Boolean(document.querySelector(selector));

function showTooltip(event, html) {
  if (tooltip.empty()) return;
  tooltip.html(html).classed("visible", true);
  moveTooltip(event);
}

function moveTooltip(event) {
  if (tooltip.empty()) return;
  const node = tooltip.node();
  const x = Math.min(event.clientX + 14, window.innerWidth - node.offsetWidth - 8);
  const y = event.clientY - node.offsetHeight - 10;
  tooltip.style("left", `${x}px`).style("top", `${y < 8 ? event.clientY + 16 : y}px`);
}

function hideTooltip() {
  if (tooltip.empty()) return;
  tooltip.classed("visible", false);
}

function addHover(selection, html) {
  selection
    .on("mouseenter", function (event, d) {
      d3.select(this).classed("active", true);
      showTooltip(event, html(d));
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", function () {
      d3.select(this).classed("active", false);
      hideTooltip();
    });
}

function createSvg(container, width, height) {
  if (!has(container)) return null;
  return d3
    .select(container)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img");
}

function legend(container, labels, classPrefix) {
  if (!has(container)) return;
  const items = d3.select(container).selectAll("li").data(labels).join("li");
  items.append("span").attr("class", (d, i) => `swatch ${classPrefix}-${i}`);
  items.append("span").text((d) => d);
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// ---------- Motion ----------

const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const dur = (ms) => (REDUCED ? 0 : ms);

// Runs fn once, when the element first scrolls into view.
function whenVisible(selector, fn) {
  const el = document.querySelector(selector);
  if (!el) return;
  if (REDUCED || !("IntersectionObserver" in window)) return fn();
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        fn();
      }
    },
    { threshold: 0.25 },
  );
  io.observe(el);
}

// Hovering a legend item fades the other marks. keyOf(mark) returns the mark's legend label.
function legendHighlight(container, markSelector, keyOf) {
  d3.select(container)
    .selectAll("li")
    .style("cursor", "pointer")
    .on("mouseenter", function (event, label) {
      if (d3.select(container).classed("is-animating")) return;
      d3.select(container).selectAll("li").transition("hl").duration(150).style("opacity", (l) => (l === label ? 1 : 0.4));
      d3.selectAll(markSelector).transition("hl").duration(200).style("opacity", (m) => (keyOf(m) === label ? 1 : 0.15));
    })
    .on("mouseleave", function () {
      if (d3.select(container).classed("is-animating")) return;
      d3.select(container).selectAll("li").transition("hl").duration(150).style("opacity", 1);
      d3.selectAll(markSelector).transition("hl").duration(200).style("opacity", 1);
    });
}

const lockMarks = (selection) => selection.style("opacity", 0).style("pointer-events", "none");
const unlockOnEnd = (transition) => transition.on("end.unlock", function () { d3.select(this).style("pointer-events", null); });

// Like whenVisible, but redraws after the first view reveal immediately.
function revealOnView(selector) {
  let visible = false;
  let latest = null;
  whenVisible(selector, () => {
    visible = true;
    if (latest) latest();
  });
  return (fn) => {
    latest = fn;
    if (visible) fn();
  };
}

// Rounds shares so a waffle always has exactly 100 squares.
function toSquares(values) {
  const floors = values.map((v) => Math.floor(v.share));
  let remaining = 100 - d3.sum(floors);
  const order = values
    .map((v, i) => ({ i, rest: v.share - floors[i] }))
    .sort((a, b) => b.rest - a.rest);
  for (const { i } of order) {
    if (remaining <= 0) break;
    floors[i] += 1;
    remaining -= 1;
  }
  return values.flatMap((v, i) => d3.range(floors[i]).map(() => v));
}

// ---------- Data ----------

const num = (d) => {
  for (const key of ["value", "share", "observed_exposure", "year"]) {
    if (key in d) d[key] = d[key] === "" ? null : +d[key];
  }
  return d;
};

const load = (file) => d3.csv(`${DATA_ROOT}/${file}`, num);

// Keyboard access. Charts attach tooltips with mouse events, so after they draw we
// make marks of small charts focusable and replay the mouse handlers on focus.
// Big charts (heatmap, dots) are skipped so Tab does not stop hundreds of times.
const KEYBOARD_MAX = 40;
const ENTER = ["mouseenter", "mouseover"];
const LEAVE = ["mouseleave", "mouseout"];

function makeKeyboardReachable() {
  document.querySelectorAll("svg").forEach((svg) => {
    if (svg.dataset.keys) return;
    const marks = [...svg.querySelectorAll("*")].filter((el) => el.__on && el.__on.some((l) => ENTER.includes(l.type)));
    if (!marks.length || marks.length > KEYBOARD_MAX) return;
    svg.dataset.keys = "1";
    marks.forEach((el) => {
      const enter = el.__on.find((l) => ENTER.includes(l.type)).type;
      const leave = (el.__on.find((l) => LEAVE.includes(l.type)) || { type: "mouseleave" }).type;
      el.setAttribute("tabindex", 0);
      el.addEventListener("focus", () => {
        const box = el.getBoundingClientRect();
        el.dispatchEvent(new MouseEvent(enter, { clientX: box.left + box.width / 2, clientY: box.top }));
      });
      el.addEventListener("blur", () => el.dispatchEvent(new MouseEvent(leave)));
    });
  });
}

let keyboardTimer;
new MutationObserver(() => {
  clearTimeout(keyboardTimer);
  keyboardTimer = setTimeout(makeKeyboardReachable, 400);
}).observe(document.body, { childList: true, subtree: true });
