// Adoption page charts. Needs common.js.

const SIZES = ["Small (10-49)", "Medium (50-249)", "Large (250+)"];
const HEAT_BINS = [5, 10, 15, 20, 25, 30]; // thresholds in % -> 7 bins

// ---------- Heatmap: country x year ----------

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

  // Fade in one year at a time.
  whenVisible("#chart-heatmap", () => {
    cells
      .transition()
      .delay((d) => dur(years.indexOf(d.year) * 220 + countries.indexOf(d.country) * 12))
      .duration(dur(400))
      .style("opacity", 1);
  });
}

// ---------- Grouped bars: company size ----------

function groupedBarChart(data) {
  if (!has("#chart-grouped")) return;

  const width = 900;
  const height = 420;
  const margin = { top: 20, right: 10, bottom: 50, left: 50 };

  // Sorted by large-firm adoption.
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

  // Grow from the baseline.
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

// ===================== Time and distribution =====================

const HIGHLIGHT = "Italy";
const ALL_INDUSTRIES = "All industries";
// Only these lines get an end label.
const LABELLED = [ALL_INDUSTRIES, "Information and communication", "Professional, scientific and technical", "Electricity and gas", "Construction"];

// ---------- Line chart: industries over time ----------

function industryLineChart(data) {
  const width = 900;
  const height = 440;
  const margin = { top: 20, right: 250, bottom: 40, left: 50 };

  const years = [...new Set(data.map((d) => d.year))].sort();
  const industries = d3.groups(data, (d) => d.industry).map(([industry, values]) => ({
    industry,
    values: values.sort((a, b) => a.year - b.year),
  }));

  const svg = createSvg("#chart-industry-line", width, height);
  svg.attr("aria-label", "Line chart of the share of EU enterprises using AI in each industry, 2021 to 2025");

  const x = d3.scaleLinear().domain(d3.extent(years)).range([margin.left, width - margin.right]);
  const y = d3.scaleLinear().domain([0, 70]).range([height - margin.bottom, margin.top]);

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(7).tickSize(-(width - margin.left - margin.right)).tickFormat(""));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(7).tickFormat((d) => `${d}%`));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickValues(d3.range(years[0], years[years.length - 1] + 1)).tickFormat(d3.format("d")));

  // No survey in 2022.
  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", x(2022))
    .attr("y", height - 6)
    .attr("text-anchor", "middle")
    .text("no survey");

  const line = d3.line().x((d) => x(d.year)).y((d) => y(d.value));
  const kind = (d) => (d.industry === ALL_INDUSTRIES ? "ind-all" : d.industry === "Information and communication" ? "ind-top" : "ind-other");

  const group = svg
    .append("g")
    .selectAll("g")
    .data(industries.sort((a, b) => (a.industry === ALL_INDUSTRIES) - (b.industry === ALL_INDUSTRIES)))
    .join("g")
    .attr("class", (d) => `ind-group ${kind(d)}`);

  // Dashed over the 2022 gap.
  group
    .append("path")
    .attr("class", "ind-line ind-gap")
    .attr("d", (d) => line(d.values.filter((v) => v.year <= 2023)));

  group
    .append("path")
    .attr("class", "ind-line")
    .attr("d", (d) => line(d.values.filter((v) => v.year >= 2023)));

  const dots = group
    .selectAll("circle")
    .data((d) => d.values.map((v) => ({ ...v, group: d })))
    .join("circle")
    .attr("class", "ind-dot")
    .attr("cx", (d) => x(d.year))
    .attr("cy", (d) => y(d.value))
    .attr("r", 3.5);

  const labels = group
    .filter((d) => LABELLED.includes(d.industry))
    .append("text")
    .attr("class", "ind-label")
    .attr("x", x(years[years.length - 1]) + 10)
    .attr("y", (d) => y(d.values[d.values.length - 1].value))
    .attr("dy", "0.35em")
    .text((d) => `${d.industry} ${d3.format(".0f")(d.values[d.values.length - 1].value)}%`);

  // Wide invisible path makes thin lines easy to hover.
  const tip = (d) => {
    const first = d.values[0];
    const last = d.values[d.values.length - 1];
    return `<strong>${d.industry}</strong>` + d.values.map((v) => `${v.year}: ${pct(v.value)}`).join("<br>") +
      `<br>Change: +${d3.format(".1f")(last.value - first.value)} percentage points`;
  };
  group
    .append("path")
    .attr("class", "line-hit")
    .attr("d", (d) => line(d.values))
    .on("mouseenter", function (event, d) {
      group.classed("is-dim", (g) => g !== d).classed("is-hover", (g) => g === d);
      d3.select(this.parentNode).raise();
      showTooltip(event, tip(d));
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", function () {
      group.classed("is-dim", false).classed("is-hover", false);
      hideTooltip();
    });

  // Draw lines left to right, then show labels.
  const paths = group.selectAll(".ind-line");
  dots.style("opacity", 0);
  labels.style("opacity", 0);
  paths.each(function () {
    const length = this.getTotalLength();
    d3.select(this).attr("stroke-dasharray", `${length} ${length}`).attr("stroke-dashoffset", length);
  });
  whenVisible("#chart-industry-line", () => {
    paths
      .transition()
      .duration(dur(1400))
      .ease(d3.easeCubicInOut)
      .attr("stroke-dashoffset", 0)
      .on("end", function () {
        // Put the gap dashes back.
        d3.select(this).attr("stroke-dasharray", this.classList.contains("ind-gap") ? "5 5" : null);
      });
    dots.transition().delay(dur(1100)).duration(dur(400)).style("opacity", 1);
    labels.transition().delay(dur(1300)).duration(dur(400)).style("opacity", 1);
  });
}

// ---------- Box plot + jitter: countries by company size ----------

function sizeBoxPlot(data) {
  const width = 900;
  const height = 460;
  const margin = { top: 20, right: 20, bottom: 50, left: 55 };

  const svg = createSvg("#chart-size-box", width, height);
  svg.attr("aria-label", "Box plot with one dot per EU country of the share of enterprises using AI, by company size, 2025");

  const x = d3.scaleBand().domain(SIZES).range([margin.left, width - margin.right]).paddingInner(0.35).paddingOuter(0.2);
  const y = d3.scaleLinear().domain([0, 90]).range([height - margin.bottom, margin.top]);

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(9).tickSize(-(width - margin.left - margin.right)).tickFormat(""));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(9).tickFormat((d) => `${d}%`));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickSize(0).tickPadding(10));

  // Whiskers stop at 1.5 IQR.
  const stats = SIZES.map((size) => {
    const values = data.filter((d) => d.size === size).map((d) => d.value).sort(d3.ascending);
    const q1 = d3.quantile(values, 0.25);
    const median = d3.quantile(values, 0.5);
    const q3 = d3.quantile(values, 0.75);
    const iqr = q3 - q1;
    const low = d3.min(values.filter((v) => v >= q1 - 1.5 * iqr));
    const high = d3.max(values.filter((v) => v <= q3 + 1.5 * iqr));
    return { size, q1, median, q3, low, high, n: values.length };
  });

  const boxW = x.bandwidth() * 0.55;
  const box = svg
    .append("g")
    .selectAll("g")
    .data(stats)
    .join("g")
    .attr("class", (d) => `box size-${SIZES.indexOf(d.size)}`)
    .attr("transform", (d) => `translate(${x(d.size) + x.bandwidth() / 2},0)`);

  box.append("line").attr("class", "box-whisker").attr("y1", (d) => y(d.low)).attr("y2", (d) => y(d.high));
  box.append("line").attr("class", "box-whisker").attr("x1", -boxW / 4).attr("x2", boxW / 4).attr("y1", (d) => y(d.low)).attr("y2", (d) => y(d.low));
  box.append("line").attr("class", "box-whisker").attr("x1", -boxW / 4).attr("x2", boxW / 4).attr("y1", (d) => y(d.high)).attr("y2", (d) => y(d.high));
  const rects = box
    .append("rect")
    .attr("class", "box-body mark")
    .attr("x", -boxW / 2)
    .attr("width", boxW)
    .attr("y", (d) => y(d.median))
    .attr("height", 0)
    .attr("rx", 4)
    .call(
      addHover,
      (d) =>
        `<strong>${d.size}, ${d.n} EU countries</strong>Median: ${pct(d.median)}<br>Middle half: ${pct(d.q1)} to ${pct(d.q3)}` +
        `<br>Range shown by whiskers: ${pct(d.low)} to ${pct(d.high)}`,
    );
  box
    .append("line")
    .attr("class", "box-median")
    .attr("x1", -boxW / 2)
    .attr("x2", boxW / 2)
    .attr("y1", (d) => y(d.median))
    .attr("y2", (d) => y(d.median));

  // Fixed seed so the jitter doesn't change on reload.
  const jitter = d3.randomUniform.source(d3.randomLcg(42))(-boxW * 0.45, boxW * 0.45);
  const points = data.map((d) => ({ ...d, dx: jitter() })).sort((a, b) => (a.country === HIGHLIGHT) - (b.country === HIGHLIGHT));

  const dots = svg
    .append("g")
    .selectAll("circle")
    .data(points)
    .join("circle")
    .attr("class", (d) => `jitter-dot mark${d.country === HIGHLIGHT ? " jitter-it" : ""}`)
    .attr("cx", (d) => x(d.size) + x.bandwidth() / 2 + d.dx)
    .attr("cy", (d) => y(d.value))
    .attr("r", (d) => (d.country === HIGHLIGHT ? 6.5 : 4.5))
    .style("opacity", 0)
    .call(addHover, (d) => `<strong>${d.country}</strong>${d.size}: ${pct(d.value)} of enterprises use AI, ${d.year}`);

  const italyLabels = svg
    .append("g")
    .selectAll("text")
    .data(points.filter((d) => d.country === HIGHLIGHT))
    .join("text")
    .attr("class", "jitter-label")
    .attr("x", (d) => x(d.size) + x.bandwidth() / 2 + boxW / 2 + 8)
    .attr("y", (d) => y(d.value))
    .attr("dy", "0.35em")
    .style("opacity", 0)
    .text((d) => `Italy ${d3.format(".0f")(d.value)}%`);

  // Boxes open from the median, then dots fade in.
  whenVisible("#chart-size-box", () => {
    rects
      .transition()
      .duration(dur(700))
      .ease(d3.easeCubicOut)
      .attr("y", (d) => y(d.q3))
      .attr("height", (d) => y(d.q1) - y(d.q3));
    dots
      .transition()
      .delay((d, i) => dur(500 + i * 12))
      .duration(dur(350))
      .style("opacity", 1);
    italyLabels.transition().delay(dur(1600)).duration(dur(400)).style("opacity", 1);
  });
}

// ---------- Ridgeline: spread of countries per year ----------

function kde(kernel, thresholds, values) {
  return thresholds.map((t) => [t, d3.mean(values, (v) => kernel(t - v))]);
}

function epanechnikov(bandwidth) {
  return (v) => (Math.abs((v /= bandwidth)) <= 1 ? (0.75 * (1 - v * v)) / bandwidth : 0);
}

function adoptionRidgeline(data) {
  const countriesOnly = data.filter((d) => d.country !== "EU-27" && d.value != null);
  const years = [...new Set(countriesOnly.map((d) => d.year))].sort();
  const rows = years.map((year) => {
    const points = countriesOnly.filter((d) => d.year === year);
    return { year, points, median: d3.median(points, (d) => d.value) };
  });

  const width = 900;
  const rowH = 70;
  const overlap = 1.6;
  const margin = { top: 30 + rowH * (overlap - 1), right: 30, bottom: 40, left: 70 };
  const height = margin.top + margin.bottom + rows.length * rowH;

  const svg = createSvg("#chart-ridgeline", width, height);
  svg.attr("aria-label", "Ridgeline plot of how the share of enterprises using AI is spread across European countries, per survey year");

  const x = d3.scaleLinear().domain([0, 50]).range([margin.left, width - margin.right]);
  const yRow = d3.scaleBand().domain(years).range([margin.top, height - margin.bottom]);
  const thresholds = d3.range(0, 50.5, 0.5);
  const density = epanechnikov(4.5);
  rows.forEach((r) => (r.curve = kde(density, thresholds, r.points.map((d) => d.value))));
  const yDensity = d3
    .scaleLinear()
    .domain([0, d3.max(rows, (r) => d3.max(r.curve, (c) => c[1]))])
    .range([0, rowH * overlap]);

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(10).tickSize(-(height - margin.top - margin.bottom + rowH * (overlap - 1))).tickFormat(""));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(10).tickFormat((d) => `${d}%`));

  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", width - margin.right)
    .attr("y", height - 6)
    .attr("text-anchor", "end")
    .text("Share of enterprises using AI, one value per country");

  const area = (scale) =>
    d3
      .area()
      .curve(d3.curveBasis)
      .x((c) => x(c[0]))
      .y0(0)
      .y1((c) => -yDensity(c[1]) * scale);

  const ridge = svg
    .append("g")
    .selectAll("g")
    .data(rows)
    .join("g")
    .attr("class", "ridge")
    .attr("transform", (r) => `translate(0,${yRow(r.year) + yRow.bandwidth()})`);

  const shapes = ridge
    .append("path")
    .attr("class", (r, i) => `ridge-area ridge-${i}`)
    .attr("d", (r) => area(0)(r.curve))
    .on("mouseenter", function (event, r) {
      ridge.classed("is-dim", (o) => o !== r);
      const it = r.points.find((d) => d.country === HIGHLIGHT);
      showTooltip(
        event,
        `<strong>${r.year}, ${r.points.length} countries</strong>Median: ${pct(r.median)}` +
          `<br>Lowest: ${pct(d3.min(r.points, (d) => d.value))}, highest: ${pct(d3.max(r.points, (d) => d.value))}` +
          (it ? `<br>Italy: ${pct(it.value)}` : ""),
      );
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", () => {
      ridge.classed("is-dim", false);
      hideTooltip();
    });

  ridge.append("line").attr("class", "ridge-base").attr("x1", x(0)).attr("x2", x(50));

  ridge
    .append("text")
    .attr("class", "ridge-year")
    .attr("x", margin.left - 12)
    .attr("y", -6)
    .attr("text-anchor", "end")
    .text((r) => r.year);

  // One tick per country; Italy last so it's on top.
  ridge
    .append("g")
    .selectAll("line")
    .data((r) => r.points.slice().sort((a, b) => (a.country === HIGHLIGHT) - (b.country === HIGHLIGHT)))
    .join("line")
    .attr("class", (d) => `rug mark${d.country === HIGHLIGHT ? " rug-it" : ""}`)
    .attr("x1", (d) => x(d.value))
    .attr("x2", (d) => x(d.value))
    .attr("y1", 0)
    .attr("y2", 12)
    .call(addHover, (d) => `<strong>${d.country}, ${d.year}</strong>${pct(d.value)} of enterprises use AI`);

  const medians = ridge
    .append("line")
    .attr("class", "ridge-median")
    .attr("x1", (r) => x(r.median))
    .attr("x2", (r) => x(r.median))
    .attr("y1", 0)
    .attr("y2", 0);

  // Ridges rise one by one, then the medians.
  whenVisible("#chart-ridgeline", () => {
    shapes
      .transition()
      .delay((r, i) => dur(i * 200))
      .duration(dur(900))
      .ease(d3.easeCubicOut)
      .attrTween("d", (r) => (t) => area(t)(r.curve));
    medians
      .transition()
      .delay((r, i) => dur(600 + i * 200))
      .duration(dur(500))
      .attr("y1", (r) => -yDensity(d3.max(r.curve, (c) => c[1])) * 0.9);
  });
}

// ===================== Map =====================

// Points the map must fit: Portugal to Cyprus, Malta to the North Cape.
const MAP_FRAME = { type: "MultiPoint", coordinates: [[-11, 35], [34, 35], [-11, 71], [34, 71], [10, 34.5], [25, 71.5]] };

function adoptionMap(data, geo) {
  const width = 900;
  const height = 760;

  const years = [...new Set(data.map((d) => d.year))].sort();
  const valueOf = new Map(data.map((d) => [`${d.country}|${d.year}`, d.value]));
  const surveyed = new Set(data.map((d) => d.country));
  const value = (name, year) => valueOf.get(`${name}|${year}`);
  const euAverage = (year) => value("EU-27", year);
  let year = years[years.length - 1];

  const bin = d3.scaleThreshold().domain(HEAT_BINS).range(d3.range(HEAT_BINS.length + 1));
  const binLabels = ["under 5%"]
    .concat(HEAT_BINS.slice(0, -1).map((t, i) => `${t}–${HEAT_BINS[i + 1]}%`))
    .concat([`${HEAT_BINS[HEAT_BINS.length - 1]}% or more`]);
  legend("#legend-map", binLabels, "heat");
  d3.select("#legend-map")
    .append("li")
    .call((li) => li.append("span").attr("class", "swatch map-other"))
    .call((li) => li.append("span").text("not in the survey"));

  // Equal-area, centred on Europe (EPSG:3035, what Eurostat uses).
  const projection = d3
    .geoAzimuthalEqualArea()
    .rotate([-10, -52])
    .fitExtent([[10, 10], [width - 10, height - 10]], MAP_FRAME)
    .clipExtent([[0, 0], [width, height]]);
  const path = d3.geoPath(projection);

  const svg = createSvg("#chart-map", width, height);
  svg.attr("aria-label", "Map of Europe colored by the share of enterprises using AI in each country, with a year selector");

  svg.append("path").attr("class", "map-sea").attr("d", path({ type: "Sphere" }));
  svg.append("path").attr("class", "map-graticule").attr("d", path(d3.geoGraticule10()));

  const fillClass = (f) => {
    const name = f.properties.name;
    if (!surveyed.has(name)) return "map-other";
    const v = value(name, year);
    return v == null ? "heat-missing" : `heat-${bin(v)}`;
  };

  const countries = svg
    .append("g")
    .selectAll("path")
    .data(geo.features)
    .join("path")
    .attr("d", path)
    .attr("class", (f) => `map-country ${surveyed.has(f.properties.name) ? "mark is-surveyed" : "map-other"}`);

  const tip = (f) => {
    const name = f.properties.name;
    if (!surveyed.has(name)) return `<strong>${name}</strong>Not in the Eurostat survey`;
    const rows = years.map((y) => {
      const v = value(name, y);
      const line = `${y}: ${v == null ? "no data" : pct(v)}`;
      return y === year ? `<b>${line}</b>` : line;
    });
    return `<strong>${name}</strong>${rows.join("<br>")}`;
  };
  countries.filter((f) => surveyed.has(f.properties.name)).call(addHover, tip);
  countries
    .filter((f) => !surveyed.has(f.properties.name))
    .on("mouseenter", (event, f) => showTooltip(event, tip(f)))
    .on("mousemove", moveTooltip)
    .on("mouseleave", hideTooltip);

  // Malta is under 10px wide, so it also gets a circle you can actually hover.
  const malta = geo.features.find((f) => f.properties.name === "Malta");
  const maltaDot = svg
    .append("circle")
    .datum(malta)
    .attr("class", "map-country mark is-surveyed")
    .attr("cx", path.centroid(malta)[0])
    .attr("cy", path.centroid(malta)[1])
    .attr("r", 7)
    .call(addHover, tip);

  // Italy outline on top so it shows in every color.
  svg
    .append("path")
    .datum(geo.features.find((f) => f.properties.name === HIGHLIGHT))
    .attr("class", "map-it")
    .attr("d", path);

  // Year and EU average go in the empty Atlantic corner.
  const caption = svg.append("g").attr("class", "map-caption").attr("transform", "translate(28,60)");
  const yearText = caption.append("text").attr("class", "map-year");
  const euText = caption.append("text").attr("class", "map-eu").attr("y", 30);

  const picker = d3.select("#map-years");
  const buttons = picker
    .selectAll("button")
    .data(years)
    .join("button")
    .attr("type", "button")
    .attr("class", "year-button")
    .text((y) => y)
    .on("click", (event, y) => {
      stop();
      show(y);
    });
  const playButton = picker
    .append("button")
    .attr("type", "button")
    .attr("class", "year-button play-button")
    .text("▶ Play")
    .on("click", () => play());

  function show(y) {
    year = y;
    countries.filter((f) => surveyed.has(f.properties.name)).attr("class", (f) => `map-country mark is-surveyed ${fillClass(f)}`);
    maltaDot.attr("class", `map-country mark is-surveyed ${fillClass(malta)}`);
    extremes(y);
    buttons.classed("is-active", (b) => b === y).attr("aria-pressed", (b) => b === y);
    yearText.text(y);
    euText.text(`EU average: ${pct(euAverage(y))}`);
  }

  // Text version of the map's extremes, for anyone who can't read the colors.
  function extremes(y) {
    const ranked = [...surveyed]
      .filter((c) => c !== "EU-27" && value(c, y) != null)
      .sort((a, b) => value(b, y) - value(a, y));
    const list = (names) => names.map((c) => `${c} ${pct(value(c, y))}`).join(", ");
    d3.select("#map-extremes").html(`<strong>Highest in ${y}:</strong> ${list(ranked.slice(0, 3))}. <strong>Lowest:</strong> ${list(ranked.slice(-3).reverse())}.`);
  }

  // Plays through the years once. Clicking a year stops it.
  let timer = null;
  function stop() {
    if (timer) timer.stop();
    timer = null;
    playButton.classed("is-playing", false);
  }
  function play() {
    stop();
    let i = 0;
    show(years[i]);
    playButton.classed("is-playing", true);
    timer = d3.interval(() => {
      i += 1;
      if (i >= years.length) return stop();
      show(years[i]);
    }, dur(1300) || 1);
  }

  legendHighlight("#legend-map", "#chart-map .is-surveyed", (f) => {
    const v = value(f.properties.name, year);
    return v == null ? undefined : binLabels[bin(v)];
  });

  show(year);
  whenVisible("#chart-map", () => {
    if (!REDUCED) play();
  });
}

// ---------- Load data ----------

Promise.all([
  has("#chart-heatmap") || has("#chart-ridgeline") || has("#chart-map") ? load("eurostat_ai_adoption_by_year.csv") : Promise.resolve(null),
  has("#chart-grouped") ? load("eurostat_ai_adoption_by_size.csv") : Promise.resolve(null),
  has("#chart-industry-line") ? load("eurostat_ai_adoption_by_industry.csv") : Promise.resolve(null),
  has("#chart-size-box") ? load("eurostat_ai_adoption_size_distribution.csv") : Promise.resolve(null),
  has("#chart-map") ? d3.json(`${DATA_ROOT}/europe_countries.geojson`) : Promise.resolve(null),
]).then(([byYear, bySize, byIndustry, sizeDistribution, europe]) => {
  if (byYear && has("#chart-heatmap")) heatmap(byYear);
  if (byYear && europe) adoptionMap(byYear, europe);
  if (bySize) groupedBarChart(bySize);
  if (byIndustry) industryLineChart(byIndustry);
  if (sizeDistribution) sizeBoxPlot(sizeDistribution);
  if (byYear && has("#chart-ridgeline")) adoptionRidgeline(byYear);
});
