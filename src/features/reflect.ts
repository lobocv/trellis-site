// Self-improving guidance: a loop of rule, work, findings, reflection. Each
// lap, the rule gets sharper and repeat findings fall.

import { reducedMotion, onVisible } from './util';

const STEPS = ['Rule', 'Agents work', 'Findings', 'Reflect'];
const VERSIONS = [
  'Handle errors.',
  'Return errors with context.',
  "Return errors with context. Don't log and return.",
  "Return errors with context. Don't log and return. Name the operation that failed.",
];
const REPEATS = [14, 9, 5, 2];
const LAP = 4.2; // seconds per lap

const NS = 'http://www.w3.org/2000/svg';
function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

export function mountReflect(root: HTMLElement) {
  const W = 420;
  const H = 300;
  const cx = 150;
  const cy = 150;
  const R = 104;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'rf-svg', role: 'img', 'aria-label': 'The reflection loop' });
  svg.append(s('circle', { cx, cy, r: R, class: 'rf-ring' }));

  // Nodes at the four compass points, starting at the top.
  const nodes = STEPS.map((name, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 2;
    const x = cx + Math.cos(a) * R;
    const y = cy + Math.sin(a) * R;
    const g = s('g', { class: 'rf-node' });
    g.append(s('circle', { cx: x, cy: y, r: 7 }));
    const tx = s('text', {
      x: x + (i === 1 ? 14 : i === 3 ? -14 : 0),
      y: y + (i === 0 ? -16 : i === 2 ? 24 : 4),
      'text-anchor': i === 1 ? 'start' : i === 3 ? 'end' : 'middle',
    });
    tx.textContent = name;
    g.append(tx);
    svg.append(g);
    return g;
  });
  const dot = s('circle', { r: 5, class: 'rf-dot' });
  svg.append(dot);

  // Repeat findings per lap, as bars on the right.
  const bars = REPEATS.map((_, i) => {
    const b = s('rect', { x: 352 + i * 16, width: 10, y: 270, height: 0, rx: 2, class: 'rf-bar' });
    svg.append(b);
    return b;
  });
  const barLabel = s('text', { x: 376, y: 290, 'text-anchor': 'middle', class: 'rf-small' });
  barLabel.textContent = 'repeat findings';
  svg.append(barLabel);

  const card = document.createElement('div');
  card.className = 'rf-card';
  const version = document.createElement('span');
  version.className = 'rf-version';
  const text = document.createElement('p');
  card.append(version, text);

  const wrap = document.createElement('div');
  wrap.className = 'rf-wrap';
  wrap.append(svg, card);
  root.append(wrap);

  let lapShown = -1;
  function render(t: number) {
    const laps = t / LAP;
    const lap = Math.floor(laps) % VERSIONS.length;
    const f = laps - Math.floor(laps);
    const a = -Math.PI / 2 + f * Math.PI * 2;
    dot.setAttribute('cx', String(cx + Math.cos(a) * R));
    dot.setAttribute('cy', String(cy + Math.sin(a) * R));
    const step = Math.floor(f * 4 + 0.08) % 4;
    nodes.forEach((n, i) => n.classList.toggle('on', i === step && Math.abs(f * 4 - Math.round(f * 4)) < 0.12));
    // The rule shown is the one the current lap works under; the bar for this
    // lap grows when the dot reaches Findings.
    if (lap !== lapShown) {
      lapShown = lap;
      version.textContent = `Rule v${lap + 1}`;
      text.textContent = VERSIONS[lap];
      card.classList.remove('fresh');
      void card.offsetWidth;
      card.classList.add('fresh');
      if (lap === 0) bars.forEach((b) => b.setAttribute('height', '0'));
    }
    bars.forEach((b, i) => {
      if (i < lap || (i === lap && f > 0.5)) {
        const hgt = REPEATS[i] * 6;
        b.setAttribute('height', String(hgt));
        b.setAttribute('y', String(270 - hgt));
      }
    });
  }

  if (reducedMotion()) {
    render(LAP * (VERSIONS.length - 1) + LAP * 0.75);
    return;
  }
  let raf = 0;
  let start = performance.now();
  let pausedAt = 0;
  const loop = (now: number) => {
    render((now - start) / 1000);
    raf = requestAnimationFrame(loop);
  };
  onVisible(root, (v) => {
    if (v && !raf) {
      start += performance.now() - (pausedAt || performance.now());
      raf = requestAnimationFrame(loop);
    } else if (!v && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      pausedAt = performance.now();
    }
  });
}
