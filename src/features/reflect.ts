// Root causes: bugs from different parts of the product show up one by one.
// Tracing each one back turns up the same clue, the traces converge on one gap
// in the architecture, and one fix (proposed, approved, shipped) closes all
// of them.

import { h, reducedMotion, visibleInterval } from './util';

const BUGS: [string, string][] = [
  ['Checkout', 'Cart total is out of date after a price change'],
  ['Notifications', 'Order email lists items that were removed'],
  ['Billing', 'Discount applied twice after a retry'],
  ['Reporting', 'Refunds counted twice in the monthly report'],
];
const CLUE = 'Reads its own copy of the order';
const CAUSE = 'Each part keeps its own copy of the order, and the copies drift apart.';
const FIX = 'One shared order record that every part reads from, plus an architecture rule to keep it that way.';
const STEPS = ['Proposed', 'Approved', 'Shipped'];
const CYCLE = 24000;

const BUG_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="8" cy="9.6" rx="3.4" ry="4.2"/><path d="M6 5.6a2 2 0 0 1 4 0M8 6.5v7M4.6 8.2H2.2M11.4 8.2h2.4M4.8 11.4 2.8 13M11.2 11.4l2 1.6M6.2 4.4 4.8 2.8M9.8 4.4l1.4-1.6"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';

function icon(svg: string) {
  const span = h('span', { class: 'rf-icon' });
  span.innerHTML = svg;
  return span;
}

export function mountReflect(root: HTMLElement) {
  const icons: HTMLElement[] = [];
  const rows = BUGS.map(([area, text]) => {
    const ic = icon(BUG_ICON);
    icons.push(ic);
    return h(
      'li',
      { class: 'rf-bug' },
      ic,
      h('span', { class: 'rf-area' }, area),
      h('span', { class: 'rf-text' }, text),
      h('span', { class: 'rf-clue' }, CLUE),
    );
  });
  const list = h('ul', { class: 'rf-bugs' }, ...rows);

  // One trace per bug: it leaves the bug's row on the left, turns down a
  // shared gutter and runs into the cause card, so the four merge into one.
  // Drawn in real pixels so each dash length matches its line exactly.
  const NS = 'http://www.w3.org/2000/svg';
  const traceSvg = document.createElementNS(NS, 'svg');
  traceSvg.setAttribute('class', 'rf-traces');
  traceSvg.setAttribute('aria-hidden', 'true');
  const traces = BUGS.map(() => {
    const p = document.createElementNS(NS, 'path');
    traceSvg.append(p);
    return p;
  });
  const cause = h(
    'div',
    { class: 'rf-cause' },
    h('span', { class: 'rf-label' }, 'One gap in the architecture behind all four'),
    h('p', {}, CAUSE),
  );
  const steps = STEPS.map((name) => h('span', { class: 'rf-step' }, name));
  const fix = h(
    'div',
    { class: 'rf-fix' },
    h('span', { class: 'rf-label' }, 'One fix at the source'),
    h('p', {}, FIX),
    h('div', { class: 'rf-steps' }, ...steps),
  );
  const status = h('p', { class: 'rf-status', 'aria-live': 'polite' });
  const wrap = h('div', { class: 'rf-wrap' }, status, list, cause, fix);
  wrap.prepend(traceSvg);
  root.append(wrap);

  const GUTTER_X = 9;
  function layout() {
    const w = wrap.clientWidth;
    const hgt = wrap.clientHeight;
    if (!w) return;
    traceSvg.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
    const end = cause.offsetTop;
    traces.forEach((p, i) => {
      const row = rows[i];
      const ic = icons[i].getBoundingClientRect();
      const y = row.offsetTop + ic.top - row.getBoundingClientRect().top + ic.height / 2;
      const r = 6;
      p.setAttribute('d', `M${row.offsetLeft} ${y} H${GUTTER_X + r} Q${GUTTER_X} ${y} ${GUTTER_X} ${y + r} V${end}`);
      const len = p.getTotalLength();
      p.style.strokeDasharray = `${len} ${len}`;
      p.style.setProperty('--len', String(len));
      // Lower bugs have shorter traces; keep the drawing speed the same.
      p.style.setProperty('--dur', `${Math.max(0.5, len / 160)}s`);
    });
  }
  new ResizeObserver(layout).observe(wrap);

  let timers: number[] = [];
  function run() {
    timers.forEach(clearTimeout);
    timers = [];
    const still = reducedMotion();
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, still ? 0 : ms));
    const say = (text: string) => (status.textContent = text);

    rows.forEach((r) => (r.className = 'rf-bug'));
    icons.forEach((ic) => (ic.innerHTML = BUG_ICON));
    traces.forEach((t) => t.classList.remove('drawn'));
    wrap.classList.remove('converged');
    cause.classList.remove('show');
    fix.classList.remove('show');
    steps.forEach((s) => s.classList.remove('done'));
    say('Bugs reported in different parts of the product');

    rows.forEach((r, i) => at(400 + i * 1000, () => r.classList.add('show')));
    at(5000, () => say('Tracing each bug back to where it starts...'));
    rows.forEach((r, i) =>
      at(5600 + i * 900, () => {
        r.classList.add('traced');
        traces[i].classList.add('drawn');
      }),
    );
    at(9600, () => {
      wrap.classList.add('converged');
      say('Every trace leads to the same place');
    });
    at(11000, () => cause.classList.add('show'));
    at(13500, () => {
      fix.classList.add('show');
      say('Trellis proposes one fix for all four');
    });
    steps.forEach((s, i) => at(14600 + i * 1100, () => s.classList.add('done')));
    rows.forEach((r, i) =>
      at(18200 + i * 250, () => {
        r.classList.add('fixed');
        icons[i].innerHTML = CHECK_ICON;
      }),
    );
    at(19400, () => say('All four fixed at the source, and this kind of bug stops coming back'));
  }

  run();
  if (!reducedMotion()) visibleInterval(root, CYCLE, run);
}
