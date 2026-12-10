export function completionSource(source: string) {
  const match = /^(schedule:|.+\|schedules=)(\d+(?:,\d+)*)$/.exec(source);
  if (!match) return { origin: source, scheduleIds: [] as number[] };
  const origin = match[1] === 'schedule:' ? 'schedule' : match[1].slice(0, -'|schedules='.length);
  return { origin, scheduleIds: match[2].split(',').map(Number) };
}

export function linkCompletionSource(origin: string, scheduleIds: number[]) {
  if (!scheduleIds.length) return origin;
  const prefix = origin === 'schedule' ? 'schedule:' : `${origin}|schedules=`;
  return prefix + scheduleIds.join(',');
}
