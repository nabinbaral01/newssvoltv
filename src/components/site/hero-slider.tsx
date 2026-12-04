'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

const INTERVAL_MS = 5000;
const SWIPE_PX = 40;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION).matches;
}

/**
 * The homepage hero as a slider. Slides are rendered on the server (they are
 * ordinary hero cards) and passed in, so this only moves them.
 *
 * - Advances every 5 seconds; pauses while the pointer or keyboard focus is
 *   on it, while the tab is hidden, and never auto-plays for readers who ask
 *   for reduced motion.
 * - Swipe on touch, arrows and dots everywhere, arrow keys when focused.
 * - Slides that are off-screen are `inert`, so tabbing never lands on a link
 *   the reader cannot see.
 */
export function HeroSlider({ slides, labels }: { slides: React.ReactNode[]; labels: string[] }) {
  const count = slides.length;
  const [index, setIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const reduced = React.useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
  const touchX = React.useRef<number | null>(null);

  const go = React.useCallback((next: number) => setIndex((next + count) % count), [count]);

  React.useEffect(() => {
    if (count < 2 || paused || reduced) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') setIndex((i) => (i + 1) % count);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, reduced, index]);

  if (count < 2) return <>{slides[0]}</>;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Top stories"
      className="group/slider relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        touchX.current = null;
        setPaused(false);
        if (start == null || end == null) return;
        if (end - start > SWIPE_PX) go(index - 1);
        else if (start - end > SWIPE_PX) go(index + 1);
      }}
    >
      <div className="overflow-hidden rounded-card">
        <div
          className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {slides.map((slide, i) => (
            <div
              key={i}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}: ${labels[i] ?? ''}`}
              className="w-full shrink-0"
              inert={i !== index}
            >
              {slide}
            </div>
          ))}
        </div>
      </div>

      {/* Arrows from tablet width up, shown on hover or keyboard focus. On a
          phone they would cover the picture, and swiping does the job. */}
      {(['prev', 'next'] as const).map((dir) => (
        <button
          key={dir}
          type="button"
          onClick={() => go(index + (dir === 'next' ? 1 : -1))}
          aria-label={dir === 'next' ? 'Next story' : 'Previous story'}
          className={cn(
            'absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition-opacity hover:bg-black/75 sm:grid',
            'opacity-0 group-hover/slider:opacity-100 focus-visible:opacity-100',
            dir === 'prev' ? 'left-3' : 'right-3',
          )}
        >
          {dir === 'next' ? <ChevronRight className="size-5" aria-hidden /> : <ChevronLeft className="size-5" aria-hidden />}
        </button>
      ))}

      {/* Dots sit on the image's top edge, clear of the headline, on a dark
          pill so they read on a white poster as well as a dark one. */}
      <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1.5 backdrop-blur">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => go(i)}
            aria-label={`Show story ${i + 1}: ${labels[i] ?? ''}`}
            aria-current={i === index}
            className={cn(
              'h-1.5 rounded-full bg-white/50 transition-all hover:bg-white/80',
              i === index ? 'w-6 bg-white' : 'w-1.5',
            )}
          />
        ))}
      </div>
    </section>
  );
}
