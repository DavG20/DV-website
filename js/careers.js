// Careers page charts. Needs common.js.

const AI_POSTING_BINS = [0.5, 1, 1.5, 2, 2.5, 3]; // % of job postings -> 7 bins
const HIGHLIGHT = "Italy";

const fmtIndex = d3.format(".2f");

// ---------- Bar chart: IMF AI Preparedness Index ----------

function preparednessBarChart(data) {
  const width = 900;
  const margin = { top: 10, right: 60, bottom: 40, left: 130 };
  const height = margin.top + margin.bottom + data.length * 22;

  const kindLabels = ["Italy", "Other EU countries", "Non-EU reference"];
  legend("#legend-preparedness", kindLabels, "prep");

  const svg = createSvg("#chart-preparedness", width, height);
  svg.attr("aria-label", "Bar chart of the IMF AI Preparedness Index 2023 for EU countries and five reference economies");

  const x = d3.scaleLinear().domain([0, 0.8]).range([margin.left, width - margin.right]);
  const y = d3
    .scaleBand()
    .domain(data.map((d) => d.country))
    .range([margin.top, height - margin.bottom])
    .padding(0.2);

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(8).tickSize(-(height - margin.top - margin.bottom)).tickFormat(""));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(8));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).tickSize(0).tickPadding(8))
    .call((g) => g.selectAll(".tick").classed("tick-strong", (c) => c === HIGHLIGHT));

  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", width - margin.right)
    .attr("y", height - 6)
    .attr("text-anchor", "end")
    .text("AI Preparedness Index (0 to 1, higher is better prepared)");

  const kind = (d) => (d.country === HIGHLIGHT ? 0 : d.reference ? 2 : 1);

  const bars = svg
    .append("g")
    .selectAll("rect")
    .data(data)
    .join("rect")
    .attr("class", (d) => `mark prep-${kind(d)}`)
    .attr("x", x(0))
    .attr("y", (d) => y(d.country))
    .attr("width", 0)
    .attr("height", y.bandwidth())
    .attr("rx", 2)
    .call(
      addHover,
      (d) =>
        `<strong>${d.country}</strong>AI Preparedness Index: ${fmtIndex(d.index)}` +
        `<br>Digital infrastructure: ${fmtIndex(d["Digital infrastructure"])}` +
        `<br>Human capital and labor policies: ${fmtIndex(d["Human capital and labor policies"])}` +
        `<br>Innovation and economic integration: ${fmtIndex(d["Innovation and economic integration"])}` +
        `<br>Regulation and ethics: ${fmtIndex(d["Regulation and ethics"])}`,
    );

  const labels = svg
    .append("g")
    .selectAll("text")
    .data(data)
    .join("text")
    .attr("class", "bar-label")
    .attr("x", (d) => x(d.index) + 6)
    .attr("y", (d) => y(d.country) + y.bandwidth() / 2)
    .attr("dy", "0.35em")
    .style("opacity", 0)
    .text((d) => fmtIndex(d.index));

  legendHighlight("#legend-preparedness", "#chart-preparedness .mark", (d) => kindLabels[kind(d)]);

  // Grow the bars, then show the values.
  whenVisible("#chart-preparedness", () => {
    bars
      .transition()
      .delay((d, i) => dur(i * 30))
      .duration(dur(800))
      .ease(d3.easeCubicOut)
      .attr("width", (d) => x(d.index) - x(0));
    labels
      .transition()
      .delay((d, i) => dur(500 + i * 30))
      .duration(dur(400))
      .style("opacity", 1);
  });
}

// ---------- Heatmap: AI job postings ----------

function aiPostingsHeatmap(data) {
  const years = d3.range(d3.min(data, (d) => d.year), d3.max(data, (d) => d.year) + 1);
  const latest = d3.max(years);
  const countries = d3
    .groups(data, (d) => d.country)
    .sort((a, b) => d3.descending(
      a[1].find((d) => d.year === latest)?.share ?? -1,
      b[1].find((d) => d.year === latest)?.share ?? -1,
    ))
    .map(([country]) => country);

  // Add empty cells for missing years.
  const cells = countries.flatMap((country) =>
    years.map((year) => data.find((d) => d.country === country && d.year === year) ?? { country, year, share: null }),
  );

  const bin = d3.scaleThreshold().domain(AI_POSTING_BINS).range(d3.range(AI_POSTING_BINS.length + 1));
  const binLabels = [`under ${AI_POSTING_BINS[0]}%`]
    .concat(AI_POSTING_BINS.slice(0, -1).map((t, i) => `${t}–${AI_POSTING_BINS[i + 1]}%`))
    .concat([`${AI_POSTING_BINS[AI_POSTING_BINS.length - 1]}% or more`]);
  legend("#legend-ai-postings", binLabels, "heat");
  d3.select("#legend-ai-postings")
    .append("li")
    .call((li) => li.append("span").attr("class", "swatch heat-missing"))
    .call((li) => li.append("span").text("no data"));

  const cellH = 22;
  const margin = { top: 30, right: 10, bottom: 10, left: 150 };
  const width = 700;
  const height = margin.top + margin.bottom + countries.length * cellH;

  const svg = createSvg("#chart-ai-postings", width, height);
  svg.attr("aria-label", "Heatmap of the share of job postings that require AI skills, by country and year");

  const x = d3.scaleBand().domain(years).range([margin.left, width - margin.right]).padding(0.06);
  const y = d3.scaleBand().domain(countries).range([margin.top, height - margin.bottom]).padding(0.08);

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${margin.top})`)
    .call(d3.axisTop(x).tickSize(0).tickPadding(6))
    .call((g) => g.select(".domain").remove());

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).tickSize(0).tickPadding(6))
    .call((g) => g.select(".domain").remove())
    .call((g) => g.selectAll(".tick").classed("tick-strong", (c) => c === HIGHLIGHT));

  const cellMarks = svg
    .append("g")
    .selectAll("rect")
    .data(cells)
    .join("rect")
    .attr("class", (d) => `mark ${d.share == null ? "heat-missing" : `heat-${bin(d.share)}`}`)
    .attr("x", (d) => x(d.year))
    .attr("y", (d) => y(d.country))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("rx", 2)
    .call(lockMarks)
    .call(
      addHover,
      (d) => `<strong>${d.country}, ${d.year}</strong>${d.share == null ? "No data" : `${d3.format(".2f")(d.share)}% of job postings require AI skills`}`,
    );

  // "no data" has no datum, so hovering it picks out the empty cells.
  legendHighlight("#legend-ai-postings", "#chart-ai-postings .mark", (d) => (d.share == null ? undefined : binLabels[bin(d.share)]));

  // Fade in one year at a time.
  whenVisible("#chart-ai-postings", () => {
    const total = years.length * 160 + countries.length * 10 + 400;
    const legendEl = d3.select("#legend-ai-postings").classed("is-animating", true);
    setTimeout(() => legendEl.classed("is-animating", false), dur(total));
    cellMarks
      .transition()
      .delay((d) => dur(years.indexOf(d.year) * 160 + countries.indexOf(d.country) * 10))
      .duration(dur(400))
      .style("opacity", 1)
      .call(unlockOnEnd);
  });
}



// ---------- 3. Dumbbell plot: change in AI-skill job-posting share ----------

function aiPostingsDumbbell(data) {
  const controls = {
    start: d3.select("#dumbbell-start-year"),
    end: d3.select("#dumbbell-end-year"),
    sort: d3.select("#dumbbell-sort"),
    limit: d3.select("#dumbbell-limit"),
    search: d3.select("#dumbbell-search"),
    italy: d3.select("#dumbbell-highlight-italy"),
  };
  const years = Array.from(new Set(data.map((d) => +d.year))).sort(d3.ascending);
  if (years.length < 2) return;

  const formatShare = (v) => `${d3.format(".2f")(v)}%`;
  const formatPP = (v) => `${v > 0 ? "+" : ""}${d3.format(".2f")(v)} pp`;
  const byCountry = d3.group(data, (d) => d.country);

  // Populate year controls from the years actually present in the CSV.
  controls.start.selectAll("option").data(years).join("option").attr("value", (d) => d).text((d) => d);
  controls.end.selectAll("option").data(years).join("option").attr("value", (d) => d).text((d) => d);
  controls.start.property("value", years[0]);
  controls.end.property("value", years[years.length - 1]);

  const reveal = revealOnView("#chart-dumbbell");

  function render() {
    const startYear = +controls.start.property("value");
    const endYear = +controls.end.property("value");
    const sortMode = controls.sort.property("value");
    const query = controls.search.property("value").trim().toLowerCase();
    const highlightItaly = controls.italy.property("checked");

    const complete = Array.from(byCountry, ([country, rows]) => {
      const start = rows.find((d) => +d.year === startYear);
      const end = rows.find((d) => +d.year === endYear);
      if (!start || !end) return null;
      return {
        country,
        start: +start.share,
        end: +end.share,
        change: +end.share - +start.share,
        relative: +start.share === 0 ? null : ((+end.share - +start.share) / +start.share) * 100,
      };
    }).filter((d) => d && d.country.toLowerCase().includes(query));

    const sorters = {
      "change-desc": (a, b) => d3.descending(a.change, b.change),
      "change-asc": (a, b) => d3.ascending(a.change, b.change),
      "end-desc": (a, b) => d3.descending(a.end, b.end),
      "start-desc": (a, b) => d3.descending(a.start, b.start),
      alpha: (a, b) => d3.ascending(a.country, b.country),
    };
    complete.sort(sorters[sortMode] || sorters["change-desc"]);

    const limitValue = controls.limit.property("value");
    const visible = limitValue === "all" ? complete : complete.slice(0, +limitValue);
    const missingCount = byCountry.size - Array.from(byCountry.values()).filter((rows) =>
      rows.some((d) => +d.year === startYear) && rows.some((d) => +d.year === endYear),
    ).length;

    // Insight summaries use every country matching the search, not just the visible top-N rows.
    const increasing = complete.filter((d) => d.change > 0).length;
    const strongest = complete.reduce((best, d) => (!best || d.change > best.change ? d : best), null);
    const highestEnd = complete.reduce((best, d) => (!best || d.end > best.end ? d : best), null);
    const italy = complete.find((d) => d.country === HIGHLIGHT);
    const insightItems = [
      { label: "Countries with an increase", value: `${increasing} / ${complete.length}` },
      { label: "Largest increase", value: strongest ? `${strongest.country} · ${formatPP(strongest.change)}` : "—" },
      { label: `Highest share in ${endYear}`, value: highestEnd ? `${highestEnd.country} · ${formatShare(highestEnd.end)}` : "—" },
      { label: "Italy's change", value: italy ? formatPP(italy.change) : "No data for this period" },
    ];
    const insight = d3.select("#dumbbell-insights");
    insight.selectAll("li").data(insightItems).join("li")
      .text((d) => `${d.label}: ${d.value}`);

    d3.select("#dumbbell-status").text(
      `Showing ${visible.length} of ${complete.length} matching countries with data in both selected years. ` +
      (missingCount ? `${missingCount} countries are excluded because one or both years are missing.` : "All countries have data for both years."),
    );

    const container = d3.select("#chart-dumbbell");
    container.selectAll("svg").remove();
    if (!visible.length) {
      container.append("p").attr("class", "answer").text("No countries match these filters or have data for both selected years.");
      return;
    }
    container.selectAll(".answer").remove();

    const width = 900;
    const margin = { top: 24, right: 34, bottom: 58, left: 150 };
    const rowHeight = 34;
    const height = margin.top + margin.bottom + visible.length * rowHeight;
    const maxValue = d3.max(visible, (d) => Math.max(d.start, d.end)) || 1;
    const x = d3.scaleLinear().domain([0, maxValue * 1.08]).nice().range([margin.left, width - margin.right]);
    const y = d3.scaleBand().domain(visible.map((d) => d.country)).range([margin.top, height - margin.bottom]).padding(0.35);

    const svg = createSvg("#chart-dumbbell", width, height)
      .attr("aria-label", `Dumbbell plot comparing AI-related job posting shares in ${startYear} and ${endYear}`);

    svg.append("g").attr("class", "grid")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(8).tickSize(-(height - margin.top - margin.bottom)).tickFormat(""));

    svg.append("g").attr("class", "axis")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).ticks(8).tickFormat((d) => `${d}%`));

    svg.append("text").attr("class", "axis-label")
      .attr("x", (margin.left + width - margin.right) / 2).attr("y", height - 12)
      .attr("text-anchor", "middle")
      .text("Share of all online job postings requiring AI skills (%)");

    svg.append("g").attr("class", "axis")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).tickSize(0).tickPadding(9))
      .call((g) => g.select(".domain").remove())
      .call((g) => g.selectAll(".tick").classed("tick-strong", (country) => highlightItaly && country === HIGHLIGHT));

    const rows = svg.append("g").selectAll("g.dumbbell-row").data(visible, (d) => d.country).join("g")
      .attr("class", (d) => `dumbbell-row${highlightItaly && d.country === HIGHLIGHT ? " is-italy" : ""}`)
      .attr("transform", (d) => `translate(0,${y(d.country) + y.bandwidth() / 2})`);

    const stems = rows.append("line")
      .attr("x1", (d) => x(d.start)).attr("x2", (d) => x(d.start)).attr("y1", 0).attr("y2", 0)
      .attr("stroke", "var(--axis)").attr("stroke-width", 2.5).attr("stroke-linecap", "round");

    rows.append("circle").attr("class", "mark heat-4")
      .attr("cx", (d) => x(d.start)).attr("cy", 0).attr("r", 6)
      .call(addHover, (d) => `<strong>${d.country}</strong>${startYear}: ${formatShare(d.start)}<br>${endYear}: ${formatShare(d.end)}<br>Change: ${formatPP(d.change)}${d.relative == null ? "" : `<br>Relative change: ${d3.format("+.1f")(d.relative)}%`}`);

    const endDots = rows.append("circle").attr("class", (d) => `mark ${highlightItaly && d.country === HIGHLIGHT ? "prep-1" : "prep-0"}`)
      .attr("cx", (d) => x(d.start)).attr("cy", 0).attr("r", (d) => highlightItaly && d.country === HIGHLIGHT ? 7 : 6)
      .call(addHover, (d) => `<strong>${d.country}</strong>${startYear}: ${formatShare(d.start)}<br>${endYear}: ${formatShare(d.end)}<br>Change: ${formatPP(d.change)}${d.relative == null ? "" : `<br>Relative change: ${d3.format("+.1f")(d.relative)}%`}`);

    reveal(() => {
      const delay = (d, i) => dur(Math.min(i, 20) * 25);
      stems.transition().delay(delay).duration(dur(700)).ease(d3.easeCubicOut).attr("x2", (d) => x(d.end));
      endDots.transition().delay(delay).duration(dur(700)).ease(d3.easeCubicOut).attr("cx", (d) => x(d.end));
    });
  }

  controls.start.on("change", () => {
    if (+controls.start.property("value") >= +controls.end.property("value")) {
      const next = years.find((year) => year > +controls.start.property("value"));
      if (next != null) controls.end.property("value", next);
      else controls.start.property("value", years[years.length - 2]);
    }
    render();
  });
  controls.end.on("change", () => {
    if (+controls.end.property("value") <= +controls.start.property("value")) {
      const previous = years.filter((year) => year < +controls.end.property("value")).pop();
      if (previous != null) controls.start.property("value", previous);
      else controls.end.property("value", years[1]);
    }
    render();
  });
  controls.sort.on("change", render);
  controls.limit.on("change", render);
  controls.search.on("input", render);
  controls.italy.on("change", render);
  render();
}


// ---------- Assignment 2: time + distributions ----------

const AI_TREND_GROUPS = {
  europe: {
    countries: ["Italy", "France", "Germany", "Spain", "Netherlands", "Sweden", "Poland"],
  },
  leaders: {
    countries: ["Singapore", "Hong Kong", "Luxembourg", "Spain", "Canada", "Poland", "Italy"],
  },
  all: { countries: null },
};

const AI_TREND_COLORS = [
  "var(--accent)",
  "var(--blue-500)",
  "var(--blue-700)",
  "var(--accent-warm)",
  "var(--blue-400)",
  "var(--steel)",
  "var(--seafoam)",
];

const formatAIShare = (value) => `${d3.format(".2f")(value)}%`;

// 4. Line chart: yearly trend in the share of AI-skill job postings.
function aiPostingsTrend(data) {
  const control = d3.select("#ai-trend-country-group");
  const years = Array.from(new Set(data.map((d) => +d.year))).sort(d3.ascending);
  const latestYear = d3.max(years);
  const byCountry = d3.group(data, (d) => d.country);

  const reveal = revealOnView("#chart-ai-trend");

  function render() {
    const group = AI_TREND_GROUPS[control.property("value")] || AI_TREND_GROUPS.europe;
    const wanted = group.countries ? new Set(group.countries) : null;
    const series = Array.from(byCountry, ([country, rows]) => ({
      country,
      values: rows.slice().sort((a, b) => d3.ascending(+a.year, +b.year)),
    }))
      .filter((item) => !wanted || wanted.has(item.country))
      .sort((a, b) => d3.ascending(a.country, b.country));

    const colorByCountry = new Map(series.map((item, index) => [
      item.country,
      item.country === HIGHLIGHT ? "var(--accent)" : AI_TREND_COLORS[index % AI_TREND_COLORS.length],
    ]));
    const width = 900;
    const height = 390;
    const margin = { top: 24, right: 28, bottom: 58, left: 76 };
    const maxShare = d3.max(data, (d) => +d.share) || 1;
    const x = d3.scaleLinear().domain(d3.extent(years)).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain([0, maxShare * 1.08]).nice().range([height - margin.bottom, margin.top]);
    const container = d3.select("#chart-ai-trend");
    container.selectAll("svg").remove();
    const svg = createSvg("#chart-ai-trend", width, height)
      .attr("aria-label", "Line chart showing the share of online job postings requiring AI skills over time");

    svg.append("g")
      .attr("class", "grid")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(6).tickSize(-(width - margin.left - margin.right)).tickFormat(""))
      .call((g) => g.select(".domain").remove());

    svg.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).tickValues(years).tickFormat(d3.format("d")));
    svg.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(6).tickFormat((value) => `${d3.format(".1f")(value)}%`));

    svg.append("text")
      .attr("class", "axis-label")
      .attr("x", (margin.left + width - margin.right) / 2)
      .attr("y", height - 12)
      .attr("text-anchor", "middle")
      .text("Year");

    const line = d3.line()
      .defined((d) => Number.isFinite(+d.share))
      .x((d) => x(+d.year))
      .y((d) => y(+d.share))
      .curve(d3.curveMonotoneX);

    const lines = svg.append("g")
      .selectAll("path")
      .data(series)
      .join("path")
      .attr("fill", "none")
      .attr("stroke", (d) => colorByCountry.get(d.country))
      .attr("stroke-width", (d) => d.country === HIGHLIGHT ? 3.5 : 2)
      .attr("stroke-linejoin", "round")
      .attr("stroke-linecap", "round")
      .attr("opacity", (d) => (d.country === HIGHLIGHT ? 1 : 0.82))
      .attr("d", (d) => line(d.values))
      .each(function () {
        const length = this.getTotalLength();
        d3.select(this).attr("stroke-dasharray", `${length} ${length}`).attr("stroke-dashoffset", length);
      });

    const points = series.flatMap((item) => item.values.map((row) => ({
      ...row,
      country: item.country,
    })));
    const dots = svg.append("g")
      .selectAll("circle")
      .data(points)
      .join("circle")
      .attr("class", "mark")
      .attr("cx", (d) => x(+d.year))
      .attr("cy", (d) => y(+d.share))
      .attr("r", (d) => d.country === HIGHLIGHT ? 4.8 : 3.2)
      .attr("fill", (d) => colorByCountry.get(d.country))
      .call(lockMarks)
      .call(addHover, (d) => `<strong>${d.country}</strong>${d.year}: ${formatAIShare(+d.share)} of job postings`);

    reveal(() => {
      const drawMs = 1200;
      lines.transition()
        .delay((d, i) => dur(Math.min(i, 10) * 60))
        .duration(dur(drawMs))
        .ease(d3.easeLinear)
        .attr("stroke-dashoffset", 0)
        .on("end", function () {
          d3.select(this).attr("stroke-dasharray", null).attr("stroke-dashoffset", null);
        });
      const [firstYear, lastYear] = d3.extent(years);
      const seriesIndex = new Map(series.map((item, i) => [item.country, i]));
      dots.transition()
        .delay((d) => dur(Math.min(seriesIndex.get(d.country), 10) * 60 + ((+d.year - firstYear) / (lastYear - firstYear || 1)) * drawMs))
        .duration(dur(300))
        .style("opacity", 1)
        .call(unlockOnEnd);
    });

    const legend = d3.select("#legend-ai-trend");
    const items = legend.selectAll("li").data(series, (d) => d.country).join((enter) => {
      const li = enter.append("li");
      li.append("span").attr("class", "swatch");
      li.append("span").attr("class", "legend-label");
      return li;
    });
    items.select(".swatch").style("background-color", (d) => colorByCountry.get(d.country));
    items.select(".legend-label").text((d) => d.country);

    const latestRows = points.filter((d) => +d.year === latestYear).sort((a, b) => d3.descending(+a.share, +b.share));
    const leader = latestRows[0];
    const italyRows = (byCountry.get(HIGHLIGHT) || []).slice().sort((a, b) => d3.ascending(+a.year, +b.year));
    const italyFirst = italyRows[0];
    const italyLast = italyRows[italyRows.length - 1];
    const italySentence = italyFirst && italyLast && wanted && wanted.has(HIGHLIGHT)
      ? ` Italy rose from ${formatAIShare(+italyFirst.share)} in ${italyFirst.year} to ${formatAIShare(+italyLast.share)} in ${italyLast.year} (${d3.format("+.2f")(+italyLast.share - +italyFirst.share)} percentage points).`
      : "";
    d3.select("#ai-trend-insight").text(
      leader
        ? `In ${latestYear}, ${leader.country} had the highest share in this comparison (${formatAIShare(+leader.share)}).${italySentence}`
        : "No country observations are available for this selection.",
    );
  }

  control.on("change", render);
  render();
}

// 5. Boxplot: the distribution of country-level shares in each year.
function aiPostingsBoxplot(data) {
  const yearGroups = d3.groups(data, (d) => +d.year)
    .sort((a, b) => d3.ascending(a[0], b[0]))
    .map(([year, rows]) => {
      const sorted = rows.map((d) => +d.share).filter(Number.isFinite).sort(d3.ascending);
      const q1 = d3.quantileSorted(sorted, 0.25);
      const median = d3.quantileSorted(sorted, 0.5);
      const q3 = d3.quantileSorted(sorted, 0.75);
      const iqr = q3 - q1;
      const lowerFence = q1 - 1.5 * iqr;
      const upperFence = q3 + 1.5 * iqr;
      const inside = rows.filter((d) => +d.share >= lowerFence && +d.share <= upperFence);
      const outliers = rows.filter((d) => +d.share < lowerFence || +d.share > upperFence);
      return {
        year,
        n: sorted.length,
        q1,
        median,
        q3,
        low: d3.min(inside, (d) => +d.share),
        high: d3.max(inside, (d) => +d.share),
        outliers,
      };
    });

  const width = 900;
  const height = 390;
  const margin = { top: 24, right: 28, bottom: 54, left: 76 };
  const maxShare = d3.max(data, (d) => +d.share) || 1;
  const x = d3.scaleBand().domain(yearGroups.map((d) => d.year)).range([margin.left, width - margin.right]).padding(0.3);
  const y = d3.scaleLinear().domain([0, maxShare * 1.08]).nice().range([height - margin.bottom, margin.top]);
  const svg = createSvg("#chart-ai-boxplot", width, height)
    .attr("aria-label", "Boxplots showing the distribution of AI-related job posting shares across countries by year");

  svg.append("g")
    .attr("class", "grid")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(6).tickSize(-(width - margin.left - margin.right)).tickFormat(""))
    .call((g) => g.select(".domain").remove());
  svg.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(6).tickFormat((value) => `${d3.format(".1f")(value)}%`));
  svg.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickFormat(d3.format("d")));

  const boxWidth = Math.min(42, x.bandwidth() * 0.58);
  const boxTransform = (d, scale) =>
    `translate(${x(d.year) + x.bandwidth() / 2},${y(d.median)}) scale(1,${scale}) translate(0,${-y(d.median)})`;
  const boxes = svg.append("g").selectAll("g.box")
    .data(yearGroups)
    .join("g")
    .attr("class", "box")
    .style("pointer-events", "none")
    .attr("transform", (d) => boxTransform(d, 0.001));

  boxes.append("line")
    .attr("x1", 0).attr("x2", 0)
    .attr("y1", (d) => y(d.high)).attr("y2", (d) => y(d.low))
    .attr("stroke", "var(--text-secondary)").attr("stroke-width", 1.5);
  boxes.append("line")
    .attr("x1", -boxWidth * 0.32).attr("x2", boxWidth * 0.32)
    .attr("y1", (d) => y(d.high)).attr("y2", (d) => y(d.high))
    .attr("stroke", "var(--text-secondary)").attr("stroke-width", 1.5);
  boxes.append("line")
    .attr("x1", -boxWidth * 0.32).attr("x2", boxWidth * 0.32)
    .attr("y1", (d) => y(d.low)).attr("y2", (d) => y(d.low))
    .attr("stroke", "var(--text-secondary)").attr("stroke-width", 1.5);
  boxes.append("rect")
    .attr("class", "mark heat-3")
    .attr("x", -boxWidth / 2)
    .attr("y", (d) => y(d.q3))
    .attr("width", boxWidth)
    .attr("height", (d) => Math.max(1, y(d.q1) - y(d.q3)))
    .attr("rx", 2)
    .attr("opacity", 0.82)
    .call(addHover, (d) => `<strong>${d.year} · ${d.n} countries</strong>Median: ${formatAIShare(d.median)}<br>Q1: ${formatAIShare(d.q1)}<br>Q3: ${formatAIShare(d.q3)}<br>Whiskers: ${formatAIShare(d.low)}–${formatAIShare(d.high)}<br>Outliers: ${d.outliers.length}`);
  boxes.append("line")
    .attr("x1", -boxWidth / 2).attr("x2", boxWidth / 2)
    .attr("y1", (d) => y(d.median)).attr("y2", (d) => y(d.median))
    .attr("stroke", "var(--unige-blue)").attr("stroke-width", 2.5);

  const outliers = yearGroups.flatMap((group) => group.outliers.map((row) => ({
    ...row,
    year: group.year,
  })));
  const outlierDots = svg.append("g")
    .selectAll("circle")
    .data(outliers)
    .join("circle")
    .attr("class", "mark prep-1")
    .attr("cx", (d) => x(+d.year) + x.bandwidth() / 2)
    .attr("cy", (d) => y(+d.share))
    .attr("r", 4.5)
    .call(lockMarks)
    .call(addHover, (d) => `<strong>${d.country}, ${d.year}</strong>${formatAIShare(+d.share)} of job postings`);

  whenVisible("#chart-ai-boxplot", () => {
    boxes.transition()
      .delay((d, i) => dur(i * 120))
      .duration(dur(700))
      .ease(d3.easeCubicOut)
      .attr("transform", (d) => boxTransform(d, 1))
      .call(unlockOnEnd);
    outlierDots.transition()
      .delay((d) => dur(yearGroups.findIndex((g) => g.year === +d.year) * 120 + 600))
      .duration(dur(400))
      .style("opacity", 1)
      .call(unlockOnEnd);
  });

  const latest = yearGroups[yearGroups.length - 1];
  d3.select("#ai-boxplot-insight").text(
    latest
      ? `In ${latest.year}, the median across ${latest.n} countries was ${formatAIShare(latest.median)}. The middle half of countries ranged from ${formatAIShare(latest.q1)} to ${formatAIShare(latest.q3)}.`
      : "No yearly observations are available.",
  );
}

// 6. Jitter plot: individual country-year observations, with deterministic horizontal jitter.
function aiPostingsJitter(data) {
  const control = d3.select("#ai-jitter-year");
  const years = Array.from(new Set(data.map((d) => +d.year))).sort(d3.ascending);
  control.selectAll("option.year-option")
    .data(years)
    .join("option")
    .attr("class", "year-option")
    .attr("value", (d) => d)
    .text((d) => d);

  const jitterForCountry = (country) => {
    let hash = 0;
    for (const character of country) hash = ((hash * 31) + character.charCodeAt(0)) >>> 0;
    return ((hash % 1000) / 1000 - 0.5) * 0.38;
  };

  const reveal = revealOnView("#chart-ai-jitter");

  function render() {
    const selectedYear = control.property("value");
    const points = selectedYear === "all" ? data : data.filter((d) => +d.year === +selectedYear);
    const visibleYears = selectedYear === "all" ? years : [+selectedYear];
    const width = 900;
    const height = 390;
    const margin = { top: 24, right: 28, bottom: 54, left: 76 };
    const maxShare = d3.max(data, (d) => +d.share) || 1;
    const xDomain = selectedYear === "all"
      ? [d3.min(years) - 0.5, d3.max(years) + 0.5]
      : [+selectedYear - 0.5, +selectedYear + 0.5];
    const x = d3.scaleLinear().domain(xDomain).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain([0, maxShare * 1.08]).nice().range([height - margin.bottom, margin.top]);
    const container = d3.select("#chart-ai-jitter");
    container.selectAll("svg").remove();
    const svg = createSvg("#chart-ai-jitter", width, height)
      .attr("aria-label", "Jitter plot of individual country-level shares of AI-related job postings by year");

    svg.append("g")
      .attr("class", "grid")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(6).tickSize(-(width - margin.left - margin.right)).tickFormat(""))
      .call((g) => g.select(".domain").remove());
    svg.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(6).tickFormat((value) => `${d3.format(".1f")(value)}%`));
    svg.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).tickValues(visibleYears).tickFormat(d3.format("d")));

    svg.append("text")
      .attr("class", "axis-label")
      .attr("x", (margin.left + width - margin.right) / 2)
      .attr("y", height - 12)
      .attr("text-anchor", "middle")
      .text("Year");

    const radius = (d) => (d.country === HIGHLIGHT ? 6.2 : 4.2);
    const dots = svg.append("g")
      .selectAll("circle")
      .data(points)
      .join("circle")
      .attr("class", "mark")
      .attr("cx", (d) => x(+d.year + jitterForCountry(d.country)))
      .attr("cy", (d) => y(+d.share))
      .attr("r", 0)
      .attr("fill", (d) => d.country === HIGHLIGHT ? "var(--accent)" : "var(--blue-500)")
      .attr("stroke", (d) => d.country === HIGHLIGHT ? "var(--text)" : "none")
      .call(lockMarks)
      .call(addHover, (d) => `<strong>${d.country}, ${d.year}</strong>${formatAIShare(+d.share)} of job postings`);

    reveal(() => {
      dots.transition()
        .delay((d) => dur(((x(+d.year + jitterForCountry(d.country)) - margin.left) / (width - margin.left - margin.right)) * 500))
        .duration(dur(450))
        .ease(d3.easeBackOut.overshoot(2))
        .attr("r", radius)
        .style("opacity", 1)
        .call(unlockOnEnd);
    });

    const yearForInsight = selectedYear === "all" ? d3.max(years) : +selectedYear;
    const yearRows = data.filter((d) => +d.year === yearForInsight).slice().sort((a, b) => d3.ascending(+a.share, +b.share));
    const lowest = yearRows[0];
    const highest = yearRows[yearRows.length - 1];
    d3.select("#ai-jitter-insight").text(
      lowest && highest
        ? `In ${yearForInsight}, ${highest.country} had the highest share (${formatAIShare(+highest.share)}), while ${lowest.country} had the lowest (${formatAIShare(+lowest.share)}), among ${yearRows.length} countries with data.`
        : "No observations are available for this year.",
    );
  }

  control.on("change", render);
  render();
}

// ---------- Map: European demand for AI skills ----------

const CAREER_MAP_FRAME = {
  type: "MultiPoint",
  coordinates: [[-11, 35], [34, 35], [-11, 71], [34, 71], [10, 34.5], [25, 71.5]],
};

function aiJobDemandMap(data, geo) {
  if (!has("#chart-career-map") || !geo?.features?.length) return;

  const years = Array.from(new Set(data.map((d) => +d.year))).sort(d3.ascending);
  const geoNames = new Set(geo.features.map((feature) => feature.properties.name));
  const countriesWithData = new Set(data.map((d) => d.country).filter((country) => geoNames.has(country)));
  const valueByKey = new Map(data.map((d) => [`${d.country}|${+d.year}`, +d.share]));
  const value = (country, year) => valueByKey.get(`${country}|${year}`);
  const bin = d3.scaleThreshold().domain(AI_POSTING_BINS).range(d3.range(AI_POSTING_BINS.length + 1));
  const binLabels = [`under ${AI_POSTING_BINS[0]}%`]
    .concat(AI_POSTING_BINS.slice(0, -1).map((threshold, i) => `${threshold}–${AI_POSTING_BINS[i + 1]}%`))
    .concat([`${AI_POSTING_BINS[AI_POSTING_BINS.length - 1]}% or more`]);

  legend("#legend-career-map", binLabels, "heat");
  d3.select("#legend-career-map")
    .append("li")
    .call((item) => item.append("span").attr("class", "swatch heat-missing"))
    .call((item) => item.append("span").text("no data for this year"));
  d3.select("#legend-career-map")
    .append("li")
    .call((item) => item.append("span").attr("class", "swatch career-map-no-data-swatch"))
    .call((item) => item.append("span").text("not covered by dataset"));

  const width = 900;
  const height = 760;
  const projection = d3
    .geoAzimuthalEqualArea()
    .rotate([-10, -52])
    .fitExtent([[10, 10], [width - 10, height - 10]], CAREER_MAP_FRAME)
    .clipExtent([[0, 0], [width, height]]);
  const path = d3.geoPath(projection);
  const svg = createSvg("#chart-career-map", width, height);
  svg.attr("aria-label", "Map of Europe showing the share of online job postings requiring AI skills by country and year");

  svg.append("path").attr("class", "career-map-sea").attr("d", path({ type: "Sphere" }));
  svg.append("path").attr("class", "career-map-graticule").attr("d", path(d3.geoGraticule10()));

  let year = d3.max(years);
  const countryClass = (feature) => {
    const country = feature.properties.name;
    if (!countriesWithData.has(country)) return "career-map-country career-map-no-data";
    const currentValue = value(country, year);
    const fill = Number.isFinite(currentValue) ? `heat-${bin(currentValue)}` : "heat-missing";
    return `career-map-country is-surveyed ${fill}`;
  };

  const countries = svg
    .append("g")
    .selectAll("path")
    .data(geo.features)
    .join("path")
    .attr("d", path)
    .attr("class", countryClass)
    .call(lockMarks);

  const tooltipText = (feature) => {
    const country = feature.properties.name;
    if (!countriesWithData.has(country)) {
      return `<strong>${country}</strong>No AI job-posting observations for this country in the selected dataset.`;
    }
    const currentValue = value(country, year);
    return Number.isFinite(currentValue)
      ? `<strong>${country}</strong>${year}: ${formatAIShare(currentValue)} of online job postings require at least one AI skill`
      : `<strong>${country}</strong>No data for ${year}.`;
  };
  countries.call(addHover, tooltipText);

  const italy = geo.features.find((feature) => feature.properties.name === HIGHLIGHT);
  let italyOutline = null;
  if (italy) {
    italyOutline = svg.append("path").datum(italy).attr("class", "career-map-italy").attr("d", path).style("opacity", 0);
  }

  const caption = svg.append("g").attr("class", "career-map-caption").attr("transform", "translate(28,60)");
  const yearText = caption.append("text").attr("class", "career-map-year");
  const coverageText = caption.append("text").attr("class", "career-map-coverage").attr("y", 30);

  const picker = d3.select("#career-map-years");
  const buttons = picker
    .selectAll("button.year-button")
    .data(years)
    .join("button")
    .attr("type", "button")
    .attr("class", "year-button")
    .text((selectedYear) => selectedYear)
    .on("click", (event, selectedYear) => {
      stop();
      show(selectedYear);
    });
  const playButton = picker
    .append("button")
    .attr("type", "button")
    .attr("class", "year-button play-button")
    .text("▶ Play")
    .attr("aria-label", "Play the map through the available years")
    .on("click", play);

  function updateExtremes(selectedYear) {
    const ranked = Array.from(countriesWithData)
      .map((country) => ({ country, share: value(country, selectedYear) }))
      .filter((row) => Number.isFinite(row.share))
      .sort((a, b) => d3.descending(a.share, b.share));
    const describe = (rows) => rows.map((row) => `${row.country} (${formatAIShare(row.share)})`).join(", ");
    const highest = describe(ranked.slice(0, 3));
    const lowest = describe(ranked.slice(-3).reverse());
    d3.select("#career-map-extremes").html(
      `<strong>Highest in ${selectedYear}:</strong> ${highest}. <strong>Lowest:</strong> ${lowest}. ` +
      `${ranked.length} European countries have observations.`,
    );
  }

  function show(selectedYear) {
    year = selectedYear;
    // Keep the hover marker and tooltip across the class reset.
    const hovered = new Set(countries.filter(".active").nodes());
    countries.attr("class", countryClass).classed("active", function () { return hovered.has(this); });
    countries.filter(".active").each((d) => tooltip.html(tooltipText(d)));
    buttons.classed("is-active", (buttonYear) => buttonYear === selectedYear)
      .attr("aria-pressed", (buttonYear) => buttonYear === selectedYear);
    yearText.text(selectedYear);
    coverageText.text(`${countriesWithData.size} European countries with data`);
    updateExtremes(selectedYear);
  }

  let timer = null;
  function stop() {
    if (timer) timer.stop();
    timer = null;
    playButton.classed("is-playing", false).text("▶ Play");
  }

  function play() {
    stop();
    let index = years.indexOf(year);
    playButton.classed("is-playing", true).text("Playing…");
    // On the last year, restart from the first right away.
    if (index === years.length - 1) {
      index = 0;
      show(years[index]);
    }
    timer = d3.interval(() => {
      index += 1;
      show(years[index]);
      if (index === years.length - 1) stop();
    }, 1100);
  }

  legendHighlight("#legend-career-map", "#chart-career-map .career-map-country.is-surveyed", (feature) => {
    const currentValue = value(feature.properties.name, year);
    return Number.isFinite(currentValue) ? binLabels[bin(currentValue)] : undefined;
  });

  show(year);

  whenVisible("#chart-career-map", () => {
    const legendEl = d3.select("#legend-career-map").classed("is-animating", true);
    const total = countries.size() * 14 + 500 + 400;
    setTimeout(() => legendEl.classed("is-animating", false), dur(total));
    countries.transition()
      .delay((d, i) => dur(i * 14))
      .duration(dur(500))
      .style("opacity", 1)
      .call(unlockOnEnd);
    if (italyOutline) italyOutline.transition().delay(dur(countries.size() * 14 + 200)).duration(dur(400)).style("opacity", 1);
  });
}

// ---------- Load data ----------

const imfRow = (d) => {
  const row = { ...d, reference: d.reference === "True" };
  for (const key of Object.keys(d)) {
    if (!["country", "reference"].includes(key)) row[key] = +d[key];
  }
  return row;
};

Promise.all([
  has("#chart-preparedness") ? d3.csv(`${DATA_ROOT}/imf_ai_preparedness.csv`, imfRow) : Promise.resolve(null),
  has("#chart-ai-postings") || has("#chart-dumbbell") || has("#chart-ai-trend") || has("#chart-ai-boxplot") || has("#chart-ai-jitter") || has("#chart-career-map")
    ? load("owid_ai_job_postings.csv")
    : Promise.resolve(null),
  has("#chart-career-map")
    ? d3.json(`${DATA_ROOT}/europe_countries.geojson`).catch((error) => {
        console.error("Could not load the Europe GeoJSON for the Careers map:", error);
        d3.select("#career-map-status").text("The map boundaries could not be loaded. Please check the GeoJSON file and try again.");
        return null;
      })
    : Promise.resolve(null),
]).then(([imf, aiPostings, europe]) => {
  if (imf) preparednessBarChart(imf);
  if (aiPostings && has("#chart-ai-postings")) aiPostingsHeatmap(aiPostings);
  if (aiPostings && has("#chart-dumbbell")) aiPostingsDumbbell(aiPostings);
  if (aiPostings && has("#chart-ai-trend")) aiPostingsTrend(aiPostings);
  if (aiPostings && has("#chart-ai-boxplot")) aiPostingsBoxplot(aiPostings);
  if (aiPostings && has("#chart-ai-jitter")) aiPostingsJitter(aiPostings);
  if (aiPostings && europe && has("#chart-career-map")) aiJobDemandMap(aiPostings, europe);
  else if (has("#chart-career-map") && aiPostings && !europe) {
    d3.select("#career-map-status").text("The map could not be drawn because the Europe boundary file is unavailable.");
  }
});
