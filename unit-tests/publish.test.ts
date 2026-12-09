import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { finishPart, publish, stageFile, type PartName } from '../courses/staging';
import { termKey, termLabel } from '../src/lib/catalog-term';

/** Live files hold the previous complete snapshot; each test stages a new run. */
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'publish-'));
  const staging = join(dir, '.staging');
  const live = {
    ics: join(dir, 'generated-ics-courses.ts'),
    gened: join(dir, 'generated-gened-courses.ts'),
    requirements: join(dir, 'gened-index.json'),
  } satisfies Record<PartName, string>;
  for (const path of Object.values(live)) writeFileSync(path, 'previous complete snapshot');
  const stage = (part: PartName, term: string, rows = 5) => {
    stageFile(live[part], `new ${part} ${term}`);
    finishPart({ part, term, syncedAt: '2026-12-08T00:00:00.000Z', rows, files: [live[part]] }, staging);
  };
  const liveContents = () => Object.values(live).map((path) => readFileSync(path, 'utf8'));
  return { staging, live, stage, liveContents };
}

describe('courses/publish.ts', () => {
  it('promotes a complete same-term refresh', () => {
    const { staging, live, stage } = fixture();
    stage('ics', '202730');
    stage('gened', '202730');
    stage('requirements', '202730');
    const result = publish(staging);
    expect(result.ok).toBe(true);
    expect(readFileSync(live.gened, 'utf8')).toBe('new gened 202730');
    expect(existsSync(`${live.ics}.next`)).toBe(false);
  });

  it('keeps the previous snapshot when GenEd failed (no marker)', () => {
    const { staging, stage, liveContents } = fixture();
    stage('ics', '202730');
    stage('requirements', '202730');
    const result = publish(staging);
    expect(result.ok).toBe(false);
    expect(result.ok || result.errors.join()).toContain('gened: no complete run staged');
    expect(liveContents().every((text) => text === 'previous complete snapshot')).toBe(true);
  });

  it('rejects mixed terms', () => {
    const { staging, stage, liveContents } = fixture();
    stage('ics', '202810');
    stage('gened', '202730');
    stage('requirements', '202730');
    const result = publish(staging);
    expect(result.ok || result.errors.join()).toContain('mixed terms');
    expect(liveContents().every((text) => text === 'previous complete snapshot')).toBe(true);
  });

  it('rejects empty parts and unsupported terms', () => {
    const empty = fixture();
    empty.stage('ics', '202730', 0);
    empty.stage('gened', '202730');
    empty.stage('requirements', '202730');
    expect(publish(empty.staging).ok).toBe(false);

    const summer = fixture();
    for (const part of ['ics', 'gened', 'requirements'] as const) summer.stage(part, '202740');
    const result = publish(summer.staging);
    expect(result.ok || result.errors.join()).toContain('Unsupported Banner term code "202740"');
  });
});

describe('catalog term labels', () => {
  it('maps Banner codes to the saved-schedule label', () => {
    expect(termLabel('202730')).toBe('Spring 2027');
    expect(termLabel('202710')).toBe('Fall 2026');
    expect(termKey(termLabel('202730'))).toBe('spring-2027');
  });

  it('rejects unsupported codes', () => {
    expect(() => termLabel('202740')).toThrow(/Unsupported/);
    expect(() => termLabel('spring')).toThrow(/Unsupported/);
  });
});
