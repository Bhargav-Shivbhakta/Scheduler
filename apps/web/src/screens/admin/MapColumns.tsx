import { useEffect, useState } from 'react';
import type { ImportKind } from '../../api/types';
import { fmt, S } from '../../copy';
import { buildMapping, columnLetter, FIELDS, headerCells } from './import-model';

const LABELS = S.admin.import.fields as Readonly<Record<string, string>>;

/** The first line of a CSV file, read here in the browser; it is shown, never stored or sent. */
function useHeaders(file: File | undefined): readonly string[] | undefined {
  const [cells, setCells] = useState<readonly string[] | undefined>(undefined);
  useEffect(() => {
    setCells(undefined);
    if (file === undefined || !file.name.toLowerCase().endsWith('.csv')) return;
    let live = true;
    void file
      .slice(0, 8192)
      .text()
      .then((text) => live && setCells(headerCells(text)));
    return () => {
      live = false;
    };
  }, [file]);
  return cells;
}

/** A9: which field each column holds. Only the letter and the chosen field go to the server. */
export function MapColumns(props: {
  readonly kind: ImportKind;
  readonly file: File | undefined;
  readonly chosen: Readonly<Record<string, string>>;
  readonly onChange: (mapping: Record<string, string>) => void;
}) {
  const headers = useHeaders(props.file);
  if (props.file === undefined) return null;
  if (headers === undefined) return <p className="app-muted">{S.admin.import.mapXlsx}</p>;
  return (
    <fieldset className="app-fieldset">
      <legend>{S.admin.import.mapping}</legend>
      <p className="app-muted">{S.admin.import.mapHelp}</p>
      {headers.map((header, n) => {
        const column = columnLetter(n);
        return (
          <label key={column} className="app-field">
            <span>{fmt(S.admin.import.mapColumn, { column, header })}</span>
            <select
              value={props.chosen[column] ?? ''}
              onChange={(e) =>
                props.onChange(buildMapping({ ...props.chosen, [column]: e.target.value }))
              }
            >
              <option value="">{S.admin.import.mapAuto}</option>
              {FIELDS[props.kind].map((f) => (
                <option key={f} value={f}>
                  {LABELS[f] ?? f}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </fieldset>
  );
}
