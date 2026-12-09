import { describe, expect, it } from 'vitest';
import {
  cleanBannerText,
  deriveParticipation,
  extractPrereqs,
  inheritContinuationDescription,
  isDatedMeeting,
  meetingScheduleString,
  type MeetingRow,
} from '../courses/banner';

const row = (over: Partial<MeetingRow>): MeetingRow => over;

describe('meetingScheduleString', () => {
  it('formats a timed on-site meeting', () => {
    expect(
      meetingScheduleString(
        row({ wedDay: 'Y', beginTime: '0930', endTime: '1045', bldgCode: 'POST', roomCode: '318A' }),
      ),
    ).toBe('W 9:30 AM - 10:45 AM, UHM POST 318A');
  });

  it('formats timed online meetings as "Online sync"', () => {
    expect(
      meetingScheduleString(
        row({ monDay: 'Y', tueDay: 'Y', beginTime: '0900', endTime: '1015', bldgCode: 'ONLINE', roomCode: 'SYNC' }),
      ),
    ).toBe('MT 9:00 AM - 10:15 AM, Online sync');
  });

  it('formats untimed online meetings as "Online async"', () => {
    expect(
      meetingScheduleString(row({ bldgCode: 'ONLINE', roomCode: 'ASYNC' })),
    ).toBe('Online async');
  });

  it('emits nothing for untimed non-online meetings (callers fall back to TBA)', () => {
    expect(meetingScheduleString(row({ bldgCode: 'TBA', roomCode: 'TBA' }))).toBe('');
    expect(meetingScheduleString(row({}))).toBe('');
  });

  it('includes the date for one-time meetings', () => {
    expect(
      meetingScheduleString(
        row({
          wedDay: 'Y',
          beginTime: '1800',
          endTime: '1915',
          startDate: '2027-02-24',
          endDate: '2027-02-24',
          bldgCode: 'TBA',
          roomCode: 'TBA',
        }),
      ),
    ).toBe('W 2027-02-24 6:00 PM - 7:15 PM, TBA');
  });
});

describe('isDatedMeeting', () => {
  it('is true only when start and end dates match', () => {
    expect(isDatedMeeting(row({ startDate: '2027-02-24', endDate: '2027-02-24' }))).toBe(true);
    expect(isDatedMeeting(row({ startDate: '2027-01-12', endDate: '2027-05-14' }))).toBe(false);
    expect(isDatedMeeting(row({}))).toBe(false);
  });
});

describe('deriveParticipation', () => {
  const timed = (over: Partial<MeetingRow>) =>
    row({ wedDay: 'Y', beginTime: '0900', endTime: '1015', ...over });

  it('returns TBA with no meetings', () => {
    expect(deriveParticipation([])).toBe('TBA');
  });

  it('returns In-Person for timed on-site meetings only', () => {
    expect(deriveParticipation([timed({ bldgCode: 'POST', roomCode: '318A' })])).toBe('In-Person');
  });

  it('returns Hybrid for on-site plus async online', () => {
    expect(
      deriveParticipation([
        timed({ bldgCode: 'POST', roomCode: '318A' }),
        row({ bldgCode: 'ONLINE', roomCode: 'ASYNC' }),
      ]),
    ).toBe('Hybrid');
  });

  it('returns Hybrid for on-site plus timed online', () => {
    expect(
      deriveParticipation([
        timed({ bldgCode: 'POST', roomCode: '318A' }),
        timed({ bldgCode: 'ONLINE', roomCode: 'SYNC' }),
      ]),
    ).toBe('Hybrid');
  });

  it('returns Online for timed online meetings only', () => {
    expect(deriveParticipation([timed({ bldgCode: 'ONLINE', roomCode: 'SYNC' })])).toBe('Online');
  });

  it('returns Online Async for untimed online meetings only', () => {
    expect(deriveParticipation([row({ bldgCode: 'ONLINE', roomCode: 'ASYNC' })])).toBe('Online Async');
  });

  it('returns TBA when meetings carry no usable pattern', () => {
    expect(deriveParticipation([row({ bldgCode: 'TBA', roomCode: 'TBA' })])).toBe('TBA');
  });
});

describe('extractPrereqs', () => {
  it('extracts the Pre: clause', () => {
    expect(extractPrereqs('Description text. Pre: ICS 311 (C) and ICS 314 (C). More text.')).toBe(
      'ICS 311 (C) and ICS 314 (C)',
    );
  });

  it('expands bare course numbers with the course subject', () => {
    expect(extractPrereqs('Pre: 323 and 409, both with C- or better', 'ACC')).toBe(
      'ACC 323 and ACC 409, both with C- or better',
    );
  });

  it('preserves level-range wording instead of inventing course codes', () => {
    expect(extractPrereqs('Pre: any 100- or 200-level POLS course; or consent.', 'PACE')).toBe(
      'any 100- or 200-level POLS course; or consent',
    );
    expect(
      extractPrereqs('Pre: any social science 100- or 200-level course or consent. DS', 'PACE'),
    ).toBe('any social science 100- or 200-level course or consent');
    expect(extractPrereqs('Pre: one course (108, 121-126) or consent.', 'MUS')).toBe(
      'one course (MUS 108, MUS 121-126) or consent',
    );
  });

  it('does not double-prefix explicit alpha codes', () => {
    expect(extractPrereqs('Pre: ICS 311 (C) and ICS 314 (C)', 'ICS')).toBe(
      'ICS 311 (C) and ICS 314 (C)',
    );
  });

  it('returns undefined when there is no prerequisite info', () => {
    expect(extractPrereqs('Just a description.')).toBeUndefined();
    expect(extractPrereqs(undefined)).toBeUndefined();
  });
});

describe('inheritContinuationDescription', () => {
  const descs = new Map([
    ['CHN 101', 'Listening, speaking, reading, writing, grammar. Meets one hour, four times a week. Pre: placement test. HSL'],
    ['CHN 201', 'Continuation of 101 and 102. Meets one hour, four times a week, plus lab work.'],
  ]);

  it('borrows the referenced course description when the remainder is thin', () => {
    expect(
      inheritContinuationDescription('Continuation of 101. Pre: 101 or consent. HSL', 'CHN 102', descs),
    ).toBe(
      'Continuation of CHN 101. Listening, speaking, reading, writing, grammar. Meets one hour, four times a week.',
    );
  });

  it('keeps descriptions that already have topical content', () => {
    const rich =
      'Continuation of 161. Liquids and solids. Solutions and colligative properties. Continuation of thermodynamics. Pre: C or better in 161. DP';
    expect(inheritContinuationDescription(rich, 'CHEM 162', descs)).toBe(rich);
  });

  it('returns the original when the referenced course is unknown', () => {
    const thin = 'Continuation of 999. Pre: 999 or consent.';
    expect(inheritContinuationDescription(thin, 'XYZ 102', descs)).toBe(thin);
  });

  it('resolves a thin predecessor recursively', () => {
    expect(
      inheritContinuationDescription('Continuation of 201. Pre: 201 or consent. HSL', 'CHN 202', descs),
    ).toBe(
      'Continuation of CHN 201. Meets one hour, four times a week, plus lab work.',
    );
  });
});

describe('cleanBannerText', () => {
  it('strips sigils and converts <br> to newlines', () => {
    expect(cleanBannerText('*Section notes<br><br>%More info')).toBe('Section notes\nMore info');
  });
});
