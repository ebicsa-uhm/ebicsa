// Persisted course-browser search state (filters, search scope, view mode),
// following the same snapshot/subscribe pattern as saved-schedules.ts.

const storageKey = 'ebicsa.course-search.v1';
const changeEvent = 'ebicsa:course-search-changed';
const emptySnapshot = 'null';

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

export function writeCourseSearch(state: Record<string, unknown>) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
    window.dispatchEvent(new Event(changeEvent));
  } catch {
    /* storage unavailable */
  }
}
