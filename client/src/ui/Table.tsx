/* eslint-disable jsx-a11y/no-redundant-roles, jsx-a11y/no-interactive-element-to-noninteractive-role --
   Phones change `display`, which removes table semantics in some browsers, so the roles are explicit. */
import type { ReactNode } from 'react';

interface TableProps<Row> {
  caption: string;
  columns: readonly { key: string; header: string; cell: (row: Row) => ReactNode }[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
}

/** A real table from 768px. On phones each row becomes a labelled stack. */
export function Table<Row>({ caption, columns, rows, rowKey }: TableProps<Row>) {
  return (
    <table role="table" className="w-full text-left text-label max-md:block">
      <caption className="mb-2 text-left font-semibold max-md:block">{caption}</caption>
      <thead role="rowgroup" className="max-md:sr-only">
        <tr role="row">
          {columns.map((column) => (
            <th
              key={column.key}
              role="columnheader"
              scope="col"
              className="border-b border-line p-3 text-muted"
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="max-md:grid max-md:gap-3">
        {rows.map((row) => (
          <tr
            key={rowKey(row)}
            role="row"
            className="max-md:grid max-md:gap-2 max-md:rounded-control max-md:border max-md:border-line max-md:p-3"
          >
            {columns.map((column) => (
              <td
                key={column.key}
                role="cell"
                className="max-md:flex max-md:justify-between max-md:gap-4 md:border-b md:border-line md:p-3"
              >
                <span aria-hidden="true" className="text-muted md:hidden">
                  {column.header}
                </span>
                <span>{column.cell(row)}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
