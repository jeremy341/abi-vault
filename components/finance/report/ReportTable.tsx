import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

type ColumnLayout = {
  label: string;
  slot?: "title" | "amount" | "secondary" | "status";
  numeric?: boolean;
  showLabel?: boolean;
};

type Column<Row> = ColumnLayout & { read: (row: Row) => ReactNode };
type Cell = ColumnLayout & { value: ReactNode };

function PhoneRow({ cells }: { cells: Cell[] }) {
  const title = cells.find((cell) => cell.slot === "title");
  const amount = cells.find((cell) => cell.slot === "amount");
  const secondary = cells.find((cell) => cell.slot === "secondary");
  const status = cells.find((cell) => cell.slot === "status");
  const details = cells.filter((cell) => !cell.slot);
  const summary = (
    <span className="kassenbericht__row-summary">
      <strong className="kassenbericht__row-title">{title?.value}</strong>
      {amount ? (
        <span className="kassenbericht__row-amount">
          {amount.showLabel ? <span>{amount.label}</span> : null}
          <strong>{amount.value}</strong>
        </span>
      ) : null}
      {secondary ? (
        <span className="kassenbericht__row-secondary">
          {secondary.showLabel ? <>{secondary.label} </> : null}{secondary.value}
        </span>
      ) : null}
      {status ? <span className="kassenbericht__row-status">{status.value}</span> : null}
    </span>
  );

  return (
    <li>
      {details.length ? (
        <details>
          <summary>
            {summary}
            <span className="kassenbericht__row-toggle">
              <span className="kassenbericht__row-toggle-closed">Details anzeigen</span>
              <span className="kassenbericht__row-toggle-open">Details ausblenden</span>
              <ChevronDown aria-hidden="true" size={16} />
            </span>
          </summary>
          <dl className="kassenbericht__row-details">
            {details.map((cell) => (
              <div key={cell.label}>
                <dt>{cell.label}</dt>
                <dd data-numeric={cell.numeric || undefined}>{cell.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : summary}
    </li>
  );
}

export function ReportTable<Row>({
  name,
  caption,
  columns,
  rows,
  rowKey,
}: {
  name: "register" | "category" | "bookings" | "counts";
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
}) {
  const entries = rows.map((row) => ({
    key: rowKey(row),
    cells: columns.map(({ read, ...column }) => ({ ...column, value: read(row) })),
  }));

  return (
    <>
      <div className="kassenbericht__table-wrap">
        <table className={`kassenbericht__table kassenbericht__${name}-table`}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>{columns.map((column) => <th key={column.label} scope="col" data-align={column.numeric ? "end" : undefined}>{column.label}</th>)}</tr>
          </thead>
          <tbody>
            {entries.map(({ key, cells }) => (
              <tr key={key}>
                {cells.map((cell) => cell.slot === "title" ? (
                  <th key={cell.label} scope="row">{cell.value}</th>
                ) : (
                  <td key={cell.label} data-align={cell.numeric ? "end" : undefined}>{cell.value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="kassenbericht__rows" role="list" aria-label={caption}>
        {entries.map(({ key, cells }) => <PhoneRow key={key} cells={cells} />)}
      </ul>
    </>
  );
}

