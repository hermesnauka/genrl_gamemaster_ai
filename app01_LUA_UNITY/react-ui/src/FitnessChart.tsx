import type { GenerationRow } from "./types";

interface FitnessChartProps {
  data: GenerationRow[];
}

const WIDTH = 720;
const HEIGHT = 280;
const PAD_LEFT = 56;
const PAD_RIGHT = 20;
const PAD_TOP = 20;
const PAD_BOTTOM = 36;

function buildPath(
  values: number[],
  xForIndex: (i: number) => number,
  yForValue: (v: number) => number
): string {
  return values
    .map((v, i) => `${i === 0 ? "M" : "L"} ${xForIndex(i)} ${yForValue(v)}`)
    .join(" ");
}

/**
 * Small, dependency-free SVG line chart for best/avg fitness per generation.
 * Kept hand-rolled rather than pulling in a charting library, to keep the
 * dashboard lean per the contract's "your call" note on chart approach.
 */
export function FitnessChart({ data }: FitnessChartProps) {
  const plotWidth = WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;

  if (data.length === 0) {
    return (
      <div className="chart-empty" role="img" aria-label="No fitness data yet">
        Awaiting first generation results...
      </div>
    );
  }

  const bestValues = data.map((d) => d.bestFitness);
  const avgValues = data.map((d) => d.avgFitness);
  const allValues = [...bestValues, ...avgValues];
  const maxValue = Math.max(...allValues, 1);
  const minValue = Math.min(...allValues, 0);
  const valueRange = maxValue - minValue || 1;

  const xForIndex = (i: number) =>
    PAD_LEFT +
    (data.length === 1 ? 0 : (i / (data.length - 1)) * plotWidth);
  const yForValue = (v: number) =>
    PAD_TOP + plotHeight - ((v - minValue) / valueRange) * plotHeight;

  const bestPath = buildPath(bestValues, xForIndex, yForValue);
  const avgPath = buildPath(avgValues, xForIndex, yForValue);

  const gridLines = 4;
  const gridYs = Array.from({ length: gridLines + 1 }, (_, i) => {
    const value = minValue + (valueRange * i) / gridLines;
    return { y: yForValue(value), value };
  });

  return (
    <svg
      className="fitness-chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label="Fitness convergence chart"
    >
      {gridYs.map(({ y, value }) => (
        <g key={y}>
          <line
            x1={PAD_LEFT}
            y1={y}
            x2={WIDTH - PAD_RIGHT}
            y2={y}
            className="chart-gridline"
          />
          <text x={PAD_LEFT - 8} y={y + 4} className="chart-axis-label" textAnchor="end">
            {value.toFixed(0)}
          </text>
        </g>
      ))}

      <line
        x1={PAD_LEFT}
        y1={PAD_TOP}
        x2={PAD_LEFT}
        y2={HEIGHT - PAD_BOTTOM}
        className="chart-axis"
      />
      <line
        x1={PAD_LEFT}
        y1={HEIGHT - PAD_BOTTOM}
        x2={WIDTH - PAD_RIGHT}
        y2={HEIGHT - PAD_BOTTOM}
        className="chart-axis"
      />

      <path d={avgPath} className="chart-line chart-line-avg" fill="none" />
      <path d={bestPath} className="chart-line chart-line-best" fill="none" />

      {data.map((d, i) => (
        <circle
          key={`best-${d.generation}`}
          cx={xForIndex(i)}
          cy={yForValue(d.bestFitness)}
          r={3}
          className="chart-point chart-point-best"
        />
      ))}

      <text
        x={(WIDTH + PAD_LEFT - PAD_RIGHT) / 2}
        y={HEIGHT - 6}
        textAnchor="middle"
        className="chart-axis-label"
      >
        Generation
      </text>
    </svg>
  );
}
