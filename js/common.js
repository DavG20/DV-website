// Shared helpers for every chart page. Load after d3 and before the page's own script:
//   d3 -> js/common.js -> js/<page>.js
// All colors and styles live in css/style.css; marks only get class names.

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

// ---------- Motion (same behavior as the tasks page) ----------

const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const dur = (ms) => (REDUCED ? 0 : ms);

// Run fn once, the first time the element scrolls into view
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

// Hovering a legend item fades every mark that doesn't belong to it.
// keyOf(markDatum) must return the legend label the mark belongs to.
function legendHighlight(container, markSelector, keyOf) {
  d3.select(container)
    .selectAll("li")
    .style("cursor", "pointer")
    .on("mouseenter", function (event, label) {
      d3.select(container).selectAll("li").transition("hl").duration(150).style("opacity", (l) => (l === label ? 1 : 0.4));
      d3.selectAll(markSelector).transition("hl").duration(200).style("opacity", (m) => (keyOf(m) === label ? 1 : 0.15));
    })
    .on("mouseleave", function () {
      d3.select(container).selectAll("li").transition("hl").duration(150).style("opacity", 1);
      d3.selectAll(markSelector).transition("hl").duration(200).style("opacity", 1);
    });
}

// Round shares to whole squares so each waffle has exactly 100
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

// ---------- Loading data ----------

const num = (d) => {
  for (const key of ["value", "share", "observed_exposure", "year"]) {
    if (key in d) d[key] = d[key] === "" ? null : +d[key];
  }
  return d;
};

const load = (file) => d3.csv(`${DATA_ROOT}/${file}`, num);
