import { describe, expect, it } from 'vitest';
import { parseMeetings } from '../src/lib/parse-meetings';

describe('parseMeetings', () => {
  it('parses a standard weekly meeting', () => {
    expect(parseMeetings('MWF 9:00 AM - 10:15 AM, UHM POST 318A')).toEqual([
      {
        days: 'MWF',
        date: null,
        startMin: 540,
        endMin: 615,
        location: 'UHM POST 318A',
        online: false,
      },
    ]);
  });

  it('parses timed online sync meetings as online with null location', () => {
    const meetings = parseMeetings('TR 9:00 AM - 10:15 AM, Online sync');
    expect(meetings).toHaveLength(1);
    expect(meetings[0]).toMatchObject({
      days: 'TR',
      startMin: 540,
      endMin: 615,
      location: null,
      online: true,
    });
  });

  it('parses "Online async" into a meeting with no times', () => {
    expect(parseMeetings('Online async')).toEqual([
      { days: '', date: null, startMin: null, endMin: null, location: null, online: true },
    ]);
  });

  it('splits combined on-site + async schedules', () => {
    const meetings = parseMeetings('MW 9:00 AM - 10:15 AM, UHM KUY 101 + Online async');
    expect(meetings).toHaveLength(2);
    expect(meetings[0]).toMatchObject({ days: 'MW', online: false, location: 'UHM KUY 101' });
    expect(meetings[1]).toMatchObject({ online: true, startMin: null });
  });

  it('produces no rows for "TBA"', () => {
    expect(parseMeetings('TBA')).toEqual([]);
  });

  it('preserves weekend day letters', () => {
    const meetings = parseMeetings('SU 10:00 AM - 12:00 PM, UHM KOK 220');
    expect(meetings[0]).toMatchObject({ days: 'SU', startMin: 600, endMin: 720 });
  });

  it('keeps the date on one-time dated meetings (e.g. exams)', () => {
    const meetings = parseMeetings('W 2027-02-24 6:00 PM - 7:15 PM, TBA');
    expect(meetings).toHaveLength(1);
    expect(meetings[0]).toMatchObject({
      days: 'W',
      date: '2027-02-24',
      startMin: 1080,
      endMin: 1155,
      location: 'TBA',
      online: false,
    });
  });
});
