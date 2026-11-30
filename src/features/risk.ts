// Risk tolerance: findings stream in, each with a risk level. A slider sets
// the line between what agents fix on their own and what reaches the reader.

import { h, mulberry32, reducedMotion, visibleInterval } from './util';

const KINDS: [string, number][] = [
  ['Typo in a comment', 0.03],
  ['Unused import', 0.06],
  ['Inconsistent naming', 0.14],
  ['Missing test case', 0.22],
  ['Log message without context', 0.28],
  ['Duplicated helper', 0.36],
  ['Error swallowed', 0.48],
  ['Slow query in a loop', 0.58],
  ['Public API change', 0.72],
  ['Schema migration', 0.84],
  ['Auth flow change', 0.94],
];
// Most findings are small: weight the low-risk kinds more heavily.
const WEIGHTS = KINDS.map(([, r]) => Math.pow(1 - r, 1.1));
const WSUM = WEIGHTS.reduce((a, b) => a + b, 0);

function riskColor(r: number) {
  // green -> amber -> red
  const hue = 140 - 130 * r;
  return `hsl(${hue} 60% 62%)`;
}

export function mountRisk(root: HTMLElement) {
  const rand = mulberry32(3);
  const slider = h('input', { type: 'range', min: '0', max: '100', value: '30', 'aria-label': 'Risk tolerance' });
  const summary = h('p', { class: 'rk-summary' });
  const controls = h(
    'div',
    { class: 'rk-controls' },
    h('span', {}, 'Cautious'),
    slider,
    h('span', {}, 'Hands-off'),
  );

  const autoCount = h('b', {}, '0');
  const youCount = h('b', {}, '0');
  const autoList = h('div', { class: 'rk-list' });
  const youList = h('div', { class: 'rk-list' });
  const autoBin = h('div', { class: 'rk-bin auto' }, h('div', { class: 'rk-bin-head' }, 'Fixed by agents ', autoCount), autoList);
  const youBin = h('div', { class: 'rk-bin you' }, h('div', { class: 'rk-bin-head' }, 'Sent to your Inbox ', youCount), youList);
  const source = h('div', { class: 'rk-source' });
  const stage = h('div', { class: 'rk-stage' }, source, h('div', { class: 'rk-bins' }, autoBin, youBin));
  root.append(controls, summary, stage);

  // Counts cover the recent history, re-split whenever the slider moves.
  const history: number[] = [];
  function recount() {
    const th = threshold();
    const auto = history.filter((r) => r < th).length;
    autoCount.textContent = String(auto);
    youCount.textContent = String(history.length - auto);
  }
  const threshold = () => Number(slider.value) / 100;

  function updateSummary() {
    const th = threshold();
    let share = 0;
    KINDS.forEach(([, r], i) => r < th && (share += WEIGHTS[i]));
    const pct = Math.round((share / WSUM) * 100);
    summary.textContent =
      pct === 0
        ? 'Every finding waits for you.'
        : pct === 100
          ? 'Agents handle everything. Nothing reaches you.'
          : `About ${pct}% of findings are fixed without you. The rest wait for your call.`;
    // Re-sort what's already in the bins, so the slider's effect is instant.
    for (const list of [autoList, youList])
      for (const el of Array.from(list.children) as HTMLElement[]) {
        const dest = Number(el.dataset.risk) < th ? autoList : youList;
        if (el.parentElement !== dest) dest.prepend(el);
      }
    recount();
  }
  slider.addEventListener('input', updateSummary);

  function pick(): [string, number] {
    let x = rand() * WSUM;
    for (let i = 0; i < KINDS.length; i++) if ((x -= WEIGHTS[i]) <= 0) return KINDS[i];
    return KINDS[0];
  }

  function chip(name: string, r: number) {
    const el = h('div', { class: 'rk-chip' }, h('i', { style: `background:${riskColor(r)}` }), name);
    el.dataset.risk = String(r);
    return el;
  }

  function drop(list: HTMLElement) {
    while (list.children.length > 6) list.lastElementChild!.remove();
  }

  function spawn() {
    const [name, r] = pick();
    const el = chip(name, r);
    el.classList.add('incoming');
    source.append(el);
    // Next frame: slide toward its bin, then land in the list.
    requestAnimationFrame(() => {
      const toAuto = r < threshold();
      el.classList.add(toAuto ? 'go-auto' : 'go-you');
      window.setTimeout(() => {
        el.remove();
        el.className = 'rk-chip';
        const list = Number(el.dataset.risk) < threshold() ? autoList : youList;
        list.prepend(el);
        drop(list);
        history.push(r);
        if (history.length > 60) history.shift();
        recount();
      }, 700);
    });
  }

  updateSummary();
  if (reducedMotion()) {
    for (let i = 0; i < 10; i++) {
      const [name, r] = pick();
      (r < threshold() ? autoList : youList).append(chip(name, r));
      history.push(r);
    }
    updateSummary();
  } else {
    visibleInterval(root, 900, spawn);
  }
}
