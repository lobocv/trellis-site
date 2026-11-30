// Guidance, not prompts: one story, top to bottom. A task comes in, Trellis
// reads through your guidance docs (grouped as vision, architecture and
// rules), keeps the ones that apply, and turns them into a plan for the
// agents where each step says which doc it follows. Starts when it scrolls
// into view, then loops with a long hold on the finished plan.

import { h, onVisible, reducedMotion, visibleInterval } from './util';

type Group = 'Vision' | 'Architecture' | 'Rules';
const DOCS: { id: string; group: Group; title: string; applies: boolean }[] = [
  { id: 'calm', group: 'Vision', title: 'Fewer, calmer notifications', applies: true },
  { id: 'onboard', group: 'Vision', title: 'New users are set up in five minutes', applies: false },
  { id: 'events', group: 'Architecture', title: 'Parts talk through events, not direct calls', applies: true },
  { id: 'money', group: 'Architecture', title: 'Money moves only through Billing', applies: true },
  { id: 'once', group: 'Rules', title: 'Repeated events never cause duplicate work', applies: true },
  { id: 'session', group: 'Rules', title: 'Sessions expire after 30 idle minutes', applies: false },
];
const GROUPS: Group[] = ['Vision', 'Architecture', 'Rules'];

const TASK = 'Email customers when a refund lands';
// The run takes about 9s; the rest of the cycle holds the finished plan.
const CYCLE = 16000;

const PLAN: [string, string][] = [
  ["Listen for Billing's refund-settled event instead of calling Billing directly.", 'events'],
  ['Only read the refund here; never move money outside Billing.', 'money'],
  ['Send one email per refund, even if the event arrives twice.', 'once'],
  ['Add it to the daily digest unless the customer asked for instant emails.', 'calm'],
];

const DOC_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1.8h5.2L12.5 5v9.2H4z"/><path d="M9 1.8V5h3.5M6 8h4.5M6 10.5h4.5"/></svg>';

export function mountGuidance(root: HTMLElement) {
  const task = h('div', { class: 'gd-task' }, h('span', { class: 'gd-label' }, 'New task'), h('p', {}, TASK));
  const step1 = h('p', { class: 'gd-step' }, 'Trellis reads your guidance and keeps what applies');

  const docs = new Map<string, HTMLElement>();
  const groups = GROUPS.map((g) =>
    h(
      'div',
      { class: 'gd-group' },
      h('span', { class: 'gd-group-name' }, g),
      ...DOCS.filter((d) => d.group === g).map((d) => {
        const ic = h('span', { class: 'gd-icon' });
        ic.innerHTML = DOC_ICON;
        const el = h('div', { class: 'gd-doc' }, ic, h('span', {}, d.title));
        docs.set(d.id, el);
        return el;
      }),
    ),
  );
  const guidance = h('div', { class: 'gd-guidance' }, h('h4', {}, 'Guidance'), h('div', { class: 'gd-groups' }, ...groups));

  const step2 = h('p', { class: 'gd-step' }, 'and turns it into a plan for the agents');
  const steps = PLAN.map(([text, from]) =>
    h('li', {}, h('span', {}, text), h('span', { class: 'gd-from' }, `Follows: ${DOCS.find((d) => d.id === from)!.title}`)),
  );
  const plan = h('div', { class: 'gd-plan' }, h('span', { class: 'gd-label' }, 'Plan'), h('ol', {}, ...steps));

  root.append(h('div', { class: 'gd-wrap' }, task, step1, guidance, step2, plan));

  let timers: number[] = [];
  function run() {
    timers.forEach(clearTimeout);
    timers = [];
    const still = reducedMotion();
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, still ? 0 : ms));

    docs.forEach((el) => (el.className = 'gd-doc'));
    [task, step1, guidance, step2, plan, ...steps].forEach((el) => el.classList.remove('show'));

    at(300, () => task.classList.add('show'));
    at(1300, () => {
      step1.classList.add('show');
      guidance.classList.add('show');
    });
    // Read through the docs one at a time, keeping the ones that apply.
    DOCS.forEach((d, i) => {
      const el = docs.get(d.id)!;
      at(2200 + i * 550, () => el.classList.add('reading'));
      at(2200 + i * 550 + 450, () => {
        el.classList.remove('reading');
        el.classList.add(d.applies ? 'applies' : 'skipped');
      });
    });
    const planAt = 2200 + DOCS.length * 550 + 600;
    at(planAt, () => {
      step2.classList.add('show');
      plan.classList.add('show');
    });
    steps.forEach((s, i) => at(planAt + 400 + i * 800, () => s.classList.add('show')));
  }

  let played = false;
  onVisible(root, (v) => {
    if (v && !played) {
      played = true;
      run();
    }
  });
  if (!reducedMotion()) visibleInterval(root, CYCLE, run);
}
