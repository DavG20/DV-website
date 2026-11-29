// Charts for pages/adoption.html (supporting question 03). Needs js/common.js.

const SIZES = ["Small (10-49)", "Medium (50-249)", "Large (250+)"];
const HEAT_BINS = [5, 10, 15, 20, 25, 30]; // thresholds in % -> 7 bins

// ---------- 1. Heatmap: adoption by country and year ----------

function heatmap(data) {
  if (!has("#chart-heatmap")) return;

  const years = [...new Set(data.map((d) => d.year))].sort();
  const latest = d3.max(years);
  const countries = d3
    .groups(data, (d) => d.country)
    .sort((a, b) => d3.descending(
      a[1].find((d) => d.year === latest)?.value ?? -1,
      b[1].find((d) => d.year === latest)?.value ?? -1,
    ))
    .map(([country]) => country);

  const bin = d3.scaleThreshold().domain(HEAT_BINS).range(d3.range(HEAT_BINS.length + 1));
  const binLabels = ["under 5%"]
    .concat(HEAT_BINS.slice(0, -1).map((t, i) => `${t}–${HEAT_BINS[i + 1]}%`))
    .concat([`${HEAT_BINS[HEAT_BINS.length - 1]}% or more`]);
  legend("#legend-heat", binLabels, "heat");

  const cellH = 22;
  const margin = { top: 30, right: 10, bottom: 10, left: 110 };
  const width = 600;
  const height = margin.top + margin.bottom + countries.length * cellH;

  const svg = createSvg("#chart-heatmap", width, height);
  svg.attr("aria-label", "Heatmap of AI adoption in European enterprises by country and year");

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
    .call((g) => g.select(".domain").remove());

  const cells = svg
    .append("g")
    .selectAll("rect")
    .data(data)
    .join("rect")
    .attr("class", (d) => `mark ${d.value == null ? "heat-missing" : `heat-${bin(d.value)}`}`)
    .attr("x", (d) => x(d.year))
    .attr("y", (d) => y(d.country))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("rx", 2)
    .style("opacity", 0)
    .call(addHover, (d) => `<strong>${d.country}, ${d.year}</strong>${d.value == null ? "No data" : `${pct(d.value)} of enterprises use AI`}`);

  legendHighlight("#legend-heat", "#chart-heatmap .mark", (d) => (d.value == null ? null : binLabels[bin(d.value)]));

  // Cells fade in year by year, so the color spreads from left to right
  whenVisible("#chart-heatmap", () => {
    cells
      .transition()
      .delay((d) => dur(years.indexOf(d.year) * 220 + countries.indexOf(d.country) * 12))
      .duration(dur(400))
      .style("opacity", 1);
  });
}

// ---------- 2. Grouped bar chart: adoption by enterprise size ----------

function groupedBarChart(data) {
  if (!has("#chart-grouped")) return;

  const width = 900;
  const height = 420;
  const margin = { top: 20, right: 10, bottom: 50, left: 50 };

  // Sort countries by adoption among large enterprises
  const countries = d3
    .groups(data, (d) => d.country)
    .sort((a, b) => d3.descending(
      a[1].find((d) => d.size === SIZES[2]).value,
      b[1].find((d) => d.size === SIZES[2]).value,
    ))
    .map(([country]) => country);

  legend("#legend-size", SIZES, "size");

  const svg = createSvg("#chart-grouped", width, height);
  svg.attr("aria-label", "Grouped bar chart of AI adoption by enterprise size and country, 2025");

  const x0 = d3.scaleBand().domain(countries).range([margin.left, width - margin.right]).paddingInner(0.2);
  const x1 = d3.scaleBand().domain(SIZES).range([0, x0.bandwidth()]).padding(0.08);
  const y = d3.scaleLinear().domain([0, 100]).range([height - margin.bottom, margin.top]);

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(width - margin.left - margin.right)).tickFormat(""));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d}%`));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x0).tickSize(0).tickPadding(8));

  const bars = svg
    .append("g")
    .selectAll("g")
    .data(countries)
    .join("g")
    .attr("transform", (c) => `translate(${x0(c)},0)`)
    .selectAll("rect")
    .data((c) => data.filter((d) => d.country === c))
    .join("rect")
    .attr("class", (d) => `mark size-${SIZES.indexOf(d.size)}`)
    .attr("x", (d) => x1(d.size))
    .attr("y", y(0))
    .attr("width", x1.bandwidth())
    .attr("height", 0)
    .attr("rx", 2)
    .call(addHover, (d) => `<strong>${d.country}</strong>${d.size}: ${pct(d.value)} of enterprises use AI`);

  legendHighlight("#legend-size", "#chart-grouped .mark", (d) => d.size);

  // Bars rise from the baseline, country by country
  whenVisible("#chart-grouped", () => {
    bars
      .transition()
      .delay((d) => dur(countries.indexOf(d.country) * 60 + SIZES.indexOf(d.size) * 90))
      .duration(dur(700))
      .ease(d3.easeCubicOut)
      .attr("y", (d) => y(d.value))
      .attr("height", (d) => y(0) - y(d.value));
  });
}

// ---------- Load data ----------

Promise.all([
  has("#chart-heatmap") ? load("eurostat_ai_adoption_by_year.csv") : Promise.resolve(null),
  has("#chart-grouped") ? load("eurostat_ai_adoption_by_size.csv") : Promise.resolve(null),
]).then(([byYear, bySize]) => {
  if (byYear) heatmap(byYear);
  if (bySize) groupedBarChart(bySize);
});
