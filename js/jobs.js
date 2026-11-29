// Charts for pages/jobs.html (supporting question 01). Needs js/common.js.

const EXPOSURE = [
  "Not exposed",
  "Minimal",
  "Gradient 1 (low)",
  "Gradient 2 (moderate)",
  "Gradient 3 (significant)",
  "Gradient 4 (highest)",
];

// ---------- 1. Bar chart: most exposed occupations ----------

function barChart(data) {
  const width = 900;
  const margin = { top: 10, right: 30, bottom: 40, left: 330 };
  const height = margin.top + margin.bottom + data.length * 28;

  const svg = createSvg("#chart-bar", width, height);
  if (!svg) return;
  svg.attr("aria-label", "Bar chart of the 15 occupations with the highest observed AI exposure");

  const x = d3.scaleLinear().domain([0, 0.8]).range([margin.left, width - margin.right]);
  const y = d3
    .scaleBand()
    .domain(data.map((d) => d.title))
    .range([margin.top, height - margin.bottom])
    .padding(0.25);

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
    .call(d3.axisLeft(y).tickSize(0).tickPadding(8).tickFormat((d) => truncate(d, 48)));

  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", width - margin.right)
    .attr("y", height - 6)
    .attr("text-anchor", "end")
    .text("Observed exposure score (0 to 1)");

  const bars = svg
    .append("g")
    .selectAll("rect")
    .data(data)
    .join("rect")
    .attr("class", "bar mark")
    .attr("x", x(0))
    .attr("y", (d) => y(d.title))
    .attr("width", 0)
    .attr("height", y.bandwidth())
    .attr("rx", 3)
    .call(addHover, (d) => `<strong>${d.title}</strong>Exposure score: ${d.observed_exposure.toFixed(2)}`);

  // Bars grow from the axis, top to bottom
  whenVisible("#chart-bar", () => {
    bars
      .transition()
      .delay((d, i) => dur(i * 45))
      .duration(dur(800))
      .ease(d3.easeCubicOut)
      .attr("width", (d) => x(d.observed_exposure) - x(0));
  });
}

// ---------- 2. 100% stacked bar chart: exposure by country ----------

function stackedBarChart(data) {
  if (!has("#chart-stacked")) return;

  const rows = d3
    .groups(data, (d) => d.country)
    .map(([country, values]) => {
      const row = { country, year: values[0].year };
      values.forEach((v) => (row[v.category] = v.share));
      return row;
    })
    // Countries with the largest share in the two most exposed gradients first
    .sort((a, b) => d3.descending(a[EXPOSURE[4]] + a[EXPOSURE[5]], b[EXPOSURE[4]] + b[EXPOSURE[5]]));

  legend("#legend-exposure", EXPOSURE, "exp");

  const width = 900;
  const margin = { top: 10, right: 20, bottom: 40, left: 160 };
  const height = margin.top + margin.bottom + rows.length * 30;

  const svg = createSvg("#chart-stacked", width, height);
  svg.attr("aria-label", "100% stacked bar chart of employment by generative AI exposure, by country");

  const series = d3.stack().keys(EXPOSURE)(rows);
  const x = d3.scaleLinear().domain([0, 100]).range([margin.left, width - margin.right]);
  const y = d3
    .scaleBand()
    .domain(rows.map((d) => d.country))
    .range([margin.top, height - margin.bottom])
    .padding(0.22);

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d}%`));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).tickSize(0).tickPadding(8).tickFormat((c) => {
      const row = rows.find((r) => r.country === c);
      return `${c} (${row.year})`;
    }))
    .call((g) => g.select(".domain").remove());

  const segments = svg
    .append("g")
    .selectAll("g")
    .data(series)
    .join("g")
    .attr("class", (s, i) => `exp-${i}`)
    .selectAll("rect")
    .data((s) => s.map((d) => ({ ...d, key: s.key })))
    .join("rect")
    .attr("class", "mark")
    .attr("x", (d) => x(d[0]))
    .attr("y", (d) => y(d.data.country))
    .attr("width", 0)
    .attr("height", y.bandwidth())
    .call(addHover, (d) => `<strong>${d.data.country} (${d.data.year})</strong>${d.key}: ${pct(d.data[d.key])} of employment`);

  legendHighlight("#legend-exposure", "#chart-stacked .mark", (d) => d.key);

  // Segments fill in from left to right, one exposure level at a time
  whenVisible("#chart-stacked", () => {
    segments
      .transition()
      .delay((d, i) => dur(EXPOSURE.indexOf(d.key) * 160 + i * 20))
      .duration(dur(450))
      .ease(d3.easeCubicOut)
      // 2px gap between segments
      .attr("width", (d) => Math.max(0, x(d[1]) - x(d[0]) - 2));
  });
}

// ---------- 3. Waffle chart: exposure of women vs men ----------

function waffleChart(data) {
  if (!has("#chart-waffle")) return;

  const groups = ["Women", "Men"];
  const size = 24;
  const gap = 3;
  const gridSize = 10 * size + 9 * gap;
  const spacing = 80;
  const top = 34;
  const width = groups.length * gridSize + spacing;
  const height = top + gridSize + 4;

  legend("#legend-waffle", EXPOSURE, "exp");

  const svg = createSvg("#chart-waffle", width, height);
  svg.attr("aria-label", "Waffle charts comparing AI exposure of employed women and men in France");

  groups.forEach((group, gi) => {
    const values = EXPOSURE.map((category) => data.find((d) => d.sex === group && d.category === category));
    const squares = toSquares(values);
    const g = svg.append("g").attr("transform", `translate(${gi * (gridSize + spacing)},0)`);

    g.append("text").attr("class", "waffle-title").attr("x", 0).attr("y", 20).text(group);

    g.selectAll("rect")
      .data(squares)
      .join("rect")
      .attr("class", (d) => `mark exp-${EXPOSURE.indexOf(d.category)}`)
      .attr("x", (d, i) => (i % 10) * (size + gap))
      .attr("y", (d, i) => top + Math.floor(i / 10) * (size + gap))
      .attr("width", size)
      .attr("height", size)
      .attr("rx", 3)
      .style("opacity", 0)
      .call(addHover, (d) => `<strong>${d.sex}, ${d.country} ${d.year}</strong>${d.category}: ${pct(d.share)}`);
  });

  legendHighlight("#legend-waffle", "#chart-waffle .mark", (d) => d.category);

  // Squares appear one by one, both grids at the same time
  whenVisible("#chart-waffle", () => {
    svg
      .selectAll("rect.mark")
      .transition()
      .delay((d, i) => dur((i % 100) * 12))
      .duration(dur(300))
      .style("opacity", 1);
  });
}

// ---------- Load data ----------

Promise.all([
  has("#chart-bar") ? load("job_exposure_top15.csv") : Promise.resolve(null),
  has("#chart-stacked") ? load("ilo_exposure_by_country.csv") : Promise.resolve(null),
  has("#chart-waffle") ? load("ilo_exposure_by_sex.csv") : Promise.resolve(null),
]).then(([jobs, byCountry, bySex]) => {
  if (jobs) barChart(jobs);
  if (byCountry) stackedBarChart(byCountry);
  if (bySex) waffleChart(bySex);
});
