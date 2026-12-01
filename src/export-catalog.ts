import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCatalog } from './lib/catalog';

/**
 * Exports the normalized catalog to data/*.json and data/csv/*.csv.
 * Run with:  npx tsx src/export-catalog.ts
 *
 * JSON is the canonical artifact; the CSVs map 1:1 to the Prisma tables so the
 * same catalog can be loaded into any database (e.g. Oracle via SQLcl LOAD or
 * SQL Developer, Postgres via \copy) without Prisma. Cross-entity links are
 * natural keys: sections.courseCode -> courses.code,
 * meetings.crn -> sections.crn, and all pathway files use pathway.key.
 */

const outDir = join(process.cwd(), 'data');
const csvDir = join(outDir, 'csv');

type Row = Record<string, string | number | boolean | null>;

function toCsv(rows: Row[]): string {
  if (rows.length === 0) return '';
  const columns = Object.keys(rows[0]);
  const escape = (value: Row[string]) => {
    const text = value === null ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [
    columns.join(','),
    ...rows.map((row) => columns.map((column) => escape(row[column])).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

function main() {
  const catalog = buildCatalog();

  const entities = {
    courses: catalog.courses,
    sections: catalog.sections,
    meetings: catalog.meetings,
    pathways: catalog.pathways,
    'pathway-courses': catalog.pathwayCourses,
    'requirement-groups': catalog.requirementGroups,
    'requirement-courses': catalog.requirementCourses,
  };

  mkdirSync(csvDir, { recursive: true });

  for (const [name, rows] of Object.entries(entities)) {
    writeFileSync(join(outDir, `${name}.json`), `${JSON.stringify(rows, null, 2)}\n`);
    writeFileSync(join(csvDir, `${name}.csv`), toCsv(rows as Row[]));
    console.log(`  ${name}: ${rows.length} rows`);
  }

  console.log(`Wrote catalog export to ${outDir}`);
}

main();
