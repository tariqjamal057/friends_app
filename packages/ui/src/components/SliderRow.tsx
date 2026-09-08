import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export interface SliderRowProps {
  /** Items to lay out in two stacked, horizontally scrollable rows. */
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}

/**
 * Two-row horizontal carousel: items flow column-first (top/bottom pairs),
 * scroll-snap pages, prev/next arrows scroll one viewport at a time. Arrows
 * appear on hover on desktop; touch devices scroll natively.
 */
export function SliderRow({ children, className, ariaLabel }: SliderRowProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const update = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    update();
    const el = trackRef.current;
    if (!el) return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [update, children]);

  const scrollBy = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className={`fl-slider${className ? ` ${className}` : ''}`}>
      {canPrev ? (
        <button
          type="button"
          className="fl-slider__arrow fl-slider__arrow--prev"
          aria-label="Scroll left"
          onClick={() => scrollBy(-1)}
        >
          ‹
        </button>
      ) : null}
      <div className="fl-slider__track" ref={trackRef} onScroll={update} role="list" aria-label={ariaLabel}>
        {children}
      </div>
      {canNext ? (
        <button
          type="button"
          className="fl-slider__arrow fl-slider__arrow--next"
          aria-label="Scroll right"
          onClick={() => scrollBy(1)}
        >
          ›
        </button>
      ) : null}
    </div>
  );
}
