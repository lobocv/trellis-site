// Still yours: a small map of topics. Each one opens to a plain explanation,
// where it lives in the code, what it connects to, and when the explanation
// was last checked against the source. The point: you can still find your
// way around and work in the code yourself, with or without AI.

import { h, reducedMotion, visibleInterval } from './util';

interface Topic {
  name: string;
  color: string;
  x: number; // percent
  y: number;
  explanation: string;
  lives: string[];
  links: string[];
  checked: string;
}

const TOPICS: Topic[] = [
  {
    name: 'API',
    color: '#7ee0a1',
    x: 50,
    y: 12,
    explanation:
      'The public HTTP surface. Every request is authenticated, then handed to the topic that owns it. Handlers stay thin: no business logic lives here.',
    lives: ['api/', 'api/middleware/'],
    links: ['Auth', 'Billing', 'Search'],
    checked: 'today',
  },
  {
    name: 'Auth',
    color: '#5cc8d6',
    x: 18,
    y: 45,
    explanation:
      'Sign-in, sessions and permissions. Sessions expire after 30 idle minutes; checkout activity counts as activity.',
    lives: ['auth/', 'auth/session/'],
    links: ['API', 'Users', 'Billing'],
    checked: 'today',
  },
  {
    name: 'Billing',
    color: '#c6e36b',
    x: 50,
    y: 50,
    explanation:
      'The only place money moves. Charges, refunds and invoices go through the payment gateway with an idempotency key, so a retry can never charge twice.',
    lives: ['billing/', 'billing/gateway/'],
    links: ['API', 'Auth', 'Notifications', 'Users'],
    checked: '2 days ago',
  },
  {
    name: 'Search',
    color: '#8fb8ff',
    x: 82,
    y: 45,
    explanation:
      'Full-text search over projects and documents. Results come back in pages of 20 with a cursor, built from an index refreshed every few minutes.',
    lives: ['search/', 'search/index/'],
    links: ['API'],
    checked: 'today',
  },
  {
    name: 'Notifications',
    color: '#6fdcc0',
    x: 66,
    y: 85,
    explanation:
      'Emails and in-app alerts. Most alerts are grouped into a daily digest per project; only urgent ones are sent straight away.',
    lives: ['notify/', 'notify/templates/'],
    links: ['Billing', 'Users'],
    checked: 'today',
  },
  {
    name: 'Users',
    color: '#f08fb0',
    x: 32,
    y: 85,
    explanation: 'Accounts, profiles and notification preferences. Owns the customer record other topics refer to.',
    lives: ['users/'],
    links: ['Auth', 'Billing', 'Notifications'],
    checked: '5 days ago',
  },
];

const NS = 'http://www.w3.org/2000/svg';

export function mountUnderstand(root: HTMLElement) {
  const map = h('div', { class: 'un-map' });
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  const edges = new Map<string, SVGLineElement>();
  const byName = new Map(TOPICS.map((t) => [t.name, t]));
  for (const t of TOPICS)
    for (const l of t.links) {
      const key = [t.name, l].sort().join('|');
      if (edges.has(key)) continue;
      const o = byName.get(l)!;
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', String(t.x));
      line.setAttribute('y1', String(t.y));
      line.setAttribute('x2', String(o.x));
      line.setAttribute('y2', String(o.y));
      line.setAttribute('vector-effect', 'non-scaling-stroke');
      edges.set(key, line);
      svg.append(line);
    }
  map.append(svg);

  const nodes = TOPICS.map((t, i) => {
    const b = h(
      'button',
      { class: 'un-node', style: `left:${t.x}%;top:${t.y}%;--c:${t.color}` },
      h('i'),
      t.name,
    );
    b.addEventListener('click', () => {
      auto = false;
      select(i);
    });
    map.append(b);
    return b;
  });

  const card = h('div', { class: 'un-card' });
  root.append(h('div', { class: 'un-wrap' }, map, card));

  let current = 0;
  function select(i: number) {
    current = i;
    const t = TOPICS[i];
    nodes.forEach((n, k) => n.classList.toggle('active', k === i));
    edges.forEach((line, key) => line.classList.toggle('active', key.split('|').includes(t.name)));
    const links = t.links.map((name) => {
      const b = h('button', { class: 'un-link' }, name);
      b.addEventListener('click', () => {
        auto = false;
        select(TOPICS.findIndex((x) => x.name === name));
      });
      return b;
    });
    card.replaceChildren(
      h('div', { class: 'un-title' }, h('i', { style: `background:${t.color}` }), t.name),
      h('p', {}, t.explanation),
      h('div', { class: 'rv-label' }, 'Lives in'),
      h('div', {}, ...t.lives.map((p) => h('code', {}, p))),
      h('div', { class: 'rv-label' }, 'Connects to'),
      h('div', {}, ...links),
      h('div', { class: 'un-checked' }, `✓ Checked against the source ${t.checked}`),
    );
    card.classList.remove('fresh');
    void card.offsetWidth;
    card.classList.add('fresh');
  }

  let auto = !reducedMotion();
  select(2);
  visibleInterval(root, 4500, () => auto && select((current + 1) % TOPICS.length));
}
