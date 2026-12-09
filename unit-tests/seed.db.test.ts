import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildCatalog } from '../src/lib/catalog';
import { parseCsv, toCsv, type CsvRow } from '../src/lib/catalog-csv';
import { LEGACY_UNSCOPED_TERM, seedCatalog } from '../src/lib/db/seed-catalog';

/**
 * Seed/upgrade tests against real Postgres. Each run migrates two throwaway
 * schemas (an "upgrade" database that starts in the pre-term-scoping state
 * with a saved schedule, and a fresh install) and drops them afterwards, so
 * the dev / Playwright data in the default schema is never touched.
 * Skipped when DATABASE_URL isn't set.
 */
const BASE_URL = process.env.DATABASE_URL;
const suffix = `${process.pid}_${Date.now()}`;
const UPGRADE = `seed_upgrade_${suffix}`;
const FRESH = `seed_fresh_${suffix}`;
const catalog = buildCatalog();
const silent = () => {};
const clients: PrismaClient[] = [];

function migrate(schema: string) {
  const url = new URL(BASE_URL!);
  url.searchParams.set('schema', schema);
  const result = spawnSync(
    process.execPath,
    [join(process.cwd(), 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
    { env: { ...process.env, DATABASE_URL: url.toString() }, encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error(`migrate deploy failed: ${result.stderr}${result.stdout}`);
}

function client(schema: string) {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: BASE_URL! }, { schema }) });
  clients.push(prisma);
  return prisma;
}

/** Current offerings: every active section with its meetings + all course codes. */
async function offerings(prisma: PrismaClient) {
  const sections = await prisma.section.findMany({
    where: { active: true },
    orderBy: [{ term: 'asc' }, { crn: 'asc' }],
    select: {
      crn: true, term: true, number: true, participation: true, instructor: true,
      closed: true, notes: true, attributes: true, attrCodes: true, gradeMode: true,
      seatsOpen: true, waitlistOpen: true,
      course: { select: { code: true } },
      meetings: {
        orderBy: [{ days: 'asc' }, { date: 'asc' }, { startMin: 'asc' }, { location: 'asc' }],
        select: { days: true, startMin: true, endMin: true, location: true, online: true, date: true },
      },
    },
  });
  const courses = (await prisma.course.findMany({ select: { code: true }, orderBy: { code: 'asc' } }))
    .map((course) => course.code);
  return { sections, courses };
}

const describeDb = BASE_URL ? describe : describe.skip;

describeDb('catalog seed (Postgres)', () => {
  let upgrade: PrismaClient;
  let fresh: PrismaClient;
  let savedId: number;
  const current = catalog.sections.find((s) => s.courseCode === 'ICS 101')!;
  const duplicated = catalog.sections.find((s) => s.courseCode === 'ICS 311')!;

  beforeAll(async () => {
    migrate(UPGRADE);
    migrate(FRESH);
    upgrade = client(UPGRADE);
    fresh = client(FRESH);

    // Pre-term-scoping state: sections with term '' and a saved schedule that
    // points at them — one CRN still offered, one that disappeared (ICS 499),
    // and one CRN that an earlier post-migration seed already duplicated as
    // a scoped row.
    const user = await upgrade.user.create({ data: { email: 'legacy@test.local', password: 'x' } });
    const ics101 = await upgrade.course.create({
      data: { code: 'ICS 101', subject: 'ICS', number: '101', title: 'Old title', credits: '3' },
    });
    const ics311 = await upgrade.course.create({
      data: { code: 'ICS 311', subject: 'ICS', number: '311', title: 'Old title', credits: '3' },
    });
    const ics499 = await upgrade.course.create({
      data: { code: 'ICS 499', subject: 'ICS', number: '499', title: 'Old title', credits: 'V' },
    });
    const legacyCurrent = await upgrade.section.create({
      data: {
        crn: current.crn, term: '', number: '001', courseId: ics101.id,
        meetings: { create: [{ days: 'MW', startMin: 60, endMin: 120, location: 'OLD ROOM' }] },
      },
    });
    const legacyGone = await upgrade.section.create({
      data: { crn: '56284', term: '', number: '001', courseId: ics499.id },
    });
    const legacyDuplicated = await upgrade.section.create({
      data: { crn: duplicated.crn, term: '', number: '001', courseId: ics311.id },
    });
    await upgrade.section.create({
      data: { crn: duplicated.crn, term: LEGACY_UNSCOPED_TERM, number: '001', courseId: ics311.id },
    });
    savedId = (await upgrade.savedSchedule.create({
      data: {
        name: 'Legacy', userId: user.id, pos: 0, plannedTerm: 'spring-2027',
        sections: { connect: [{ id: legacyCurrent.id }, { id: legacyGone.id }, { id: legacyDuplicated.id }] },
      },
    })).id;
  }, 120_000);

  afterAll(async () => {
    for (const schema of [UPGRADE, FRESH]) {
      await clients[0]?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    }
    await Promise.all(clients.map((prisma) => prisma.$disconnect()));
  });

  it('upgrades an existing database, refreshes twice, and matches a fresh install', async () => {
    await seedCatalog(upgrade, catalog, silent);
    const first = await offerings(upgrade);
    await seedCatalog(upgrade, catalog, silent);
    const second = await offerings(upgrade);

    // Repeat seed: identical, no duplicates, counts match the snapshot.
    expect(second).toEqual(first);
    expect(second.sections).toHaveLength(catalog.sections.length);
    expect(second.sections.reduce((n, s) => n + s.meetings.length, 0)).toBe(catalog.meetings.length);

    // Saved links survive the migration from unscoped CRNs.
    const saved = await upgrade.savedSchedule.findUniqueOrThrow({
      where: { id: savedId },
      select: { sections: { select: { crn: true, term: true, active: true }, orderBy: { crn: 'asc' } } },
    });
    expect(saved.sections).toEqual(
      [
        { crn: current.crn, term: LEGACY_UNSCOPED_TERM, active: true },
        { crn: duplicated.crn, term: LEGACY_UNSCOPED_TERM, active: true },
        { crn: '56284', term: LEGACY_UNSCOPED_TERM, active: false },
      ].sort((a, b) => a.crn.localeCompare(b.crn)),
    );
    // The old meeting times of the adopted row were replaced.
    expect(first.sections.find((s) => s.crn === current.crn)!.meetings.some((m) => m.location === 'OLD ROOM')).toBe(false);

    // Known course survives its last section disappearing.
    expect(first.courses).toContain('ICS 499');

    // Current offerings agree with a fresh install.
    await seedCatalog(fresh, catalog, silent);
    expect(await offerings(fresh)).toEqual(first);
  }, 600_000);

  it('clears old meeting times when a section becomes TBA', async () => {
    const target = catalog.sections.find((s) => catalog.meetings.some((m) => m.crn === s.crn))!;
    const tba = { ...catalog, meetings: catalog.meetings.filter((m) => m.crn !== target.crn) };
    await seedCatalog(fresh, tba, silent);
    const meetings = await fresh.meeting.count({
      where: { section: { crn: target.crn, term: target.term } },
    });
    expect(meetings).toBe(0);
    await seedCatalog(fresh, catalog, silent);
  }, 600_000);

  it('round-trips CRN 51654 attribute codes through the database and CSV', async () => {
    const row = await fresh.section.findUniqueOrThrow({
      where: { crn_term: { crn: '51654', term: catalog.term } },
      select: { attrCodes: true, attributes: true, seatsOpen: true, waitlistOpen: true },
    });
    const csv = parseCsv(toCsv(catalog.sections as unknown as CsvRow[])).find((r) => r.crn === '51654')!;
    expect(JSON.parse(row.attrCodes!)).toEqual(['ETH', 'OC', 'WI']);
    expect(row.attrCodes).toBe(csv.attrCodes);
    expect(row.attributes).toBe(csv.attributes);
    const source = catalog.sections.find((s) => s.crn === '51654')!;
    expect([row.seatsOpen, row.waitlistOpen]).toEqual([source.seatsOpen, source.waitlistOpen]);
  });

  it('keeps weekend and dated meetings on a saved schedule', async () => {
    const user = await fresh.user.create({ data: { email: 'weekend@test.local', password: 'x' } });
    const sections = await fresh.section.findMany({
      where: { term: catalog.term, crn: { in: ['50473', '50743'] } },
      select: { id: true },
    });
    const saved = await fresh.savedSchedule.create({
      data: {
        name: 'Weekend + exams', userId: user.id, pos: 0, plannedTerm: 'spring-2027',
        sections: { connect: sections },
      },
      select: {
        sections: {
          select: { crn: true, meetings: { select: { days: true, date: true, startMin: true } } },
        },
      },
    });
    const byCrn = new Map(saved.sections.map((s) => [s.crn, s.meetings]));
    expect(byCrn.get('50473')!.some((m) => m.days.includes('S'))).toBe(true);
    expect(byCrn.get('50743')!.flatMap((m) => m.date ?? []).sort()).toEqual(['2027-02-24', '2027-04-14']);
  });
});
