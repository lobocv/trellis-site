// Reduced cognitive effort: the same change as a wall of diff, and as the
// handful of rows Trellis turns it into. Toggles on its own until the reader
// takes over.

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

const ROWS = [
  {
    topic: 'Billing',
    color: '#c6e36b',
    change: 'Failed charges retry once before the customer is emailed',
    why: 'Fewer false payment alerts',
    detail: 'Rule: notify only on final failure · 4 files · 2 tests',
  },
  {
    topic: 'Search',
    color: '#8fb8ff',
    change: 'Results load 20 at a time, the rest on scroll',
    why: 'Follows the paging layer in the architecture',
    detail: 'Architecture: list endpoints page with cursors · 6 files',
  },
  {
    topic: 'Notifications',
    color: '#6fdcc0',
    change: 'Digest emails group alerts by project',
    why: 'Vision: less noise for the reader',
    detail: 'Explanation updated: how digests are built · 3 files',
  },
];

export function mountReview(root: HTMLElement) {
  const raw = h('button', { class: 'seg', 'aria-pressed': 'true' }, 'Raw diff');
  const tr = h('button', { class: 'seg', 'aria-pressed': 'false' }, 'With Trellis');
  const toggle = h('div', { class: 'segmented', role: 'group' }, raw, tr);

  const diff = h('div', { class: 'rv-diff' });
  const scroll = h('div', { class: 'rv-scroll' });
  for (let r = 0; r < 3; r++)
    for (const [kind, text] of DIFF)
      scroll.append(h('div', { class: `rv-line k${kind === ' ' ? 'c' : kind === '@' ? 'h' : kind === '+' ? 'a' : 'd'}` }, `${kind === '@' ? '' : kind} ${text}`));
  diff.append(h('div', { class: 'rv-stat' }, '23 files changed, +812 −340'), scroll);

  const list = h('div', { class: 'rv-rows' });
  for (const r of ROWS) {
    const row = h(
      'button',
      { class: 'rv-row', 'aria-expanded': 'false' },
      h('span', { class: 'rv-topic' }, h('i', { style: `background:${r.color}` }), r.topic),
      h('span', { class: 'rv-change' }, r.change),
      h('span', { class: 'rv-why' }, r.why),
      h('span', { class: 'rv-detail' }, r.detail),
    );
    row.addEventListener('click', () => {
      row.setAttribute('aria-expanded', String(row.getAttribute('aria-expanded') !== 'true'));
      takeOver();
    });
    list.append(row);
  }
  list.append(h('div', { class: 'rv-foot' }, '3 changes · tap a row for the detail'));

  const stage = h('div', { class: 'rv-stage' }, diff, list);
  root.append(toggle, stage);

  let showing: 'raw' | 'trellis' = 'raw';
  function show(which: 'raw' | 'trellis') {
    showing = which;
    stage.dataset.view = which;
    raw.setAttribute('aria-pressed', String(which === 'raw'));
    tr.setAttribute('aria-pressed', String(which === 'trellis'));
  }
  let auto = !reducedMotion();
  const takeOver = () => (auto = false);
  raw.addEventListener('click', () => (takeOver(), show('raw')));
  tr.addEventListener('click', () => (takeOver(), show('trellis')));
  show(reducedMotion() ? 'trellis' : 'raw');
  visibleInterval(root, 4200, () => auto && show(showing === 'raw' ? 'trellis' : 'raw'));
}
