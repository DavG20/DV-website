// Charts for pages/tasks.html. Marks get class names from css/style.css and the same colors inline,
// so the charts stay colored even if the browser serves an old cached stylesheet.
// Data: Anthropic Economic Index, June 2026 release (global figures for May 2026).

(() => {
  const DATA_ROOT = document.body.dataset.dataRoot || "../data";
  const tooltip = d3.select("#tooltip");
  const pct = (v) => `${d3.format(".1f")(v)}%`;
  const has = (selector) => Boolean(document.querySelector(selector));

  const PATTERNS = ["Directive", "Feedback loop", "Task iteration", "Learning", "Validation", "None"];
  const PATTERN_TEXT = {
    Directive: "The person hands over the task and Claude completes it in one go.",
    "Feedback loop": "Claude completes the task, guided only by feedback such as error messages.",
    "Task iteration": "The person and Claude refine the work together over several turns.",
    Learning: "The person uses Claude to understand something, not to get it done.",
    Validation: "The person asks Claude to check work they did themselves.",
    None: "No clear collaboration pattern.",
  };
  // Automation share bins for the circle packing (below 50% = mostly augmentation)
  const AUTO_BINS = [30, 40, 50, 60, 70];
  const AUTO_LABELS = ["Under 30%", "30–40%", "40–50%", "50–60%", "60–70%", "70% and over"];

  // Same values as the custom properties in css/style.css (blue = augmentation, orange = automation)
  const C = {
    blue200: "#9dc8f7", blue250: "#84b9f3", blue400: "#338ced", blue500: "#2370cd", blue600: "#1757ac", blue700: "#0e3d7e",
    auto200: "#f6d2b0", auto300: "#e8a46a", auto400: "#e0914f", auto700: "#a34c0c",
    grey: "#d6d6d6", seafoam: "#2a9d8f", accent: "#0a7c74", slate: "#7d8996",
    surface: "#fffcf8", sand: "#e8edf5", border: "#cfd8e4", axis: "#c2c2c2", text: "#182230", unige: "#012578",
  };
  const PAT_COLORS = [C.auto700, C.auto300, C.blue700, C.blue500, C.blue250, C.grey];
  const AUTO_COLORS = [C.blue600, C.blue400, C.blue200, C.auto200, C.auto400, C.auto700];
  const DOT_COLORS = { "dot-chat": C.seafoam, "dot-api": C.blue700, "dot-with": C.accent, "dot-without": C.slate };

  // ---------- Tooltip helpers ----------

  function moveTooltip(event) {
    const node = tooltip.node();
    const x = Math.min(event.clientX + 14, window.innerWidth - node.offsetWidth - 8);
    const y = event.clientY - node.offsetHeight - 10;
    tooltip.style("left", `${x}px`).style("top", `${y < 8 ? event.clientY + 16 : y}px`);
  }

  function addHover(selection, html) {
    selection
      .on("mouseenter", function (event, d) {
        d3.select(this).classed("active", true);
        tooltip.html(html(d)).classed("visible", true);
        moveTooltip(event);
      })
      .on("mousemove", moveTooltip)
      .on("mouseleave", function () {
        d3.select(this).classed("active", false);
        tooltip.classed("visible", false);
      });
  }

  function createSvg(container, width, height, label) {
    return d3
      .select(container)
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("role", "img")
      .attr("aria-label", label);
  }

  function legend(container, labels, classFor, colorFor) {
    const items = d3.select(container).selectAll("li").data(labels).join("li");
    items
      .append("span")
      .attr("class", (d, i) => `swatch ${classFor(d, i)}`)
      .style("display", "inline-block")
      .style("width", "12px")
      .style("height", "12px")
      .style("background", (d, i) => colorFor(d, i));
    items.append("span").text((d) => d);
  }

  // ---------- Motion helpers ----------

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
      { threshold: 0.25 }
    );
    io.observe(el);
  }

  // Hovering a legend item fades every mark that doesn't belong to it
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

  // Count a number up from 0 inside an element (HTML or SVG text)
  function countUp(selection, to, format, ms = 1200) {
    selection
      .transition()
      .duration(dur(ms))
      .ease(d3.easeCubicOut)
      .tween("text", function () {
        const i = d3.interpolateNumber(0, to);
        return (t) => {
          this.textContent = format(i(t));
        };
      });
  }

  function statTiles() {
    d3.selectAll(".stat-number").each(function () {
      const el = d3.select(this);
      const to = +this.dataset.count;
      const suffix = this.dataset.suffix || "";
      el.text(`0${suffix}`);
      countUp(el, to, (v) => `${Math.round(v)}${suffix}`, 1400);
    });
  }

  function truncate(text, max) {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  // ---------- 1. Pie charts: collaboration patterns, Claude.ai vs API ----------

  function pieCharts(data) {
    const platforms = [
      { key: "Claude.ai", title: "Claude.ai (people chatting)" },
      { key: "API", title: "API (businesses' own software)" },
    ];
    const radius = 140;
    const cell = 480;
    const top = 50;
    const padX = 50;
    const width = cell * platforms.length + padX * 2;
    const height = top + radius * 2 + 30;

    legend("#legend-pie", PATTERNS, (d, i) => `pat-${i}`, (d, i) => PAT_COLORS[i]);

    const svg = createSvg(
      "#chart-pie",
      width,
      height,
      "Two pie charts comparing how conversations split across collaboration patterns on Claude.ai and the API"
    );
    const pie = d3.pie().sort(null).value((d) => d.share);
    const arc = d3.arc().innerRadius(radius * 0.52).outerRadius(radius).padAngle(0.006);
    const labelArc = d3.arc().innerRadius(radius * 0.77).outerRadius(radius * 0.77);
    legendHighlight("#legend-pie", "#chart-pie .slice, #chart-pie .slice-label, #chart-pie .slice-callout", (d) => (d.data || d.d.data).pattern);

    platforms.forEach((p, pi) => {
      const values = PATTERNS.map((pattern) => data.find((d) => d.platform === p.key && d.pattern === pattern));
      const automation = d3.sum(values.filter((v) => v.mode === "Automation"), (v) => v.share);
      const g = svg.append("g").attr("transform", `translate(${padX + pi * cell + cell / 2},${top + radius})`);

      svg
        .append("text")
        .attr("class", "waffle-title")
        .attr("x", padX + pi * cell + cell / 2)
        .attr("y", 20)
        .attr("text-anchor", "middle")
        .text(p.title);

      const slices = g
        .selectAll("path")
        .data(pie(values))
        .join("path")
        .attr("class", (d) => `mark slice pat-${PATTERNS.indexOf(d.data.pattern)}`)
        .attr("d", (d) => arc({ ...d, endAngle: d.startAngle }))
        .attr("fill", (d) => PAT_COLORS[PATTERNS.indexOf(d.data.pattern)])
        .attr("stroke", C.surface)
        .attr("stroke-width", 2)
        .call(
          addHover,
          (d) =>
            `<strong>${d.data.pattern} · ${p.key}</strong>${pct(d.data.share)} of conversations<br>` +
            `<span class="tooltip-note">${d.data.mode === "None" ? "" : `${d.data.mode}. `}${PATTERN_TEXT[d.data.pattern]}</span>`
        );

      // Hovered slice pops out, the others fade
      slices
        .on("mouseenter.pop", function (event, d) {
          const a = (d.startAngle + d.endAngle) / 2;
          d3.select(this).transition("pop").duration(200).attr("transform", `translate(${Math.sin(a) * 10},${-Math.cos(a) * 10})`);
          slices.filter((s) => s !== d).transition("pop").duration(200).style("opacity", 0.45);
        })
        .on("mouseleave.pop", function () {
          slices.transition("pop").duration(200).attr("transform", null).style("opacity", 1);
        });

      // Big automation share in the middle of the donut
      const center = g.append("g").attr("pointer-events", "none");
      const centerNum = center
        .append("text")
        .attr("text-anchor", "middle")
        .attr("y", 6)
        .attr("font-family", "Fraunces, Georgia, serif")
        .attr("font-size", 38)
        .attr("font-weight", 700)
        .attr("fill", C.auto700)
        .text("0%");
      center
        .append("text")
        .attr("text-anchor", "middle")
        .attr("y", 28)
        .attr("font-size", 12)
        .attr("font-weight", 600)
        .attr("fill", C.text)
        .text("automation");

      // Direct labels: inside the slices big enough to hold them
      g.selectAll("text.slice-label")
        .data(pie(values).filter((d) => d.data.share >= 6))
        .join("text")
        .attr("class", (d) => `slice-label ${[0, 2, 3].includes(PATTERNS.indexOf(d.data.pattern)) ? "on-dark" : ""}`)
        .attr("transform", (d) => `translate(${labelArc.centroid(d)})`)
        .attr("text-anchor", "middle")
        .attr("dy", "0.35em")
        .attr("font-size", 13)
        .attr("font-weight", 600)
        .attr("pointer-events", "none")
        .attr("fill", (d) => ([0, 2, 3].includes(PATTERNS.indexOf(d.data.pattern)) ? "#fff" : C.text))
        .text((d) => `${Math.round(d.data.share)}%`);

      // ...and outside, with a leader line and pattern name, for the small ones (spread so they don't overlap)
      const edge = d3.arc().innerRadius(radius).outerRadius(radius);
      const small = pie(values)
        .filter((d) => d.data.share < 6)
        .map((d) => {
          const [cx, cy] = edge.centroid(d);
          return { d, cx, cy, side: cx < 0 ? -1 : 1, y: cy };
        });
      [-1, 1].forEach((side) => {
        const list = small.filter((s) => s.side === side).sort((a, b) => a.y - b.y);
        list.forEach((s, i) => {
          if (i > 0 && s.y < list[i - 1].y + 16) s.y = list[i - 1].y + 16;
        });
      });
      const outer = g.selectAll("g.slice-callout").data(small).join("g").attr("class", "slice-callout").attr("pointer-events", "none");
      outer
        .append("polyline")
        .attr("points", (s) => `${s.cx},${s.cy} ${s.side * (radius + 10)},${s.y} ${s.side * (radius + 16)},${s.y}`)
        .attr("fill", "none")
        .attr("stroke", C.slate)
        .attr("stroke-width", 1);
      outer
        .append("text")
        .attr("x", (s) => s.side * (radius + 19))
        .attr("y", (s) => s.y)
        .attr("dy", "0.35em")
        .attr("text-anchor", (s) => (s.side < 0 ? "end" : "start"))
        .attr("font-size", 11.5)
        .attr("font-weight", 600)
        .attr("fill", C.text)
        .text((s) => `${s.d.data.pattern} ${d3.format(".1f")(s.d.data.share)}%`);

      const labelsAndCallouts = g.selectAll("text.slice-label, g.slice-callout").style("opacity", 0);
      whenVisible("#chart-pie", () => {
        const sweep = d3.interpolate(0, 2 * Math.PI);
        slices
          .transition()
          .delay(dur(pi * 250))
          .duration(dur(1200))
          .ease(d3.easeCubicInOut)
          .attrTween("d", (d) => (t) => {
            const a = sweep(t);
            return arc({ ...d, startAngle: Math.min(d.startAngle, a), endAngle: Math.min(d.endAngle, a) });
          });
        labelsAndCallouts.transition().delay(dur(1100 + pi * 250)).duration(dur(500)).style("opacity", 1);
        countUp(centerNum, automation, (v) => `${Math.round(v)}%`, 1400);
      });

      svg
        .append("text")
        .attr("class", "axis-label")
        .attr("x", padX + pi * cell + cell / 2)
        .attr("y", height - 6)
        .attr("text-anchor", "middle")
        .text(`Automation patterns: ${pct(automation)}`);
    });
  }

  // ---------- 2. Circle packing: work activities ----------

  function circlePacking(data) {
    const size = 760;
    const autoBin = (v) => d3.bisectRight(AUTO_BINS, v);

    legend("#legend-pack", AUTO_LABELS, (d, i) => `auto-${i}`, (d, i) => AUTO_COLORS[i]);
    legendHighlight("#legend-pack", "#chart-pack .pack-leaf", (d) => AUTO_LABELS[autoBin(d.data.automation_pct)]);

    const groups = d3.groups(data, (d) => d.activity_group).map(([name, children]) => ({ name, children }));
    const root = d3
      .hierarchy({ name: "All activities", children: groups })
      .sum((d) => d.share || 0)
      .sort((a, b) => b.value - a.value);
    d3.pack().size([size, size]).padding((d) => (d.depth === 0 ? 8 : d.value >= 3 ? 18 : 3))(root);

    const svg = createSvg(
      "#chart-pack",
      size,
      size,
      "Circle packing of work activities in Claude.ai conversations, grouped by O*NET activity group and colored by automation share"
    );

    const groupCircles = svg
      .append("g")
      .selectAll("circle")
      .data(root.descendants().filter((d) => d.depth === 1))
      .join("circle")
      .attr("class", "pack-group")
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", 0)
      .attr("fill", C.sand)
      .attr("stroke", C.border)
      .call(addHover, (d) => `<strong>${d.data.name}</strong>${pct(d.value)} of all conversations<br>${d.children.length} activities shown`);

    // Group names curve along the top edge of the larger group circles
    const named = root.descendants().filter((d) => d.depth === 1 && d.value >= 3);
    const defs = svg.append("defs");
    named.forEach((d, i) => {
      const r = d.r - 7;
      defs
        .append("path")
        .attr("id", `pack-arc-${i}`)
        .attr("d", `M ${d.x - r},${d.y} A ${r},${r} 0 0 1 ${d.x + r},${d.y}`);
    });
    svg
      .append("g")
      .selectAll("text")
      .data(named)
      .join("text")
      .attr("class", "pack-group-label")
      .attr("fill", C.unige)
      .attr("font-size", 11)
      .attr("font-weight", 600)
      .append("textPath")
      .attr("href", (d, i) => `#pack-arc-${i}`)
      .attr("startOffset", "50%")
      .attr("text-anchor", "middle")
      .text((d) => truncate(d.data.name, Math.floor(d.r / 2.3)));

    const leaves = svg
      .append("g")
      .selectAll("circle")
      .data(root.leaves())
      .join("circle")
      .attr("class", (d) => `mark pack-leaf auto-${autoBin(d.data.automation_pct)}`)
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", 0)
      .attr("fill", (d) => AUTO_COLORS[autoBin(d.data.automation_pct)])
      .attr("stroke", C.surface)
      .attr("stroke-width", 1)
      .call(
        addHover,
        (d) =>
          `<strong>${d.data.activity}</strong>Group: ${d.data.activity_group}<br>` +
          `${pct(d.data.share)} of all conversations<br>Automation: ${pct(d.data.automation_pct)} · ` +
          `augmentation: ${pct(100 - d.data.automation_pct)}`
      );

    // Label the larger activities inside their circle
    const labels = svg
      .append("g")
      .attr("class", "pack-labels")
      .selectAll("text")
      .data(root.leaves().filter((d) => d.r >= 30))
      .join("text")
      .attr("class", (d) => `pack-label ${[0, 1, 5].includes(autoBin(d.data.automation_pct)) ? "on-dark" : ""}`)
      .attr("x", (d) => d.x)
      .attr("y", (d) => d.y)
      .attr("text-anchor", "middle")
      .attr("font-size", 10.5)
      .attr("pointer-events", "none")
      .attr("fill", (d) => ([0, 1, 5].includes(autoBin(d.data.automation_pct)) ? "#fff" : C.text));

    const packText = svg.selectAll(".pack-group-label, .pack-labels").style("opacity", 0);
    whenVisible("#chart-pack", () => {
      groupCircles.transition().duration(dur(700)).ease(d3.easeCubicOut).attr("r", (d) => d.r);
      leaves
        .transition()
        .delay((d, i) => dur(350 + i * 14))
        .duration(dur(650))
        .ease(d3.easeBackOut.overshoot(1.4))
        .attr("r", (d) => Math.max(0, d.r));
      packText.transition().delay(dur(1300)).duration(dur(600)).style("opacity", 1);
    });

    // Hovered activity grows a little
    leaves
      .on("mouseenter.grow", function (event, d) {
        d3.select(this).raise().transition("grow").duration(150).attr("r", d.r * 1.12).attr("stroke", C.text).attr("stroke-width", 2);
      })
      .on("mouseleave.grow", function (event, d) {
        d3.select(this).transition("grow").duration(150).attr("r", d.r).attr("stroke", C.surface).attr("stroke-width", 1);
      });

    labels.each(function (d) {
      const words = d.data.activity.replace(/\.$/, "").split(" ");
      const maxChars = Math.max(8, Math.floor(d.r / 3.6));
      const lines = [];
      let line = "";
      for (const w of words) {
        if ((line + " " + w).trim().length > maxChars && line) {
          lines.push(line);
          line = w;
        } else {
          line = (line + " " + w).trim();
        }
      }
      lines.push(line);
      const shown = lines.slice(0, 3);
      if (lines.length > 3) shown[2] = `${shown[2]}…`;
      shown.push(d.r >= 48 ? `${pct(d.data.share)} · ${Math.round(d.data.automation_pct)}% auto` : pct(d.data.share));
      const text = d3.select(this);
      shown.forEach((l, i) => {
        text
          .append("tspan")
          .attr("x", d.x)
          .attr("dy", i === 0 ? `${-(shown.length - 1) * 0.55}em` : "1.1em")
          .attr("font-weight", i === shown.length - 1 ? 700 : 500)
          .text(l);
      });
    });
  }

  // ---------- 3 & 4. Dumbbell plots ----------

  function dumbbell(container, rows, opts) {
    legend(opts.legend, opts.labels, (d, i) => opts.dotClass[i], (d, i) => DOT_COLORS[opts.dotClass[i]]);
    d3.selectAll(`${opts.legend} .swatch`).style("border-radius", "50%");

    const width = 900;
    const margin = { top: 10, right: 60, bottom: 44, left: 330 };
    const height = margin.top + margin.bottom + rows.length * 30;

    const svg = createSvg(container, width, height, opts.ariaLabel);
    const x = d3.scaleLinear().domain(opts.domain).range([margin.left, width - margin.right]);
    const y = d3
      .scaleBand()
      .domain(rows.map((d) => d.occupation_group))
      .range([margin.top, height - margin.bottom])
      .padding(0.4);
    const cy = (d) => y(d.occupation_group) + y.bandwidth() / 2;

    svg
      .append("g")
      .attr("class", "grid")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(opts.ticks).tickSize(-(height - margin.top - margin.bottom)).tickFormat(""))
      .call((g) => g.selectAll("line").attr("stroke", "#e7e7e7"))
      .call((g) => g.select(".domain").remove());

    svg
      .append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(opts.ticks).tickFormat(opts.tickFormat));

    svg
      .append("g")
      .attr("class", "axis")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).tickSize(0).tickPadding(10).tickFormat((d) => truncate(d, 46)))
      .call((g) => g.select(".domain").remove());

    svg
      .append("text")
      .attr("class", "axis-label")
      .attr("x", width - margin.right)
      .attr("y", height - 6)
      .attr("text-anchor", "end")
      .text(opts.axisLabel);

    const row = svg.append("g").selectAll("g").data(rows).join("g").attr("class", "dumbbell-row");

    row
      .append("line")
      .attr("class", "dumbbell-line")
      .attr("x1", (d) => x(opts.a(d)))
      .attr("x2", (d) => x(opts.a(d)))
      .attr("y1", cy)
      .attr("y2", cy)
      .attr("stroke", C.axis)
      .attr("stroke-width", 2);

    [opts.a, opts.b].forEach((accessor, i) => {
      row
        .append("circle")
        .attr("class", `mark dumbbell-dot ${opts.dotClass[i]}`)
        .attr("cx", (d) => x(opts.a(d)))
        .attr("cy", cy)
        .attr("r", 7)
        .attr("fill", DOT_COLORS[opts.dotClass[i]])
        .attr("stroke", C.surface)
        .attr("stroke-width", 2);
    });

    // Value labels: the lower value sits left of its dot, the higher one right of its dot.
    // If the lower dot is too close to the axis, its label goes inside the bar instead.
    const labelLeft = (v, o) => v <= o && (x(v) - margin.left >= 40 || x(o) - x(v) < 60);
    [opts.a, opts.b].forEach((accessor, i) => {
      const other = i === 0 ? opts.b : opts.a;
      row
        .append("text")
        .attr("class", "dumbbell-value")
        .attr("x", (d) => x(accessor(d)) + (labelLeft(accessor(d), other(d)) ? -11 : 11))
        .attr("y", cy)
        .attr("dy", "0.35em")
        .attr("text-anchor", (d) => (labelLeft(accessor(d), other(d)) ? "end" : "start"))
        .attr("font-size", 11)
        .attr("font-weight", 600)
        .attr("pointer-events", "none")
        .attr("fill", DOT_COLORS[opts.dotClass[i]])
        .attr("stroke", C.surface)
        .attr("stroke-width", 4)
        .attr("stroke-linejoin", "round")
        .attr("paint-order", "stroke")
        .text((d) => opts.valueFormat(accessor(d)));
    });

    const values = svg.selectAll(".dumbbell-value").style("opacity", 0);
    whenVisible(container, () => {
      const t = (sel) => sel.transition().delay((d, j) => dur(j * 55)).duration(dur(900)).ease(d3.easeCubicOut);
      t(row.select(".dumbbell-line")).attr("x2", (d) => x(opts.b(d)));
      t(row.select(".dumbbell-dot:nth-of-type(2)")).attr("cx", (d) => x(opts.b(d)));
      values.transition().delay((d, j) => dur(700 + Math.floor(j / 2) * 55)).duration(dur(400)).style("opacity", 1);
    });

    // Wide invisible hit area per row for the tooltip
    row
      .append("rect")
      .attr("class", "hit-area")
      .attr("x", margin.left)
      .attr("y", (d) => y(d.occupation_group) - (y.step() - y.bandwidth()) / 2)
      .attr("width", width - margin.left - margin.right)
      .attr("height", y.step())
      .attr("fill", "transparent")
      .call(addHover, opts.tooltip)
      .on("mouseenter.focus", (event, d) => row.transition("focus").duration(150).attr("opacity", (r) => (r === d ? 1 : 0.3)))
      .on("mouseleave.focus", () => row.transition("focus").duration(150).attr("opacity", 1));
  }

  function automationDumbbell(data) {
    const rows = data
      .filter((d) => d.claude_ai_share >= 0.3)
      .sort((a, b) => d3.descending(a.claude_ai_automation, b.claude_ai_automation));
    dumbbell("#chart-dumbbell-auto", rows, {
      legend: "#legend-dumbbell-auto",
      labels: ["Claude.ai (people chatting)", "API (businesses' own software)"],
      dotClass: ["dot-chat", "dot-api"],
      a: (d) => d.claude_ai_automation,
      b: (d) => d.api_automation,
      domain: [0, 100],
      ticks: 10,
      tickFormat: (d) => `${d}%`,
      valueFormat: (v) => `${Math.round(v)}%`,
      axisLabel: "Share of conversations that are automation (rest is augmentation)",
      ariaLabel: "Dumbbell plot of the automation share of AI use by occupation group, Claude.ai compared with the API",
      tooltip: (d) =>
        `<strong>${d.occupation_group}</strong>Automation in the chat app: ${pct(d.claude_ai_automation)}<br>` +
        `Automation via the API: ${pct(d.api_automation)}<br>` +
        `<span class="tooltip-note">${pct(d.claude_ai_share)} of chat and ${pct(d.api_share)} of API task use</span>`,
    });
  }

  function timeDumbbell(data) {
    const rows = data
      .filter((d) => d.claude_ai_share >= 0.3)
      .map((d) => ({ ...d, hours_with_ai: d.minutes_with_ai / 60 }))
      .sort((a, b) => d3.descending(a.hours_without_ai, b.hours_without_ai));
    const hm = (h) => (h >= 1 ? `${d3.format(".1f")(h)} hours` : `${Math.round(h * 60)} minutes`);
    dumbbell("#chart-dumbbell-time", rows, {
      legend: "#legend-dumbbell-time",
      labels: ["Time with AI", "Time without AI"],
      dotClass: ["dot-with", "dot-without"],
      a: (d) => d.hours_with_ai,
      b: (d) => d.hours_without_ai,
      domain: [0, 7],
      ticks: 7,
      tickFormat: (d) => `${d}h`,
      valueFormat: (h) => (h >= 1 ? `${d3.format(".1f")(h)}h` : `${Math.round(h * 60)}m`),
      axisLabel: "Estimated time to complete a typical task (hours)",
      ariaLabel: "Dumbbell plot of the estimated time a task takes with and without AI, by occupation group",
      tooltip: (d) =>
        `<strong>${d.occupation_group}</strong>Without AI: ${hm(d.hours_without_ai)}<br>` +
        `With AI: ${hm(d.hours_with_ai)}<br>` +
        `<span class="tooltip-note">About ${Math.round(d.hours_without_ai / d.hours_with_ai)} times faster</span>`,
    });
  }

  // ---------- Load data ----------

  const num = (d) => {
    for (const [key, value] of Object.entries(d)) {
      if (value !== "" && !Number.isNaN(+value) && !/^\d+-\d+$/.test(value)) d[key] = +value;
    }
    return d;
  };
  const load = (file) => d3.csv(`${DATA_ROOT}/${file}`, num);

  if (has("#stat-row")) whenVisible("#stat-row", statTiles);

  Promise.all([
    load("tasks_collaboration_patterns.csv"),
    load("tasks_work_activities.csv"),
    load("tasks_by_occupation_group.csv"),
  ]).then(([patterns, activities, occupations]) => {
    if (has("#chart-pie")) pieCharts(patterns);
    if (has("#chart-pack")) circlePacking(activities);
    if (has("#chart-dumbbell-auto")) automationDumbbell(occupations);
    if (has("#chart-dumbbell-time")) timeDumbbell(occupations);
  });
})();
