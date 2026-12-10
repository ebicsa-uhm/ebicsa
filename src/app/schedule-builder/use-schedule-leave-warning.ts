import { useEffect, useRef, useState } from 'react';

export function useScheduleLeaveWarning(dirty: boolean) {
  const [destination, setDestination] = useState<string | null>(null);
  const leaving = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (leaving.current) {
        leaving.current = false;
        return;
      }
      event.preventDefault();
      event.returnValue = '';
    }
    function click(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setDestination(url.href);
    }
    // Next's same-document Back/Forward transitions do not trigger beforeunload.
    const originalUrl = location.href;
    const originalState = history.state;
    function pop(event: PopStateEvent) {
      if (location.pathname === new URL(originalUrl).pathname) return;
      event.stopImmediatePropagation();
      const nextUrl = location.href;
      history.pushState(originalState, '', originalUrl);
      setDestination(nextUrl);
    }
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('click', click, true);
    window.addEventListener('popstate', pop, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('click', click, true);
      window.removeEventListener('popstate', pop, true);
    };
  }, [dirty]);

  return {
    show: dirty && destination !== null,
    stay: () => setDestination(null),
    leave: () => {
      if (!destination) return;
      leaving.current = true;
      window.location.assign(destination);
    },
  };
}
