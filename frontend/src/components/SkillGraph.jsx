import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

/**
 * Fetches /portfolio/{studentId}/skill-graph, pivots into cumulative
 * per-category series across semesters, and draws them as three ink-toned
 * lines against a ledger-lined background — a "growth ledger" rather than
 * a generic dashboard chart. Category colors:
 *   technical  -> gold   #B08D2B
 *   leadership -> ink    #1B2A22
 *   community  -> green  #2F6E4E
 */

const API_BASE = "http://localhost:8000";
const CATEGORY_COLOR = {
  technical: "#B08D2B",
  leadership: "#1B2A22",
  community: "#2F6E4E",
};

export default function SkillGraph({ studentId }) {
  const svgRef = useRef(null);
  const [raw, setRaw] = useState([]);

  useEffect(() => {
    fetch(`${API_BASE}/portfolio/${studentId}/skill-graph`)
      .then((r) => r.json())
      .then(setRaw);
  }, [studentId]);

  useEffect(() => {
    if (!raw.length) return;

    const semesters = Array.from(new Set(raw.map((d) => d.semester))).sort();
    const categories = ["technical", "leadership", "community"];

    // Build cumulative series per category across semesters
    const series = categories.map((category) => {
      let running = 0;
      const points = semesters.map((semester) => {
        const match = raw.find((d) => d.semester === semester && d.category === category);
        running += match ? match.count : 0;
        return { semester, value: running };
      });
      return { category, points };
    });

    const width = 640;
    const height = 340;
    const margin = { top: 20, right: 30, bottom: 40, left: 40 };

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    svg.attr("viewBox", `0 0 ${width} ${height}`);

    const x = d3
      .scalePoint()
      .domain(semesters)
      .range([margin.left, width - margin.right])
      .padding(0.5);

    const maxY = d3.max(series, (s) => d3.max(s.points, (p) => p.value)) || 1;
    const y = d3
      .scaleLinear()
      .domain([0, maxY])
      .nice()
      .range([height - margin.bottom, margin.top]);

    // Ledger-style horizontal rules
    svg
      .append("g")
      .selectAll("line")
      .data(y.ticks(5))
      .join("line")
      .attr("x1", margin.left)
      .attr("x2", width - margin.right)
      .attr("y1", (d) => y(d))
      .attr("y2", (d) => y(d))
      .attr("stroke", "#D8DCD2")
      .attr("stroke-width", 1);

    // Axes
    svg
      .append("g")
      .attr("transform", `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x))
      .call((g) => g.select(".domain").attr("stroke", "#8B9184"))
      .selectAll("text")
      .attr("fill", "#5B6259")
      .style("font-family", "monospace")
      .style("font-size", "11px");

    svg
      .append("g")
      .attr("transform", `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(5))
      .call((g) => g.select(".domain").remove())
      .selectAll("text")
      .attr("fill", "#5B6259")
      .style("font-family", "monospace")
      .style("font-size", "11px");

    const line = d3
      .line()
      .x((d) => x(d.semester))
      .y((d) => y(d.value))
      .curve(d3.curveMonotoneX);

    series.forEach((s) => {
      const path = svg
        .append("path")
        .datum(s.points)
        .attr("fill", "none")
        .attr("stroke", CATEGORY_COLOR[s.category])
        .attr("stroke-width", 2.5)
        .attr("d", line);

      const totalLength = path.node().getTotalLength();
      path
        .attr("stroke-dasharray", `${totalLength} ${totalLength}`)
        .attr("stroke-dashoffset", totalLength)
        .transition()
        .duration(900)
        .ease(d3.easeCubicOut)
        .attr("stroke-dashoffset", 0);

      svg
        .selectAll(`.dot-${s.category}`)
        .data(s.points)
        .join("circle")
        .attr("class", `dot-${s.category}`)
        .attr("cx", (d) => x(d.semester))
        .attr("cy", (d) => y(d.value))
        .attr("r", 3.5)
        .attr("fill", "#ECEEE9")
        .attr("stroke", CATEGORY_COLOR[s.category])
        .attr("stroke-width", 2);
    });
  }, [raw]);

  return (
    <div className="bg-white rounded-sm p-6" style={{ border: "1px solid #D8DCD2" }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif text-lg" style={{ color: "#1B2A22" }}>
          Growth by Category
        </h3>
        <div className="flex gap-4 text-xs font-mono">
          {Object.entries(CATEGORY_COLOR).map(([cat, color]) => (
            <span key={cat} className="flex items-center gap-1.5" style={{ color: "#5B6259" }}>
              <span
                className="inline-block w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: color }}
              />
              {cat}
            </span>
          ))}
        </div>
      </div>
      <svg ref={svgRef} className="w-full h-auto" />
      {!raw.length && (
        <p className="text-sm text-center py-12" style={{ color: "#8B9184" }}>
          No verified contributions yet — approved entries will plot here by semester.
        </p>
      )}
    </div>
  );
}
