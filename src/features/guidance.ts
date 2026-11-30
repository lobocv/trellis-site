// Guidance, not prompts: you write guidance once. For each agent task,
// Trellis picks the guidance that applies, turns it into instructions, and
// hands the agent the system context around the code it will touch.

import { h, reducedMotion, visibleInterval } from './util';

type Kind = 'Vision' | 'Architecture' | 'Rule';
const GUIDANCE: { id: string; kind: Kind; text: string }[] = [
  { id: 'calm', kind: 'Vision', text: 'Fewer, calmer notifications' },
  { id: 'paging', kind: 'Architecture', text: 'List endpoints page with cursors' },
  { id: 'money', kind: 'Architecture', text: 'Money moves only through Billing' },
  { id: 'idem', kind: 'Rule', text: 'Payments are idempotent' },
  { id: 'errors', kind: 'Rule', text: 'Return errors with context' },
  { id: 'session', kind: 'Rule', text: 'Sessions expire after 30 idle minutes' },
];

const TASKS: {
  name: string;
  uses: string[];
  instructions: string[];
  topics: string[];
  related: number;
}[] = [
  {
    name: 'List a customer’s invoices',
    uses: ['paging', 'errors'],
    instructions: [
      'Return invoices in pages of up to 50, with a cursor for the next page.',
      'Reuse the cursor helper the Search endpoints use.',
      'Wrap errors with the operation that failed.',
    ],
    topics: ['Billing', 'API'],
    related: 3,
  },
  {
    name: 'Email customers when a refund lands',
    uses: ['calm', 'money', 'idem', 'errors'],
    instructions: [
      'Trigger from the refund-settled event in Billing; never move money here.',
      'Send at most one email per refund, even if the event repeats.',
      'Fold it into the daily digest unless the customer opted in to instant emails.',
      'Wrap errors with the operation that failed.',
    ],
    topics: ['Billing', 'Notifications', 'Users'],
    related: 4,
  },
  {
    name: 'Fix logouts in the middle of checkout',
    uses: ['session', 'money', 'errors'],
    instructions: [
      'Count checkout activity as session activity; keep the 30-minute idle limit.',
      'Leave payment state in Billing; a lost session must not drop a charge.',
      'Wrap errors with the operation that failed.',
    ],
    topics: ['Auth', 'Billing'],
    related: 2,
  },
];

export function mountGuidance(root: HTMLElement) {
  const chips = TASKS.map((t, i) => {
    const b = h('button', { class: 'gd-task' }, t.name);
    b.addEventListener('click', () => {
      auto = false;
      run(i);
    });
    return b;
  });

  const items = new Map<string, HTMLElement>();
  const yours = h('div', { class: 'gd-col' }, h('div', { class: 'gd-col-head' }, 'You write, once'));
  for (const g of GUIDANCE) {
    const el = h('div', { class: `gd-item k-${g.kind.toLowerCase()}` }, h('b', {}, g.kind), g.text);
    items.set(g.id, el);
    yours.append(el);
  }

  const flow = h('div', { class: 'gd-flow', 'aria-hidden': 'true' }, h('span', {}, 'Trellis'));
  const out = h('ol', { class: 'gd-out' });
  const ctx = h('div', { class: 'gd-ctx' });
  const agent = h(
    'div',
    { class: 'gd-col agent' },
    h('div', { class: 'gd-col-head' }, 'The agent gets, when it asks'),
    out,
    ctx,
  );

  root.append(
    h('div', { class: 'gd-tasks' }, h('span', { class: 'gd-label' }, 'Agent task'), ...chips),
    h('div', { class: 'gd-cols' }, yours, flow, agent),
  );

  let timers: number[] = [];
  let current = 0;
  function run(i: number) {
    timers.forEach(clearTimeout);
    timers = [];
    current = i;
    const t = TASKS[i];
    const still = reducedMotion();
    chips.forEach((c, k) => c.classList.toggle('active', k === i));
    items.forEach((el, id) => el.classList.toggle('used', t.uses.includes(id)));
    flow.classList.remove('pulse');
    void flow.offsetWidth;
    flow.classList.add('pulse');
    out.replaceChildren();
    ctx.replaceChildren();
    // Instructions arrive one at a time, as if the agent pulled them in.
    t.instructions.forEach((text, k) =>
      timers.push(window.setTimeout(() => out.append(h('li', {}, text)), still ? 0 : 450 + k * 380)),
    );
    timers.push(
      window.setTimeout(
        () =>
          ctx.append(
            h('b', {}, 'System context '),
            ...t.topics.map((name) => h('span', { class: 'gd-topic' }, name)),
            ` + ${t.related} related topics, their refs and explanations`,
          ),
        still ? 0 : 450 + t.instructions.length * 380,
      ),
    );
  }

  let auto = !reducedMotion();
  run(0);
  visibleInterval(root, 6000, () => auto && run((current + 1) % TASKS.length));
}
