/**
 * CSV encoding for the data/csv/* exports. Arrays (e.g. sections.attrCodes)
 * are written as JSON — the same encoding the Section.attrCodes database
 * column uses — so ["ETH","OC","WI"] round-trips exactly through CSV and DB.
 */
export type CsvValue = string | number | boolean | null | string[];
export type CsvRow = Record<string, CsvValue>;

export function toCsv(rows: CsvRow[]): string {
  if (rows.length === 0) return '';
  const columns = Object.keys(rows[0]);
  const escape = (value: CsvValue) => {
    const text = value === null ? '' : Array.isArray(value) ? JSON.stringify(value) : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [
    columns.join(','),
    ...rows.map((row) => columns.map((column) => escape(row[column])).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

/** Minimal RFC 4180 reader for the files toCsv writes (all values as text). */
export function parseCsv(text: string): Record<string, string>[] {
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      record.push(field);
      field = '';
    } else if (ch === '\n') {
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field || record.length) records.push([...record, field]);
  const [header = [], ...body] = records;
  return body.map((values) => Object.fromEntries(header.map((column, i) => [column, values[i] ?? ''])));
}
