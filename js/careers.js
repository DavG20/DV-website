// Charts for pages/careers.html (supporting question 04).
// Needs js/common.js (DATA_ROOT, has, load, createSvg, legend, addHover, whenVisible, dur, legendHighlight).
// All colors live in css/style.css; marks only get class names here.

const AI_POSTING_BINS = [0.5, 1, 1.5, 2, 2.5, 3]; // % of job postings -> 7 bins
const HIGHLIGHT = "Italy";

const fmtIndex = d3.format(".2f");

// ---------- 1. Bar chart: IMF AI Preparedness Index ----------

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

  // Bars grow from the axis, top to bottom; values appear once each bar is in place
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

// ---------- 2. Heatmap: share of job postings that require AI skills ----------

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

  // Fill in years without data so they show as empty cells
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
    .style("opacity", 0)
    .call(
      addHover,
      (d) => `<strong>${d.country}, ${d.year}</strong>${d.share == null ? "No data" : `${d3.format(".2f")(d.share)}% of job postings require AI skills`}`,
    );

  // The extra "no data" legend item has no datum, so it highlights the empty cells
  legendHighlight("#legend-ai-postings", "#chart-ai-postings .mark", (d) => (d.share == null ? undefined : binLabels[bin(d.share)]));

  // Cells fade in year by year, so the color spreads from left to right
  whenVisible("#chart-ai-postings", () => {
    cellMarks
      .transition()
      .delay((d) => dur(years.indexOf(d.year) * 160 + countries.indexOf(d.country) * 10))
      .duration(dur(400))
      .style("opacity", 1);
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
    insight.selectAll("div").data(insightItems).join("div").attr("class", "dumbbell-insight")
      .each(function (d) {
        const card = d3.select(this);
        card.selectAll("span").remove();
        card.append("span").attr("class", "dumbbell-insight-label").text(d.label);
        card.append("span").attr("class", "dumbbell-insight-value").text(d.value);
      });

    d3.select("#dumbbell-status").text(
      `Showing ${visible.length} of ${complete.length} matching countries with data in both selected years. ` +
      (missingCount ? `${missingCount} countries are excluded because one or both years are missing.` : "All countries have data for both years."),
    );

    const container = d3.select("#chart-dumbbell");
    container.selectAll("svg").remove();
    if (!visible.length) {
      container.append("p").attr("class", "dumbbell-empty").text("No countries match these filters or have data for both selected years.");
      return;
    }
    container.selectAll(".dumbbell-empty").remove();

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

    rows.append("line").attr("class", "dumbbell-connector")
      .attr("x1", (d) => x(d.start)).attr("x2", (d) => x(d.end)).attr("y1", 0).attr("y2", 0);

    rows.append("circle").attr("class", "mark dumbbell-start")
      .attr("cx", (d) => x(d.start)).attr("cy", 0).attr("r", 6)
      .call(addHover, (d) => `<strong>${d.country}</strong>${startYear}: ${formatShare(d.start)}<br>${endYear}: ${formatShare(d.end)}<br>Change: ${formatPP(d.change)}${d.relative == null ? "" : `<br>Relative change: ${d3.format("+.1f")(d.relative)}%`}`);

    rows.append("circle").attr("class", (d) => `mark dumbbell-end${highlightItaly && d.country === HIGHLIGHT ? " dumbbell-italy" : ""}`)
      .attr("cx", (d) => x(d.end)).attr("cy", 0).attr("r", (d) => highlightItaly && d.country === HIGHLIGHT ? 7 : 6)
      .call(addHover, (d) => `<strong>${d.country}</strong>${startYear}: ${formatShare(d.start)}<br>${endYear}: ${formatShare(d.end)}<br>Change: ${formatPP(d.change)}${d.relative == null ? "" : `<br>Relative change: ${d3.format("+.1f")(d.relative)}%`}`);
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
  has("#chart-ai-postings") || has("#chart-dumbbell") ? load("owid_ai_job_postings.csv") : Promise.resolve(null),
]).then(([imf, aiPostings]) => {
  if (imf) preparednessBarChart(imf);
  if (aiPostings && has("#chart-ai-postings")) aiPostingsHeatmap(aiPostings);
  if (aiPostings && has("#chart-dumbbell")) aiPostingsDumbbell(aiPostings);
});
