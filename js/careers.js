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
  has("#chart-ai-postings") ? load("owid_ai_job_postings.csv") : Promise.resolve(null),
]).then(([imf, aiPostings]) => {
  if (imf) preparednessBarChart(imf);
  if (aiPostings) aiPostingsHeatmap(aiPostings);
});
