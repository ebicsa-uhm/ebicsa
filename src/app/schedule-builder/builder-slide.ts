import { useEffect } from 'react';
import type { useRouter } from 'next/navigation';

// Ends the page-load fade-in once it has played, so blocks that appear later (results, alerts) show up without a delay.
export function useRevealOnce() {
  useEffect(() => {
    const timer = setTimeout(() => {
      const page = document.querySelector('main');
      if (page && !page.dataset.slide) page.dataset.slide = 'done';
    }, 1400);
    return () => clearTimeout(timer);
  }, []);
}
import type { PrefetchOptions } from 'next/dist/shared/lib/app-router-context.shared-runtime';

// Loads the next builder page (data included) on hover or focus, so the click can switch right away.
export function prefetchBuilder(router: ReturnType<typeof useRouter>, href: string) {
  router.prefetch(href, { kind: 'full' } as PrefetchOptions);
}

// Slides the next builder page in from the side. The current page stays as-is until Next swaps it out.
// Navigation starts right away; Next keeps the old page on screen until the new one is ready, so there is no blank gap.
// The old <main> is tagged directly so the incoming page (a new <main>) can be told apart while both are briefly on screen.
export function slideToBuilder(router: ReturnType<typeof useRouter>, href: string, direction: 'forward' | 'back') {
  const page = document.querySelector('main');
  if (!page || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    router.push(href);
    return;
  }
  const root = document.documentElement;
  const finish = () => {
    delete root.dataset.builderSlide;
    root.style.overflowX = '';
    document.removeEventListener('animationend', arrived);
  };
  function arrived(event: AnimationEvent) {
    if (!(event.target instanceof HTMLElement) || event.target.tagName !== 'MAIN' || event.target.dataset.slide) return;
    // Mark it done so clearing the html flag below does not restart the content fade-in (the double animation).
    event.target.dataset.slide = 'done';
    finish();
  }
  root.style.overflowX = 'clip';
  root.dataset.builderSlide = direction;
  page.dataset.slide = 'leaving';
  document.addEventListener('animationend', arrived);
  setTimeout(finish, 8000); // shortcut: fallback if the next page never animates in (e.g. navigation fails).
  router.push(href);
}
