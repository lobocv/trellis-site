// Shared helpers for the feature widgets.

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Calls cb(true) when el scrolls into view and cb(false) when it leaves, so
// widgets only animate while someone can see them.
export function onVisible(el: Element, cb: (visible: boolean) => void) {
  new IntersectionObserver(([e]) => cb(e.isIntersecting), { threshold: 0.15 }).observe(el);
}

// A repeating timer that only runs while its widget is visible.
export function visibleInterval(el: Element, ms: number, fn: () => void) {
  let id: number | undefined;
  onVisible(el, (v) => {
    if (v && id === undefined) id = window.setInterval(fn, ms);
    if (!v && id !== undefined) {
      clearInterval(id);
      id = undefined;
    }
  });
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
