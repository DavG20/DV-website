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

// ---------- 4. Line chart: AI adoption by EU enterprises over time ----------

const LINE_HIGHLIGHT = { "EU-27": "line-eu", Italy: "line-it" };

function adoptionLineChart(data) {
  if (!has("#chart-line")) return;

  const series = d3
    .groups(data.filter((d) => d.value != null), (d) => d.country)
    .map(([country, values]) => ({ country, values: values.sort((a, b) => a.year - b.year) }))
    // Highlighted lines are drawn last so they sit on top
    .sort((a, b) => (a.country in LINE_HIGHLIGHT) - (b.country in LINE_HIGHLIGHT));

  const width = 900;
  const height = 420;
  const margin = { top: 20, right: 130, bottom: 44, left: 56 };
  const years = [2021, 2023, 2024, 2025];

  const svg = createSvg("#chart-line", width, height);
  svg.attr("aria-label", "Line chart of the share of enterprises using AI in EU countries, 2021 to 2025");

  const x = d3.scaleLinear().domain([2021, 2025]).range([margin.left, width - margin.right]);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(data, (d) => d.value)])
    .nice()
    .range([height - margin.bottom, margin.top]);

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(width - margin.left - margin.right)).tickFormat(""));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).tickValues(years).tickFormat(d3.format("d")));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d}%`));

  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", margin.left)
    .attr("y", height - 6)
    .text("No survey in 2022: the line joins 2021 and 2023 directly.");

  const line = d3
    .line()
    .x((d) => x(d.year))
    .y((d) => y(d.value));

  const lineClass = (d) => `adoption-line ${LINE_HIGHLIGHT[d.country] || "line-other"}`;

  const paths = svg
    .append("g")
    .selectAll("path")
    .data(series)
    .join("path")
    .attr("class", lineClass)
    .attr("d", (d) => line(d.values));

  // Wide invisible paths make thin lines easy to hover
  svg
    .append("g")
    .selectAll("path")
    .data(series)
    .join("path")
    .attr("class", "line-hit")
    .attr("d", (d) => line(d.values))
    .on("mouseenter", function (event, d) {
      paths.classed("is-dim", (p) => p.country !== d.country).classed("is-hover", (p) => p.country === d.country);
      const steps = d.values.map((v) => `${v.year}: ${pct(v.value)}`).join("<br>");
      showTooltip(event, `<strong>${d.country}</strong>${steps}`);
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", () => {
      paths.classed("is-dim", false).classed("is-hover", false);
      hideTooltip();
    });

  // Labels at the end of the lines worth naming
  const labelled = ["Denmark", "EU-27", "Italy", "Romania"];
  const ends = series
    .filter((d) => labelled.includes(d.country))
    .map((d) => ({ country: d.country, last: d.values[d.values.length - 1] }));
  const labels = svg
    .append("g")
    .selectAll("text")
    .data(ends)
    .join("text")
    .attr("class", (d) => `line-label ${LINE_HIGHLIGHT[d.country] || ""}`)
    .attr("x", (d) => x(d.last.year) + 8)
    .attr("y", (d) => y(d.last.value))
    .attr("dy", "0.35em")
    .style("opacity", 0)
    .text((d) => `${d.country} ${pct(d.last.value)}`);

  // Lines draw themselves from 2021 to 2025
  paths.each(function () {
    const length = this.getTotalLength();
    d3.select(this).attr("stroke-dasharray", `${length} ${length}`).attr("stroke-dashoffset", length);
  });
  whenVisible("#chart-line", () => {
    paths
      .transition()
      .delay((d, i) => dur(i * 25))
      .duration(dur(1100))
      .ease(d3.easeCubicOut)
      .attr("stroke-dashoffset", 0)
      .on("end", function () {
        d3.select(this).attr("stroke-dasharray", null);
      });
    labels.transition().delay(dur(1300)).duration(dur(400)).style("opacity", 1);
  });
}

// ---------- 5. Scatter plot: two ways of rating each occupation's exposure ----------

const FAMILIES = ["Office and knowledge work", "Care and service work", "Hands-on work"];
const FAMILY_OF = {
  "Computer and Mathematical": 0,
  "Office and Administrative Support": 0,
  "Business and Financial Operations": 0,
  Legal: 0,
  "Sales and Related": 0,
  Management: 0,
  "Architecture and Engineering": 0,
  "Life, Physical, and Social Science": 0,
  "Arts, Design, Entertainment, Sports, and Media": 0,
  "Educational Instruction and Library": 0,
  "Healthcare Practitioners and Technical": 1,
  "Healthcare Support": 1,
  "Community and Social Service": 1,
  "Personal Care and Service": 1,
  "Protective Service": 1,
  "Food Preparation and Serving Related": 1,
  "Construction and Extraction": 2,
  "Building and Grounds Cleaning and Maintenance": 2,
  Production: 2,
  "Installation, Maintenance, and Repair": 2,
  "Farming, Fishing, and Forestry": 2,
  "Transportation and Material Moving": 2,
};

function exposureScatter(data) {
  if (!has("#chart-scatter")) return;

  data.forEach((d) => (d.family = FAMILIES[FAMILY_OF[d.occupation_group] ?? 1]));
  legend("#legend-scatter", FAMILIES, "fam");

  const width = 900;
  const height = 560;
  const margin = { top: 20, right: 30, bottom: 52, left: 64 };

  const svg = createSvg("#chart-scatter", width, height);
  svg.attr("aria-label", "Scatter plot of 923 occupations by share of tasks exposed to AI, rated by people and by GPT-4");

  const x = d3.scaleLinear().domain([0, 1]).range([margin.left, width - margin.right]);
  const y = d3.scaleLinear().domain([0, 1]).range([height - margin.bottom, margin.top]);
  const fmt = d3.format(".0%");

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(5).tickSize(-(height - margin.top - margin.bottom)).tickFormat(""));
  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickSize(-(width - margin.left - margin.right)).tickFormat(""));

  // "Under pressure" corner: half or more of the tasks exposed by both ratings
  svg
    .append("rect")
    .attr("class", "pressure-zone")
    .attr("x", x(0.5))
    .attr("y", y(1))
    .attr("width", x(1) - x(0.5))
    .attr("height", y(0.5) - y(1));
  svg
    .append("text")
    .attr("class", "zone-label")
    .attr("x", x(0.5) + 10)
    .attr("y", y(1) + 20)
    .text("Under pressure: both ratings ≥ 50%");

  // Where the two ratings would agree exactly
  svg
    .append("line")
    .attr("class", "diagonal")
    .attr("x1", x(0))
    .attr("y1", y(0))
    .attr("x2", x(1))
    .attr("y2", y(1));
  svg
    .append("text")
    .attr("class", "zone-label")
    .attr("transform", `translate(${x(0.86)},${y(0.86) + 16}) rotate(${(Math.atan2(y(1) - y(0), x(1) - x(0)) * 180) / Math.PI})`)
    .attr("text-anchor", "middle")
    .text("ratings agree");

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat(fmt));
  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat(fmt));

  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", width - margin.right)
    .attr("y", height - 8)
    .attr("text-anchor", "end")
    .text("Tasks exposed, rated by people →");
  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("transform", `translate(16,${margin.top}) rotate(-90)`)
    .attr("text-anchor", "end")
    .text("Tasks exposed, rated by GPT-4 →");

  const dots = svg
    .append("g")
    .selectAll("circle")
    .data(data)
    .join("circle")
    .attr("class", (d) => `mark scatter-dot fam-${FAMILIES.indexOf(d.family)}`)
    .attr("cx", (d) => x(d.exposure_human))
    .attr("cy", (d) => y(d.exposure_gpt4))
    .attr("r", 0)
    .call(
      addHover,
      (d) =>
        `<strong>${d.occupation}</strong>${d.occupation_group}<br>` +
        `Rated by people: ${fmt(d.exposure_human)}<br>Rated by GPT-4: ${fmt(d.exposure_gpt4)}`,
    );

  legendHighlight("#legend-scatter", "#chart-scatter .scatter-dot", (d) => d.family);

  // Dots pop in from the least to the most exposed occupation
  whenVisible("#chart-scatter", () => {
    dots
      .transition()
      .delay((d) => dur((d.exposure_human + d.exposure_gpt4) * 600))
      .duration(dur(400))
      .attr("r", 4);
  });
}

// ---------- 6. Ridgeline plot: AI job postings across countries, year by year ----------

function kde(kernel, thresholds, values) {
  return thresholds.map((t) => [t, d3.mean(values, (v) => kernel(t - v))]);
}

function epanechnikov(bandwidth) {
  return (v) => (Math.abs((v /= bandwidth)) <= 1 ? (0.75 * (1 - v * v)) / bandwidth : 0);
}

function postingsRidgeline(data) {
  if (!has("#chart-ridgeline")) return;

  const years = Array.from(new Set(data.map((d) => d.year))).sort(d3.ascending);
  const rows = years.map((year) => {
    const points = data.filter((d) => d.year === year && d.share != null);
    return { year, points, median: d3.median(points, (d) => d.share) };
  });

  const width = 900;
  const step = 52;
  const overlap = 2.4;
  const margin = { top: step * overlap + 10, right: 30, bottom: 48, left: 70 };
  const height = margin.top + margin.bottom + step * (years.length - 1);

  const svg = createSvg("#chart-ridgeline", width, height);
  svg.attr("aria-label", "Ridgeline plot of the share of job postings asking for AI skills across countries, 2018 to 2025");

  const x = d3.scaleLinear().domain([0, 5]).range([margin.left, width - margin.right]);
  const yYear = d3
    .scalePoint()
    .domain(years)
    .range([margin.top, height - margin.bottom]);

  const thresholds = d3.range(0, 5.01, 0.05);
  const density = epanechnikov(0.45);
  rows.forEach((r) => (r.curve = kde(density, thresholds, r.points.map((d) => d.share))));
  const maxDensity = d3.max(rows, (r) => d3.max(r.curve, (c) => c[1]));
  const yDensity = d3.scaleLinear().domain([0, maxDensity]).range([0, step * overlap]);

  svg
    .append("g")
    .attr("class", "grid")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(10).tickSize(-(height - margin.bottom - margin.top + step * overlap)).tickFormat(""));

  svg
    .append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(10).tickFormat((d) => `${d}%`));

  svg
    .append("text")
    .attr("class", "axis-label")
    .attr("x", width - margin.right)
    .attr("y", height - 8)
    .attr("text-anchor", "end")
    .text("Share of online job postings asking for at least one AI skill");

  const area = d3
    .area()
    .curve(d3.curveBasis)
    .x((c) => x(c[0]))
    .y0(0)
    .y1((c) => -yDensity(c[1]));

  // Layer 1: the density shapes. Layer 2 (drawn after all shapes): baselines, medians and
  // the country ticks, so a lower ridge never hides the ticks of the year above it.
  const ridgeGroups = (layer) =>
    svg
      .append("g")
      .attr("class", layer)
      .selectAll("g")
      .data(rows)
      .join("g")
      .attr("transform", (r) => `translate(0,${yYear(r.year)})`);

  const ridges = ridgeGroups("ridge-shapes");
  const overlay = ridgeGroups("ridge-overlay");

  overlay
    .append("text")
    .attr("class", "ridge-year")
    .attr("x", margin.left - 12)
    .attr("y", -4)
    .attr("text-anchor", "end")
    .text((r) => r.year);

  const shapes = ridges
    .append("path")
    .attr("class", (r, i) => `ridge-area ridge-${i}`)
    .attr("d", (r) => area(r.curve))
    .style("opacity", 0)
    .attr("transform", "scale(1,0)")
    .on("mouseenter", (event, r) =>
      showTooltip(
        event,
        `<strong>${r.year} · ${r.points.length} countries</strong>Median: ${d3.format(".2f")(r.median)}%<br>` +
          `Range: ${d3.format(".2f")(d3.min(r.points, (d) => d.share))}% to ${d3.format(".2f")(d3.max(r.points, (d) => d.share))}%`,
      ),
    )
    .on("mousemove", moveTooltip)
    .on("mouseleave", hideTooltip);

  overlay
    .append("line")
    .attr("class", "ridge-base")
    .attr("x1", margin.left)
    .attr("x2", width - margin.right);

  // Median marker, a short bar across the baseline
  overlay
    .append("line")
    .attr("class", "ridge-median")
    .attr("x1", (r) => x(r.median))
    .attr("x2", (r) => x(r.median))
    .attr("y1", -14)
    .attr("y2", 10);

  // One tick per country under each ridge, so the real values stay visible
  overlay
    .append("g")
    .selectAll("line")
    .data((r) => r.points)
    .join("line")
    .attr("class", (d) => `mark rug ${d.country === "Italy" ? "rug-it" : ""}`)
    .attr("x1", (d) => x(d.share))
    .attr("x2", (d) => x(d.share))
    .attr("y1", 0)
    .attr("y2", 10)
    .call(addHover, (d) => `<strong>${d.country}, ${d.year}</strong>${d3.format(".2f")(d.share)}% of job postings`);

  // Ridges rise one year after another
  whenVisible("#chart-ridgeline", () => {
    shapes
      .transition()
      .delay((r, i) => dur(i * 140))
      .duration(dur(700))
      .ease(d3.easeCubicOut)
      .style("opacity", 1)
      .attr("transform", "scale(1,1)");
  });
}

// ---------- Load data ----------

const exposureRow = (d) => ({ ...d, exposure_human: +d.exposure_human, exposure_gpt4: +d.exposure_gpt4 });

Promise.all([
  has("#chart-bar") ? load("job_exposure_top15.csv") : Promise.resolve(null),
  has("#chart-stacked") ? load("ilo_exposure_by_country.csv") : Promise.resolve(null),
  has("#chart-waffle") ? load("ilo_exposure_by_sex.csv") : Promise.resolve(null),
  has("#chart-line") ? load("eurostat_ai_adoption_by_year.csv") : Promise.resolve(null),
  has("#chart-scatter") ? d3.csv(`${DATA_ROOT}/occupation_gpt_exposure.csv`, exposureRow) : Promise.resolve(null),
  has("#chart-ridgeline") ? load("owid_ai_job_postings.csv") : Promise.resolve(null),
]).then(([jobs, byCountry, bySex, adoption, occupations, postings]) => {
  if (jobs) barChart(jobs);
  if (byCountry) stackedBarChart(byCountry);
  if (bySex) waffleChart(bySex);
  if (adoption) adoptionLineChart(adoption);
  if (occupations) exposureScatter(occupations);
  if (postings) postingsRidgeline(postings);
});
