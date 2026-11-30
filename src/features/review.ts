// Reduced cognitive effort: the same change as a wall of diff, and as the
// handful of rows Trellis turns it into. Each row opens into enough to act
// on: a summary, the key changes and where they live, the guidance it
// follows, checks and risk, and a decision.

import { h, reducedMotion, visibleInterval } from './util';

const DIFF = [
  ['@', '@@ billing/charge.go:118 @@'],
  ['-', 'if err := s.gateway.Charge(ctx, c); err != nil {'],
  ['+', 'if err := s.chargeWithRetry(ctx, c, 1); err != nil {'],
  ['+', '    s.metrics.Inc("charge.final_failure")'],
  [' ', '    return s.notifyFailure(ctx, c, err)'],
  ['@', '@@ search/handler.go:42 @@'],
  ['-', 'results, err := s.index.Query(ctx, q)'],
  ['+', 'page, err := s.index.QueryPage(ctx, q, cursor, 20)'],
  ['+', 'w.Header().Set("Link", page.NextLink())'],
  ['@', '@@ notify/digest.go:77 @@'],
  ['+', 'func (d *Digest) GroupByProject(alerts []Alert) map[string][]Alert {'],
  ['+', '    out := make(map[string][]Alert, len(alerts))'],
  ['+', '    for _, a := range alerts {'],
  ['+', '        out[a.ProjectID] = append(out[a.ProjectID], a)'],
  ['@', '@@ billing/charge_test.go:201 @@'],
  ['+', 'func TestChargeRetriesOnceBeforeNotify(t *testing.T) {'],
  ['-', '    t.Skip("flaky")'],
  ['@', '@@ search/index.go:310 @@'],
  ['+', 'func (i *Index) QueryPage(ctx context.Context, q Query, c Cursor, n int) (Page, error) {'],
];

type Guide = 'Rule' | 'Architecture' | 'Vision' | 'Explanation';
interface Row {
  topic: string;
  color: string;
  change: string;
  why: string;
  summary: string;
  changes: [string, string][]; // what, where
  guidance: [Guide, string][];
  checks: string;
  risk: 'Low' | 'Medium' | 'High';
  riskNote: string;
  decided?: string; // set when the risk setting already decided it
}

const ROWS: Row[] = [
  {
    topic: 'Billing',
    color: '#c6e36b',
    change: 'Failed charges retry once before the customer is emailed',
    why: 'Fewer false payment alerts',
    summary:
      'Charges that fail with a temporary error are retried once, 30 seconds later, before the customer gets a payment-failed email. Declined or expired cards still email straight away.',
    changes: [
      ['Retry once on timeouts and gateway errors, never on declines', 'billing/charge.go'],
      ['Payment-failed email only after the final attempt', 'billing/notify.go'],
      ['The retry reuses the original idempotency key', 'billing/charge.go'],
      ['Flaky skipped test replaced by a deterministic retry test', 'billing/charge_test.go'],
    ],
    guidance: [
      ['Rule', 'Notify only on final failure'],
      ['Rule', 'Payments are idempotent'],
    ],
    checks: '12 tests pass, 1 new',
    risk: 'Medium',
    riskNote: 'Touches money movement',
  },
  {
    topic: 'Search',
    color: '#8fb8ff',
    change: 'Results load 20 at a time, the rest on scroll',
    why: 'Follows the paging layer in the architecture',
    summary:
      'The results page asks for 20 matches at a time and fetches more as you scroll, instead of loading every match up front. The first page of a large search drops from about 4s to under 300ms.',
    changes: [
      ['Index queries take a cursor and a page size', 'search/index.go'],
      ['Handler returns a link to the next page', 'search/handler.go'],
      ['Results page requests the next page on scroll', 'web/results.tsx'],
    ],
    guidance: [['Architecture', 'List endpoints page with cursors']],
    checks: '31 tests pass, 4 new',
    risk: 'Low',
    riskNote: 'Read-only, behind the existing API',
    decided: 'Approved by your risk setting',
  },
  {
    topic: 'Notifications',
    color: '#6fdcc0',
    change: 'Digest emails group alerts by project',
    why: 'Vision: less noise for the reader',
    summary:
      'Digest emails list alerts under a heading per project, with a count for each, instead of one long list in time order.',
    changes: [
      ['Alerts grouped by project before rendering', 'notify/digest.go'],
      ['Template shows a heading and count per project', 'notify/templates/digest.html'],
      ['"How digests are built" explanation updated', 'Notifications'],
    ],
    guidance: [
      ['Vision', 'Fewer, calmer notifications'],
      ['Explanation', 'How digests are built'],
    ],
    checks: '8 tests pass, 2 new, preview rendered',
    risk: 'Low',
    riskNote: 'Email layout only',
  },
];

function detail(r: Row, onDecide: () => void) {
  const decision = h('div', { class: 'rv-decide' });
  if (r.decided) {
    decision.append(h('span', { class: 'rv-done' }, `✓ ${r.decided}`));
  } else {
    const approve = h('button', { class: 'rv-btn primary' }, 'Approve');
    const changes = h('button', { class: 'rv-btn' }, 'Request changes');
    const settle = (text: string) => (e: Event) => {
      e.stopPropagation();
      decision.replaceChildren(h('span', { class: 'rv-done' }, text));
      onDecide();
    };
    approve.addEventListener('click', settle('✓ Approved'));
    changes.addEventListener('click', settle('↺ Sent back with your note'));
    decision.append(approve, changes);
  }
  return h(
    'div',
    { class: 'rv-detail' },
    h('p', { class: 'rv-summary' }, r.summary),
    h('div', { class: 'rv-label' }, 'Key changes'),
    h(
      'ul',
      { class: 'rv-changes' },
      ...r.changes.map(([what, where]) => h('li', {}, h('span', {}, what), h('code', {}, where))),
    ),
    h(
      'div',
      { class: 'rv-meta' },
      h(
        'div',
        {},
        h('div', { class: 'rv-label' }, 'Follows'),
        ...r.guidance.map(([kind, name]) => h('span', { class: `rv-guide g-${kind.toLowerCase()}` }, h('b', {}, kind), name)),
      ),
      h(
        'div',
        {},
        h('div', { class: 'rv-label' }, 'Checks'),
        h('span', { class: 'rv-check' }, `✓ ${r.checks}`),
        h('div', { class: 'rv-label' }, 'Risk'),
        h('span', { class: `rv-risk r-${r.risk.toLowerCase()}` }, r.risk), ` ${r.riskNote}`,
      ),
    ),
    decision,
  );
}

export function mountReview(root: HTMLElement) {
  const raw = h('button', { class: 'seg', 'aria-pressed': 'true' }, 'Raw diff');
  const tr = h('button', { class: 'seg trellis', 'aria-pressed': 'false' }, 'With Trellis');
  const toggle = h('div', { class: 'segmented', role: 'group' }, raw, tr);

  const diff = h('div', { class: 'rv-diff' });
  const scroll = h('div', { class: 'rv-scroll' });
  for (let r = 0; r < 3; r++)
    for (const [kind, text] of DIFF)
      scroll.append(
        h(
          'div',
          { class: `rv-line k${kind === ' ' ? 'c' : kind === '@' ? 'h' : kind === '+' ? 'a' : 'd'}` },
          `${kind === '@' ? '' : kind} ${text}`,
        ),
      );
  diff.append(h('div', { class: 'rv-stat' }, '23 files changed, +812 −340'), scroll);

  const list = h('div', { class: 'rv-rows' });
  const rows: HTMLElement[] = [];
  for (const r of ROWS) {
    const head = h(
      'button',
      { class: 'rv-head', 'aria-expanded': 'false' },
      h('span', { class: 'rv-topic' }, h('i', { style: `background:${r.color}` }), r.topic),
      h('span', { class: 'rv-change' }, r.change),
      h('span', { class: 'rv-why' }, r.why),
      h('span', { class: 'rv-chev', 'aria-hidden': 'true' }, '›'),
    );
    const row = h('div', { class: 'rv-row' }, head, detail(r, takeOver));
    // One row open at a time.
    head.addEventListener('click', () => {
      takeOver();
      const open = head.getAttribute('aria-expanded') !== 'true';
      rows.forEach((o) => o.firstElementChild!.setAttribute('aria-expanded', 'false'));
      head.setAttribute('aria-expanded', String(open));
    });
    rows.push(row);
    list.append(row);
  }
  list.append(h('div', { class: 'rv-foot' }, '3 changes · open one to review it'));

  const stage = h('div', { class: 'rv-stage' }, diff, list);
  root.append(toggle, stage);

  // Auto-play: raw diff, then the rows, then the first row opened.
  let step = 0;
  function show(which: 'raw' | 'trellis') {
    stage.dataset.view = which;
    raw.setAttribute('aria-pressed', String(which === 'raw'));
    tr.setAttribute('aria-pressed', String(which === 'trellis'));
  }
  function openFirst(open: boolean) {
    rows.forEach((o, i) => o.firstElementChild!.setAttribute('aria-expanded', String(open && i === 0)));
  }
  let auto = !reducedMotion();
  function takeOver() {
    auto = false;
  }
  raw.addEventListener('click', () => (takeOver(), show('raw')));
  tr.addEventListener('click', () => (takeOver(), show('trellis')));
  show(reducedMotion() ? 'trellis' : 'raw');
  visibleInterval(root, 3800, () => {
    if (!auto) return;
    step = (step + 1) % 3;
    show(step === 0 ? 'raw' : 'trellis');
    openFirst(step === 2);
  });
}
