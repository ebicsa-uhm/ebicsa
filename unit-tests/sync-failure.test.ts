import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Failed-refresh fixture: runs courses/sync.ts against a stub Banner API.
 * Scenario: a valid snapshot is written, then a second run where the MATH
 * (related-courses) subject fails must exit nonzero and leave every
 * previously written file byte-identical.
 */

const TERM = '209901';
let server: Server;
let baseUrl: string;
let failMath = false;

const ICS_COURSE = {
  ssbsectCrn1: '90001',
  ssbsectSeqNumb1: '001',
  ssbsectSubjCode1: 'ICS',
  ssbsectCrseNumb1: '3110',
  title: 'Intro to Programming',
  creditHrLow: 3,
  cstaCode: 'A',
};
const MATH_COURSE = {
  ssbsectCrn1: '90002',
  ssbsectSeqNumb1: '001',
  ssbsectSubjCode1: 'MATH',
  ssbsectCrseNumb1: '2150',
  title: 'Calculus I',
  creditHrLow: 4,
  cstaCode: 'A',
};

function rowsFor(path: string, subject: string): unknown[] {
  const course = subject === 'MATH' ? MATH_COURSE : ICS_COURSE;
  const crn = subject === 'MATH' ? '90002' : '90001';
  switch (path) {
    case '/courses':
      return subject === 'ECE' ? [] : [course];
    case '/meetings':
      return [
        {
          ssbsectCrn: crn,
          wedDay: 'Y',
          beginTime: '0930',
          endTime: '1045',
          bldgCode: subject === 'MATH' ? 'ONLINE' : 'POST',
          roomCode: subject === 'MATH' ? 'SYNC' : '318A',
        },
      ];
    case '/section-counts':
      return [{ crn, seatsAvail: 7, waitAvail: 0, enrl: 18, maxEnrl: 25 }];
    case '/base-section':
      return [{ ssbsectCrn: crn, spridenFirstName: 'Test', spridenLastName: 'Instructor' }];
    case '/section-desc':
    case '/section-notes':
      return [];
    case '/course-desc':
      return [
        {
          subjCode: subject,
          crseNumb: subject === 'MATH' ? '2150' : '3110',
          textNarrative: 'Pre: 111 (C)',
        },
      ];
    case '/course-grading':
      return [{ ssbsectCrn: crn, desc: 'Letter' }];
    case '/section-attrib':
      return [];
    default:
      return [];
  }
}

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url ?? '', 'http://localhost');
    const subject = url.searchParams.get('subjectCode') ?? '';
    if (failMath && subject === 'MATH') {
      res.writeHead(500).end('boom');
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(rowsFor(url.pathname.replace(/^\/api/, ''), subject)));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (typeof address === 'object' && address) baseUrl = `http://127.0.0.1:${address.port}/api`;
});

afterAll(() => server.close());

function runSync(outDir: string): Promise<{
  status: number | null;
  stdout: string;
  stderr: string;
  generatedFile: string;
}> {
  const generatedFile = join(outDir, 'generated-ics-courses.ts');
  // Async spawn (not spawnSync): the fixture HTTP server lives in this same
  // process, so blocking the event loop would deadlock the sync's requests.
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        join(process.cwd(), 'node_modules/tsx/dist/cli.mjs'),
        join(process.cwd(), 'courses/sync.ts'),
        TERM,
        'ICS',
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          BANNER_API_BASE: baseUrl,
          SYNC_GENERATED_FILE: generatedFile,
          SYNC_PATHWAYS_DIR: outDir,
        },
      },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`sync timed out\n${stdout}\n${stderr}`));
    }, 100_000);
    child.on('error', reject);
    child.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr, generatedFile });
    });
  });
}

const hash = (path: string) =>
  createHash('sha256').update(readFileSync(path)).digest('hex');

describe('courses/sync.ts failed-refresh safety', () => {
  it('keeps the last good files when a subject fails', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'sync-fixture-'));

    // 1. Successful run writes a valid snapshot.
    failMath = false;
    const first = await runSync(outDir);
    expect(first.status, first.stderr + first.stdout).toBe(0);
    expect(existsSync(first.generatedFile)).toBe(true);
    const generatedHash = hash(first.generatedFile);
    expect(readFileSync(first.generatedFile, 'utf8')).toContain('ICS 311');
    // Pathway catalogs are written for every pathway.
    const pathwayDir = join(outDir, 'ba-ics');
    expect(existsSync(join(pathwayDir, 'catalog.json'))).toBe(true);
    const catalogHash = hash(join(pathwayDir, 'catalog.json'));

    // 2. Second run with the related MATH subject failing must abort.
    failMath = true;
    const second = await runSync(outDir);
    expect(second.status).not.toBe(0);
    expect(second.stderr + second.stdout).toContain('ABORTED');

    // 3. Every previously written file survives byte-identical.
    expect(hash(first.generatedFile)).toBe(generatedHash);
    expect(hash(join(pathwayDir, 'catalog.json'))).toBe(catalogHash);
  });
});
