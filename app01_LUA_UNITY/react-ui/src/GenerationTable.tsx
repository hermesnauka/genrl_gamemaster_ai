import type { GenerationRow } from "./types";

interface GenerationTableProps {
  rows: GenerationRow[];
}

export function GenerationTable({ rows }: GenerationTableProps) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Generation</th>
            <th>Best Fitness</th>
            <th>Avg Fitness</th>
            <th>Mutation Rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={4} className="table-empty">
                No generations recorded yet.
              </td>
            </tr>
          ) : (
            [...rows]
              .reverse()
              .map((row) => (
                <tr key={row.generation}>
                  <td>{row.generation}</td>
                  <td>{row.bestFitness.toFixed(2)}</td>
                  <td>{row.avgFitness.toFixed(2)}</td>
                  <td>
                    {row.mutationRate === null
                      ? "-"
                      : row.mutationRate.toFixed(3)}
                  </td>
                </tr>
              ))
          )}
        </tbody>
      </table>
    </div>
  );
}
