import { describe, expect, it } from 'vitest';
import { buildCatalog } from '../src/lib/catalog';
import { parseCsv, toCsv, type CsvRow } from '../src/lib/catalog-csv';
import { seatStatus } from '../src/lib/seat-status';
import { allCourses, CATALOG_TERM } from '../src/data/courseCatalog';
import { sectionStatus } from '../src/data/icsCourses';
import { termLabel } from '../src/lib/catalog-term';
import { ICS_COURSE_TERM } from '../src/lib/schedule-builder';

const catalog = buildCatalog();

describe('catalog term', () => {
  // Saved schedules store plannedTerm from ICS_COURSE_TERM (schedule-builder.ts).
  // Until that constant is derived from the catalog, fail CI on a mismatch.
  it('matches the term label used when saving schedules', () => {
    expect(ICS_COURSE_TERM).toBe(termLabel(CATALOG_TERM));
  });
});

describe('seat status rule', () => {
  it('applies closed / unknown / open / waitlist / full in order', () => {
    expect(seatStatus({ closed: true, seatsOpen: 5 })).toBe('Closed');
    expect(seatStatus({ seatsOpen: null, waitlistOpen: 3 })).toBe('Unknown');
    expect(seatStatus({})).toBe('Unknown');
    expect(seatStatus({ seatsOpen: 1, waitlistOpen: 0 })).toBe('Open');
    expect(seatStatus({ seatsOpen: 0, waitlistOpen: 2 })).toBe('Waitlist');
    expect(seatStatus({ seatsOpen: 0, waitlistOpen: 0 })).toBe('Full');
  });

  it('gives the browser and the export the same status for every section', () => {
    const exported = new Map(catalog.sections.map((s) => [s.crn, s]));
    for (const entry of allCourses.filter((c) => c.crn)) {
      const section = exported.get(entry.crn!)!;
      expect(section.status, entry.crn).toBe(sectionStatus(entry));
      expect(section.seatsOpen).toBe(entry.seatsOpen ?? null);
      expect(section.waitlistOpen).toBe(entry.waitlistOpen ?? null);
    }
  });
});

describe('source data preservation', () => {
  it('keeps course-level attributes only when every section agrees', () => {
    for (const course of catalog.courses) {
      const sections = catalog.sections.filter((s) => s.courseCode === course.code);
      if (course.attributes === null || sections.length === 0) continue;
      for (const section of sections) expect(section.attributes, section.crn).toBe(course.attributes);
    }
  });

  it('never rewrites level ranges into invented course codes', () => {
    const invented = allCourses.filter((c) =>
      /\b[A-Z]{2,5} \d{3}-(?:level|\s)/.test(c.prerequisites ?? ''),
    );
    expect(invented.map((c) => `${c.code}: ${c.prerequisites}`)).toEqual([]);
  });

  it('round-trips CRN 51654 attribute codes through the CSV export', () => {
    const rows = parseCsv(toCsv(catalog.sections as unknown as CsvRow[]));
    const row = rows.find((r) => r.crn === '51654');
    expect(row).toBeDefined();
    expect(JSON.parse(row!.attrCodes)).toEqual(['ETH', 'OC', 'WI']);
    expect(row!.attributes).toBe('Contemporary Ethical Issues, Oral Communication, Writing Intensive');
  });

  it('round-trips quotes, commas, and newlines', () => {
    const rows: CsvRow[] = [{ a: 'x, "y"\nz', b: ['P', 'Q'], c: null }];
    expect(parseCsv(toCsv(rows))).toEqual([{ a: 'x, "y"\nz', b: '["P","Q"]', c: '' }]);
  });
});
