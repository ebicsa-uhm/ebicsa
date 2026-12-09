/**
 * Staging for catalog refreshes. Each sync script writes its outputs next to
 * the live files as `<file>.next` and, only after its own validation passes,
 * records a part marker in courses/.staging/<part>.json. courses/publish.ts
 * then promotes every staged file at once — but only when all required parts
 * are present, share one supported term, and returned rows. A failed or
 * partial refresh therefore never replaces the last complete snapshot.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { termLabel } from '../src/lib/catalog-term';

/** ics = courses/sync.ts, gened = courses/sync-gened.ts, requirements = courses/gened.ts */
export type PartName = 'ics' | 'gened' | 'requirements';
export const REQUIRED_PARTS: PartName[] = ['ics', 'gened', 'requirements'];

export type PartMarker = {
  part: PartName;
  term: string;
  syncedAt: string;
  /** Rows that make the part meaningful (ICS-subject sections for `ics`). */
  rows: number;
  /** Live paths whose `<path>.next` staged copy this part produced. */
  files: string[];
};

export const STAGING_DIR = process.env.SYNC_STAGING_DIR ?? join(process.cwd(), 'courses', '.staging');

const markerPath = (dir: string, part: PartName) => join(dir, `${part}.json`);
export const stagedPath = (target: string) => `${target}.next`;

/** Call when a sync starts: a run that later aborts leaves no marker, so
 *  publish refuses instead of mixing in an older staged run. */
export function beginPart(part: PartName, dir = STAGING_DIR) {
  rmSync(markerPath(dir, part), { force: true });
}

export function stageFile(target: string, content: string): string {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(stagedPath(target), content);
  return target;
}

export function finishPart(marker: PartMarker, dir = STAGING_DIR) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(markerPath(dir, marker.part), `${JSON.stringify(marker, null, 2)}\n`);
}

function readMarker(dir: string, part: PartName): PartMarker | undefined {
  const path = markerPath(dir, part);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as PartMarker) : undefined;
}

export function validateParts(
  markers: Partial<Record<PartName, PartMarker>>,
  required: PartName[] = REQUIRED_PARTS,
): string[] {
  const errors: string[] = [];
  for (const part of required) {
    const marker = markers[part];
    if (!marker) {
      errors.push(`${part}: no complete run staged (sync failed or was not run)`);
      continue;
    }
    if (marker.rows <= 0) errors.push(`${part}: staged run returned no rows`);
    for (const file of marker.files) {
      if (!existsSync(stagedPath(file))) errors.push(`${part}: missing staged file ${stagedPath(file)}`);
    }
  }
  const terms = [...new Set(required.flatMap((part) => markers[part]?.term ?? []))];
  if (terms.length > 1) {
    errors.push(`mixed terms staged: ${required.map((p) => `${p}=${markers[p]?.term ?? '-'}`).join(', ')}`);
  }
  for (const term of terms) {
    try {
      termLabel(term);
    } catch (err) {
      errors.push((err as Error).message);
    }
  }
  return errors;
}

/** Promotes all staged files when the staged parts form one complete term. */
export function publish(dir = STAGING_DIR, required: PartName[] = REQUIRED_PARTS) {
  const markers = Object.fromEntries(
    required.flatMap((part) => {
      const marker = readMarker(dir, part);
      return marker ? [[part, marker]] : [];
    }),
  ) as Partial<Record<PartName, PartMarker>>;
  const errors = validateParts(markers, required);
  if (errors.length) return { ok: false as const, errors };

  const files = required.flatMap((part) => markers[part]!.files);
  for (const file of files) renameSync(stagedPath(file), file);
  for (const part of required) rmSync(markerPath(dir, part), { force: true });
  return { ok: true as const, term: markers[required[0]]!.term, files };
}
