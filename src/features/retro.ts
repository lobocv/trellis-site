// Retroactive cleanup: add a rule and a wave sweeps the existing files. The
// ones it applies to flag amber, then get updated.

import { h, mulberry32, reducedMotion, visibleInterval } from './util';

const RULES = [
  { name: 'Wrap errors with context', seed: 11 },
  { name: 'No secrets in logs', seed: 23 },
  { name: 'Paginate list endpoints', seed: 37 },
];
const COLS = 8;
const ROWS = 4;

export function mountRetro(root: HTMLElement) {
  const chips = RULES.map((r, i) => {
    const b = h('button', { class: 'rt-rule' }, `+ ${r.name}`);
    b.addEventListener('click', () => {
      auto = false;
      run(i);
    });
    return b;
  });
  const status = h('p', { class: 'rt-status' }, 'Pick a rule to add.');
  const grid = h('div', { class: 'rt-grid', style: `--cols:${COLS}` });
  const tiles: HTMLElement[] = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    const t = h('div', { class: 'rt-tile' }, h('i'), h('i'), h('i'));
    tiles.push(t);
    grid.append(t);
  }
  root.append(h('div', { class: 'rt-rules' }, ...chips), grid, status);

  let timers: number[] = [];
  let current = -1;
  function run(i: number) {
    timers.forEach(clearTimeout);
    timers = [];
    current = i;
    chips.forEach((c, k) => c.classList.toggle('active', k === i));
    const rand = mulberry32(RULES[i].seed);
    const hits = tiles.map(() => rand() < 0.3);
    const n = hits.filter(Boolean).length;
    tiles.forEach((t) => (t.className = 'rt-tile'));
    status.textContent = `New rule: ${RULES[i].name}. Checking existing code...`;
    const still = reducedMotion();
    tiles.forEach((t, k) => {
      const col = k % COLS;
      const row = Math.floor(k / COLS);
      const delay = still ? 0 : (col + row * 0.6) * 90;
      timers.push(
        window.setTimeout(() => {
          t.classList.add('scan');
          if (hits[k]) t.classList.add('hit');
        }, delay),
      );
      if (hits[k])
        timers.push(window.setTimeout(() => t.classList.replace('hit', 'fixed'), still ? 0 : delay + 1400 + rand() * 600));
    });
    timers.push(
      window.setTimeout(
        () => (status.textContent = `${n} existing files updated to follow "${RULES[i].name}".`),
        still ? 0 : 2900,
      ),
    );
  }

  let auto = !reducedMotion();
  run(0);
  visibleInterval(root, 5200, () => auto && run((current + 1) % RULES.length));
}
