// Persisted course-browser search state (filters, search scope, view mode),
// following the same snapshot/subscribe pattern as saved-schedules.ts.

const storageKey = 'ebicsa.course-search.v1';
const changeEvent = 'ebicsa:course-search-changed';
const emptySnapshot = 'null';

export type SearchPrefs = {
  filters?: unknown;
  searchField?: unknown;
  view?: unknown;
};

export function readCourseSearchSnapshot() {
  try {
    return window.localStorage.getItem(storageKey) ?? emptySnapshot;
  } catch {
    return emptySnapshot;
  }
}

export function emptyCourseSearchSnapshot() {
  return emptySnapshot;
}

export function parseCourseSearch<T>(snapshot: string): T | null {
  const state = JSON.parse(snapshot);
  return state === null || typeof state !== 'object' ? null : state;
}

export function subscribeToCourseSearch(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) listener();
  }

  window.addEventListener('storage', onStorage);
  window.addEventListener(changeEvent, listener);

  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(changeEvent, listener);
  };
}

/**
 * Merges a patch into the saved prefs, key-by-key: only the filter fields the
 * user actually changed are written, so untouched saved filters survive a
 * linked-view (?q=) session.
 */
export function mergeSearchPrefs(
  saved: SearchPrefs | null | undefined,
  patch: {
    filters?: Record<string, string>;
    searchField?: string;
    view?: string;
  }
): SearchPrefs {
  const base = saved ?? {};
  const merged: SearchPrefs = { ...base, ...patch };
  if (patch.filters) {
    const prev =
      base.filters && typeof base.filters === 'object' ? base.filters : {};
    merged.filters = { ...prev, ...patch.filters };
  }
  return merged;
}

/**
 * Resolves the effective filters for the browser: `defaults` overlaid with
 * `saved` string values, then `local` (in-session edits) on top. Callers pass
 * `saved: undefined` on a ?q= link so stale saved filters can't hide the
 * linked section.
 */
export function resolveFilters<T extends object>(opts: {
  defaults: T;
  saved?: unknown;
  local?: Record<string, string>;
}): T {
  const merged = { ...opts.defaults } as Record<string, unknown>;
  for (const k of Object.keys(opts.defaults)) {
    for (const src of [opts.saved, opts.local]) {
      const v =
        src && typeof src === 'object'
          ? (src as Record<string, unknown>)[k]
          : undefined;
      if (typeof v === 'string') merged[k] = v;
    }
  }
  return merged as T;
}

export function writeCourseSearch(state: unknown) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
    window.dispatchEvent(new Event(changeEvent));
  } catch {
    /* storage unavailable — in-memory state still applies */
  }
}
