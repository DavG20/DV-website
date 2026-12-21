// Charts for pages/tasks.html. Marks get class names from css/style.css and the same colors inline,
// so the charts stay colored even if the browser serves an old cached stylesheet.
// Data: WORKBank (Shao et al., 2025) for the pie charts, Anthropic Economic Index June 2026 release for the
// activity and time charts and the Europe map, and for the violin plot
// Eloundou et al. (2024), "GPTs are GPTs", Science (occupation-level exposure to language models).

(() => {
  const DATA_ROOT = document.body.dataset.dataRoot || "../data";
  const tooltip = d3.select("#tooltip");
  const pct = (v) => `${d3.format(".1f")(v)}%`;
  const has = (selector) => Boolean(document.querySelector(selector));

  // Human Agency Scale levels from WORKBank (Shao et al., 2025). H1–H2: AI does the task; H3–H5: a person stays involved.
  const PATTERNS = ["AI works alone", "AI with a little human input", "Equal partnership", "AI needs human input", "Human stays in charge"];
  const PATTERN_TEXT = {
    "AI works alone": "H1: the AI agent handles the task entirely on its own.",
    "AI with a little human input": "H2: the AI agent needs only minimal human input to do the task well.",
    "Equal partnership": "H3: the AI agent and the person work together as equal partners.",
    "AI needs human input": "H4: the AI agent needs human input to complete the task.",
    "Human stays in charge": "H5: the AI agent cannot work without continuous human involvement.",
  };
  // Automation share bins for the circle packing (below 50% = mostly augmentation)
  const AUTO_BINS = [30, 40, 50, 60, 70];
  const AUTO_LABELS = ["Under 30%", "30–40%", "40–50%", "50–60%", "60–70%", "70% and over"];

  // Same values as the custom properties in css/style.css (blue = augmentation, orange = automation)
  const C = {
    blue200: "#9dc8f7", blue250: "#84b9f3", blue400: "#338ced", blue500: "#2370cd", blue600: "#1757ac", blue700: "#0e3d7e",
    auto200: "#f6d2b0", auto300: "#e8a46a", auto400: "#e0914f", auto700: "#a34c0c",
    grey: "#d6d6d6", seafoam: "#2a9d8f", accent: "#008b8b", slate: "#7d8996",
    surface: "#fffcf8", sand: "#e8edf5", border: "#cfd8e4", axis: "#c2c2c2", text: "#182230", unige: "#012578",
  };
  const PAT_COLORS = [C.auto700, C.auto300, C.blue700, C.blue500, C.blue250];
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

  function truncate(text, max) {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  // ---------- 1. Pie charts: Human Agency Scale, what workers want vs what AI experts say is possible ----------

  function pieCharts(data) {
    const platforms = [
      { key: "Workers", title: "What workers want" },
      { key: "Experts", title: "What AI experts say is possible today" },
    ];
    const radius = 140;
    const cell = 480;
    const top = 50;
    const padX = 120;
    const width = cell * platforms.length + padX * 2;
    const height = top + radius * 2 + 30;

    legend("#legend-pie", PATTERNS, (d, i) => `pat-${i}`, (d, i) => PAT_COLORS[i]);

    const svg = createSvg(
      "#chart-pie",
      width,
      height,
      "Two pie charts comparing the level of human involvement workers want for their tasks with the level AI experts judge technically possible"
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
            `<strong>${d.data.level} · ${d.data.pattern}</strong>${p.title}: ${pct(d.data.share)} of tasks (${d.data.tasks} of 844)<br>` +
            `<span class="tooltip-note">${PATTERN_TEXT[d.data.pattern]}</span>`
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
        .text("AI does the task");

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
        .attr("font-size", 12)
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
        .text(`AI does the task (H1–H2): ${pct(automation)} of tasks`);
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
      "Circle packing of work activities in AI chat conversations, grouped by O*NET activity group and colored by automation share"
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
      .attr("font-size", 12)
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
      .attr("font-size", 12)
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

  // ---------- 3. Violin plot with jittered dots: GPT exposure of occupations, by occupation group ----------
  // Data: Eloundou, Manning, Mishkin & Rock (2024), "GPTs are GPTs", Science. One row per O*NET occupation.
  // exposure_human = share of an occupation's tasks that a language model could speed up by at least half
  // (E1 + 0.5 × E2, rated by human annotators).

  function exposureViolin(data) {
    const groups = d3
      .groups(data, (d) => d.occupation_group)
      .map(([name, rows]) => {
        const values = rows.map((d) => d.exposure_human).sort(d3.ascending);
        return {
          name,
          rows,
          values,
          median: d3.quantile(values, 0.5),
          q1: d3.quantile(values, 0.25),
          q3: d3.quantile(values, 0.75),
        };
      })
      .sort((a, b) => d3.descending(a.median, b.median));

    const LEGEND = ["One occupation", "Spread of occupations (violin)", "Median of the group"];
    const LEGEND_COLORS = [C.blue600, C.blue200, C.auto700];
    legend("#legend-violin", LEGEND, (d, i) => ["violin-dot-key", "violin-area-key", "violin-median-key"][i], (d, i) => LEGEND_COLORS[i]);
    d3.select("#legend-violin .swatch").style("border-radius", "50%");

    const width = 900;
    const rowH = 34;
    const margin = { top: 10, right: 30, bottom: 48, left: 330 };
    const height = margin.top + margin.bottom + groups.length * rowH;

    const svg = createSvg(
      "#chart-violin",
      width,
      height,
      "Violin plot with one dot per occupation, showing how exposed the occupations in each occupation group are to language models"
    );
    const x = d3.scaleLinear().domain([0, 0.9]).range([margin.left, width - margin.right]);
    const y = d3
      .scaleBand()
      .domain(groups.map((g) => g.name))
      .range([margin.top, height - margin.bottom])
      .padding(0.06);

    svg
      .append("g")
      .attr("class", "grid")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(9).tickSize(-(height - margin.top - margin.bottom)).tickFormat(""))
      .call((g) => g.selectAll("line").attr("stroke", "#e7e7e7"))
      .call((g) => g.select(".domain").remove());

    svg
      .append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(9).tickFormat((d) => `${Math.round(d * 100)}%`));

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
      .text("Share of an occupation's tasks exposed to language models");

    // Kernel density estimate (Epanechnikov kernel) on a fixed grid, one per group
    const grid = d3.range(0, 0.9001, 0.01);
    const bw = 0.06;
    const kernel = (u) => (Math.abs(u) <= 1 ? 0.75 * (1 - u * u) : 0);
    groups.forEach((g) => {
      const lo = g.values[0];
      const hi = g.values[g.values.length - 1];
      g.density = grid
        .filter((t) => t >= lo - 0.02 && t <= hi + 0.02)
        .map((t) => [t, d3.mean(g.values, (v) => kernel((t - v) / bw)) / bw]);
    });
    const maxDensity = d3.max(groups, (g) => d3.max(g.density, (d) => d[1]));
    const half = y.bandwidth() / 2;
    const w = d3.scaleLinear().domain([0, maxDensity]).range([0, half]);
    const areaAt = (k) =>
      d3
        .area()
        .curve(d3.curveCatmullRom)
        .x((d) => x(d[0]))
        .y0((d) => -w(d[1]) * k)
        .y1((d) => w(d[1]) * k);

    const row = svg
      .append("g")
      .selectAll("g")
      .data(groups)
      .join("g")
      .attr("class", "violin-row")
      .attr("transform", (g) => `translate(0,${y(g.name) + half})`);

    const violins = row
      .append("path")
      .attr("class", "mark violin-area")
      .attr("d", (g) => areaAt(0)(g.density))
      .attr("fill", C.blue200)
      .attr("fill-opacity", 0.55)
      .attr("stroke", C.blue400)
      .attr("stroke-width", 1)
      .call(
        addHover,
        (g) =>
          `<strong>${g.name}</strong>${g.values.length} occupations<br>Median exposure: ${pct(g.median * 100)}<br>` +
          `Middle half: ${pct(g.q1 * 100)} to ${pct(g.q3 * 100)}<br>` +
          `<span class="tooltip-note">Range: ${pct(g.values[0] * 100)} to ${pct(g.values[g.values.length - 1] * 100)}</span>`
      );

    // One dot per occupation, jittered up and down inside its row (fixed seed, so it looks the same every time)
    const jitter = d3.randomUniform.source(d3.randomLcg(0.42))(-1, 1);
    const dots = row
      .selectAll("circle")
      .data((g) => g.rows.map((d) => ({ d, g, jy: jitter() * half * 0.55 })))
      .join("circle")
      .attr("class", "mark violin-dot")
      .attr("cx", (o) => x(o.d.exposure_human))
      .attr("cy", (o) => o.jy)
      .attr("r", 0)
      .attr("fill", C.blue600)
      .attr("fill-opacity", 0.6)
      .attr("stroke", C.surface)
      .attr("stroke-width", 0.6)
      .call(
        addHover,
        (o) =>
          `<strong>${o.d.occupation}</strong>Group: ${o.g.name}<br>` +
          `Tasks exposed (human raters): ${pct(o.d.exposure_human * 100)}<br>` +
          `<span class="tooltip-note">Tasks exposed (GPT-4 raters): ${pct(o.d.exposure_gpt4 * 100)}</span>`
      );
    dots
      .on("mouseenter.grow", function () {
        d3.select(this).raise().transition("grow").duration(150).attr("r", 5.5).attr("fill-opacity", 1);
      })
      .on("mouseleave.grow", function () {
        d3.select(this).transition("grow").duration(150).attr("r", 2.6).attr("fill-opacity", 0.6);
      });

    const medians = row
      .append("line")
      .attr("class", "violin-median")
      .attr("x1", (g) => x(g.median))
      .attr("x2", (g) => x(g.median))
      .attr("y1", -half * 0.85)
      .attr("y2", half * 0.85)
      .attr("stroke", C.auto700)
      .attr("stroke-width", 3)
      .attr("stroke-linecap", "round")
      .attr("pointer-events", "none")
      .style("opacity", 0);

    const medianLabels = row
      .append("text")
      .attr("class", "violin-median-label")
      .attr("x", (g) => x(g.values[g.values.length - 1]) + 10)
      .attr("dy", "0.35em")
      .attr("font-size", 12)
      .attr("font-weight", 700)
      .attr("fill", C.auto700)
      .attr("pointer-events", "none")
      .text((g) => `${Math.round(g.median * 100)}%`)
      .style("opacity", 0);

    whenVisible("#chart-violin", () => {
      violins
        .transition()
        .delay((g, i) => dur(i * 40))
        .duration(dur(800))
        .ease(d3.easeCubicOut)
        .attr("d", (g) => areaAt(1)(g.density));
      dots
        .transition()
        .delay((o) => dur(500 + groups.indexOf(o.g) * 40 + Math.random() * 300))
        .duration(dur(400))
        .attr("r", 2.6);
      medians.transition().delay((g, i) => dur(900 + i * 40)).duration(dur(400)).style("opacity", 1);
      medianLabels.transition().delay((g, i) => dur(1000 + i * 40)).duration(dur(400)).style("opacity", 1);
    });

    // Hovering a row fades the others
    row
      .on("mouseenter.focus", (event, g) => row.transition("focus").duration(150).attr("opacity", (r) => (r === g ? 1 : 0.35)))
      .on("mouseleave.focus", () => row.transition("focus").duration(150).attr("opacity", 1));
  }

  // ---------- 4. Dumbbell plot ----------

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
        .attr("font-size", 12)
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

  function timeDumbbell(data) {
    const rows = data
      .filter((d) => d.chat_share >= 0.3)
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

  // ---------- 5. Europe map: automation share and usage per working-age person, by country ----------
  // Data: Anthropic Economic Index, June 2026 release, chat conversations, May 2026 (country level).
  // Borders: data/europe_countries.geojson (Eurostat GISCO), shared with the Adoption and Careers maps.

  const MAP_FRAME = {
    type: "MultiPoint",
    coordinates: [[-11, 35], [34, 35], [-11, 71], [34, 71], [10, 34.5], [25, 71.5]],
  };
  const MAP_NO_DATA = "#e4e2de";
  const MAP_VIEWS = [
    {
      key: "automation",
      button: "Share automated",
      title: "Share of conversations automated",
      note: "the rest are augmentation: a person works with AI",
      value: (d) => d.automation_pct,
      format: (v) => pct(v),
      bins: [45, 47, 49],
      labels: ["Under 45%", "45–47%", "47–49%", "49% and over"],
      colors: [C.auto200, C.auto300, "#c66a26", C.auto700],
      most: "Most automated",
      least: "Least automated",
    },
    {
      key: "usage",
      button: "Use per person",
      title: "AI use per working-age person",
      note: "1× = in line with the country's share of the world's working-age population",
      value: (d) => d.usage_index,
      format: (v) => `${d3.format(".1f")(v)}×`,
      bins: [1, 2, 3, 4],
      labels: ["Under 1×", "1–2×", "2–3×", "3–4×", "4× and over"],
      colors: [C.blue200, C.blue400, C.blue500, C.blue600, C.blue700],
      most: "Highest use",
      least: "Lowest use",
    },
  ];

  function usageMap(data, geo) {
    const byId = new Map(data.map((d) => [d.map_id, d]));
    const row = (feature) => byId.get(feature.properties.id);

    const width = 900;
    const height = 760;
    const projection = d3
      .geoAzimuthalEqualArea()
      .rotate([-10, -52])
      .fitExtent([[10, 10], [width - 10, height - 10]], MAP_FRAME)
      .clipExtent([[0, 0], [width, height]]);
    const path = d3.geoPath(projection);
    const svg = createSvg(
      "#chart-usage-map",
      width,
      height,
      "Map of Europe showing, for each country, the share of AI chat conversations that are automation, or AI use per working-age person"
    );

    svg.append("path").attr("class", "usage-map-sea").attr("d", path({ type: "Sphere" }));
    svg.append("path").attr("class", "usage-map-graticule").attr("d", path(d3.geoGraticule10()));

    const countries = svg
      .append("g")
      .selectAll("path")
      .data(geo.features)
      .join("path")
      .attr("d", path)
      .attr("class", (f) => (row(f) ? "usage-country has-data" : "usage-country"))
      .style("fill", MAP_NO_DATA)
      .style("opacity", REDUCED ? 1 : 0);

    const italy = geo.features.find((f) => f.properties.id === "IT");
    if (italy) svg.append("path").datum(italy).attr("class", "usage-map-italy").attr("d", path);

    const caption = d3.select("#usage-map-caption");

    countries.call(addHover, (f) => {
      const d = row(f);
      if (!d) return `<strong>${f.properties.name}</strong>No data published for this country.`;
      return (
        `<strong>${d.country}</strong>${pct(d.automation_pct)} of conversations automated, ${pct(d.augmentation_pct)} augmented<br>` +
        `${pct(d.work_pct)} of conversations are about work<br>` +
        `Uses AI ${d3.format(".1f")(d.usage_index)}× as much as its working-age population would suggest`
      );
    });

    let view = MAP_VIEWS[0];
    const binOf = (d) => d3.bisectRight(view.bins, view.value(d));
    const fillOf = (f) => (row(f) ? view.colors[binOf(row(f))] : MAP_NO_DATA);

    function show(next, animate) {
      view = next;
      buttons.classed("is-active", (v) => v === view).attr("aria-pressed", (v) => v === view);

      d3.select("#legend-usage-map").selectAll("*").remove();
      legend("#legend-usage-map", view.labels, (d, i) => `usage-${view.key}-${i}`, (d, i) => view.colors[i]);
      d3.select("#legend-usage-map")
        .append("li")
        .call((li) => li.append("span").attr("class", "swatch").style("display", "inline-block")
          .style("width", "12px").style("height", "12px").style("background", MAP_NO_DATA))
        .call((li) => li.append("span").text("no data"));
      legendHighlight("#legend-usage-map", "#chart-usage-map .usage-country.has-data", (f) => view.labels[binOf(row(f))]);

      countries.filter(".has-data").transition("fill").duration(animate ? dur(600) : 0).style("fill", fillOf);
      caption.html(`<strong>${view.title}</strong> · ${view.note}`);

      const ranked = data.slice().sort((a, b) => d3.descending(view.value(a), view.value(b)));
      const describe = (rows) => rows.map((d) => `${d.country} (${view.format(view.value(d))})`).join(", ");
      d3.select("#usage-map-extremes").html(
        `<strong>${view.most}:</strong> ${describe(ranked.slice(0, 3))}. ` +
          `<strong>${view.least}:</strong> ${describe(ranked.slice(-3).reverse())}. ` +
          `${data.length} European countries have data.`
      );
    }

    const buttons = d3
      .select("#usage-map-toggle")
      .selectAll("button")
      .data(MAP_VIEWS)
      .join("button")
      .attr("type", "button")
      .attr("class", "map-toggle-button")
      .text((v) => v.button)
      .on("click", (event, v) => {
        if (v !== view) show(v, true);
      });

    show(view, false);

    whenVisible("#chart-usage-map", () => {
      countries
        .transition()
        .delay((f) => dur(projection(d3.geoCentroid(f))?.[0] ?? 0) * 0.6)
        .duration(dur(500))
        .style("opacity", 1);
    });
  }

  // ---------- Load data ----------

  const num = (d) => {
    for (const [key, value] of Object.entries(d)) {
      if (value !== "" && !Number.isNaN(+value) && !/^\d+-\d+$/.test(value)) d[key] = +value;
    }
    return d;
  };
  // "no-cache": the browser checks with the server before reusing a stored copy, so a data file that
  // changed (for example a renamed column) is never paired with an older copy of the page's script.
  const FETCH = { cache: "no-cache" };
  const load = (file) => d3.csv(`${DATA_ROOT}/${file}`, FETCH, num);

  Promise.all([
    load("workbank_human_agency_scale.csv").then((rows) => rows.map((d) => ({ ...d, platform: d.rater, pattern: d.label }))),
    load("tasks_work_activities.csv"),
    load("tasks_by_occupation_group.csv"),
    load("occupation_gpt_exposure.csv"),
  ]).then(([patterns, activities, occupations, exposure]) => {
    if (has("#chart-pie")) pieCharts(patterns);
    if (has("#chart-pack")) circlePacking(activities);
    if (has("#chart-violin")) exposureViolin(exposure);
    if (has("#chart-dumbbell-time")) timeDumbbell(occupations);
  });

  if (has("#chart-usage-map")) {
    Promise.all([load("tasks_country_usage.csv"), d3.json(`${DATA_ROOT}/europe_countries.geojson`, FETCH)])
      .then(([countries, europe]) => usageMap(countries, europe))
      .catch((error) => {
        console.error("Could not draw the Europe map:", error);
        d3.select("#usage-map-status").text("The map could not be loaded. Please reload the page.");
      });
  }
})();
