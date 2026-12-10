type SeatFields = {
  seatsOpen?: number;
  waitlistOpen?: number;
  enrolled?: number;
  maxEnrollment?: number;
  waitlistCount?: number;
  closed?: boolean;
};

const waitlistCapacity = (c: SeatFields) =>
  c.waitlistOpen !== undefined && c.waitlistOpen !== null && c.waitlistOpen >= 0 && c.waitlistCount != null
    ? c.waitlistOpen + c.waitlistCount
    : null;

/** Seat fraction shown in the Seats column, e.g. "32/40" (32 of 40 open),
 *  "5" when capacity is unknown, or "WL 9/10" for waitlist-only space.
 *  Returns null when there is no seat data at all. */
export function seatFraction(course: SeatFields): string | null {
  const { seatsOpen, waitlistOpen, maxEnrollment } = course;
  if (seatsOpen === undefined || seatsOpen === null) return null;
  if (seatsOpen === 0 && (waitlistOpen ?? 0) > 0) {
    const cap = waitlistCapacity(course);
    return `WL ${waitlistOpen}/${cap ?? '?'}`;
  }
  return maxEnrollment ? `${seatsOpen}/${maxEnrollment}` : `${seatsOpen}`;
}

/** Hover detail for the status badge / seats cell. */
export function seatTooltip(course: SeatFields): string | undefined {
  const { seatsOpen, waitlistOpen, enrolled, maxEnrollment, waitlistCount } = course;
  if (seatsOpen === undefined || seatsOpen === null) return undefined;
  const parts = [
    maxEnrollment
      ? `${seatsOpen} of ${maxEnrollment} seats open`
      : `${seatsOpen} seat${seatsOpen === 1 ? '' : 's'} open`,
  ];
  if (enrolled !== undefined && enrolled !== null) parts.push(`${enrolled} enrolled`);
  const wlCap = waitlistCapacity(course);
  if ((waitlistOpen ?? 0) > 0) {
    parts.push(
      wlCap
        ? `${waitlistOpen} of ${wlCap} waitlist spots open (${waitlistCount} waiting)`
        : `${waitlistOpen} waitlist spot${waitlistOpen === 1 ? '' : 's'}`
    );
  }
  return parts.join(' · ');
}
