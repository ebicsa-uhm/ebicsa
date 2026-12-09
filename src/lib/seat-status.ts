/**
 * The one seat-availability rule shared by the course browser, the pathway
 * catalog JSON (courses/sync.ts), the data/ exports, and the database seed:
 *
 *   closed section                 -> 'Closed'
 *   no seat-count data             -> 'Unknown'
 *   seats available > 0            -> 'Open'
 *   no seats, waitlist space > 0   -> 'Waitlist'
 *   no seats, no waitlist space    -> 'Full'
 */
export type SeatStatus = 'Open' | 'Waitlist' | 'Closed' | 'Full' | 'Unknown';

export type SeatCounts = {
  closed?: boolean | null;
  seatsOpen?: number | null;
  waitlistOpen?: number | null;
};

export function seatStatus({ closed, seatsOpen, waitlistOpen }: SeatCounts): SeatStatus {
  if (closed) return 'Closed';
  if (seatsOpen === undefined || seatsOpen === null) return 'Unknown';
  if (seatsOpen > 0) return 'Open';
  return (waitlistOpen ?? 0) > 0 ? 'Waitlist' : 'Full';
}
