// Generates the fictional codebase the scene animates. Everything is seeded,
// so the layout is identical on every load. Nothing here is real Trellis data.

export type V3 = [number, number, number];

export const TOPIC_NAMES = ['API', 'Auth', 'Billing', 'Search', 'Storage', 'Jobs', 'Notifications', 'Users'];

// Lenses: the resting formation, then one per kind of guidance. Every topic
// takes the same formation under a lens, which is what shows that guidance
// crosses the whole product.
export const LENSES = ['rest', 'arch', 'rules', 'vision', 'expl'] as const;
export type Lens = (typeof LENSES)[number];

// Topic positions on the diamond lattice, as (column, row).
const NODES: [number, number][] = [
  [0, 2], [-2, 0], [0, 0], [2, 0], [-3, -1], [-1, -1], [1, -1], [3, -1],
];

export const SPACING_X = 2.7;
export const SPACING_Y = 2.4;
export const LATTICE_Z = -1.2;
export const LAYER_Y = [-0.42, 0, 0.42];
export const VISION_DIR: V3 = norm([0.35, 1, 0.2]);

export const REFS: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [3, 7], [1, 2],
];

// The proposal in Acts 3 and 4 lands in these topics and adds these refs.
export const PROPOSAL_TOPICS = [3, 5, 6];
export const NEW_REFS: [number, number][] = [[3, 5], [5, 6]];
export const KNOT: V3 = [4.8, 2.8, 2.2];

export interface Graph {
  n: number; // code particles
  m: number; // proposal particles
  chaos: Float32Array;
  topic: Uint8Array; // for proposal particles: the topic a survivor joins
  // Per lens: local offset from the topic centre, (n + m) * 3.
  off: Record<Lens, Float32Array>;
  // Per lens: highlight phase, (n + m). -1 means never highlighted.
  phase: Record<Lens, Float32Array>;
  chaosCenters: V3[];
  chaosRadius: number[];
  centers: V3[];
  lattice: Float32Array;
  propStart: Float32Array;
  propKnot: Float32Array;
  propAligned: Float32Array;
  propTrimmed: Uint8Array;
  propPhase: Float32Array; // position along its vision stream, for the pulse
}

function norm(v: V3): V3 {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nodePos(k: number): V3 {
  const [i, j] = NODES[k];
  return [i * SPACING_X, j * SPACING_Y, 0];
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const fract = (x: number) => x - Math.floor(x);

// Formations. Each maps (rank i of N) to a local offset and a highlight phase.

function rest(i: number, N: number): [V3, number] {
  const y = 1 - (2 * (i + 0.5)) / N;
  const r = Math.sqrt(1 - y * y);
  const th = i * GOLDEN;
  const rad = 0.95 * (0.72 + 0.28 * fract(i * 0.618034));
  return [[Math.cos(th) * r * rad, y * rad, Math.sin(th) * r * rad], -1];
}

function arch(i: number, N: number): [V3, number] {
  const layer = i % 3;
  const j = Math.floor(i / 3);
  const M = Math.ceil(N / 3);
  const r = 0.95 * Math.sqrt((j + 0.5) / M);
  const th = j * GOLDEN;
  return [[Math.cos(th) * r, LAYER_Y[layer], Math.sin(th) * r], layer === 1 ? 0 : -1];
}

// An even lattice clipped to a sphere: ordered, but with a round silhouette.
// Uses the face-centred cubic lattice (a + b + c even), which looks less boxy
// than a plain grid. The N points nearest the centre are kept.
const rulesCache = new Map<number, V3[]>();
function rulesPoints(N: number): V3[] {
  const hit = rulesCache.get(N);
  if (hit) return hit;
  let r = 2;
  let pts: V3[] = [];
  for (;;) {
    pts = [];
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++)
        for (let c = -r; c <= r; c++)
          if (((a + b + c) & 1) === 0 && a * a + b * b + c * c <= r * r) pts.push([a, b, c]);
    if (pts.length >= N) break;
    r++;
  }
  // Nearest first. Every shell inside the last one is kept whole; the last,
  // partly filled shell is spread evenly over the sphere (farthest point
  // sampling), so the silhouette stays round instead of lopsided.
  const d2 = (p: V3) => p[0] ** 2 + p[1] ** 2 + p[2] ** 2;
  pts.sort((p, q) => d2(p) - d2(q));
  const D = d2(pts[N - 1]);
  const out = pts.filter((p) => d2(p) < D);
  const shell = pts.filter((p) => d2(p) === D);
  const gap = shell.map(() => Infinity);
  let pick = 0;
  while (out.length < N) {
    const s = shell[pick];
    out.push(s);
    gap[pick] = -1;
    let best = -1;
    for (let i = 0; i < shell.length; i++) {
      if (gap[i] < 0) continue;
      gap[i] = Math.min(gap[i], (shell[i][0] - s[0]) ** 2 + (shell[i][1] - s[1]) ** 2 + (shell[i][2] - s[2]) ** 2);
      if (best < 0 || gap[i] > gap[best]) best = i;
    }
    pick = best;
  }
  const far = Math.sqrt(Math.max(...out.map((p) => p[0] ** 2 + p[1] ** 2 + p[2] ** 2)));
  const scaled = out.map((p) => p.map((v) => (v / far) * 0.95) as V3);
  rulesCache.set(N, scaled);
  return scaled;
}
function rules(i: number, N: number): [V3, number] {
  return [rulesPoints(N)[i], 0];
}

// Parallel streams along VISION_DIR. Phase is the position along the stream.
const vu = norm([1, -VISION_DIR[0] / VISION_DIR[1], 0]);
const vw: V3 = norm([
  VISION_DIR[1] * vu[2] - VISION_DIR[2] * vu[1],
  VISION_DIR[2] * vu[0] - VISION_DIR[0] * vu[2],
  VISION_DIR[0] * vu[1] - VISION_DIR[1] * vu[0],
]);
function vision(i: number, N: number, scale = 1): [V3, number] {
  const streams = 14;
  const l = i % streams;
  const per = Math.ceil(N / streams);
  const t = (Math.floor(i / streams) + 0.5) / per;
  const ring = l < 6 ? 0.25 : 0.6;
  const th = (l / (l < 6 ? 6 : 8)) * Math.PI * 2;
  const along = (t - 0.5) * 2.1;
  const o: V3 = [0, 0, 0];
  for (let a = 0; a < 3; a++)
    o[a] = (Math.cos(th) * ring * vu[a] + Math.sin(th) * ring * vw[a] + along * VISION_DIR[a]) * scale;
  return [o, t];
}

// Explanations: the topics form one network. Each topic keeps a dense core;
// the rest of its dots stream out along curved paths toward every topic it
// links to and meet that topic's dots halfway, so every path is built from
// both ends. A few short dead-end branches point away from the links. This
// formation is in world space around the topic centre and doesn't rotate,
// so the paths stay joined.
//
// Phases: >= 2 is the steadily lit core, -1 never lights, and anything in
// [0, 1) is a position along a path, so a pulse can travel through it.
export const EXPL_CORE = 2;
const ALL_REFS: [number, number][] = [...REFS, ...NEW_REFS];

function bezier(a: V3, c: V3, b: V3, t: number): V3 {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
    u * u * a[2] + 2 * u * t * c[2] + t * t * b[2],
  ];
}

// The shared path for ref r, from centre A to centre B.
function pathPoint(r: number, A: V3, B: V3, t: number, strand: number): V3 {
  const dx = B[0] - A[0];
  const dy = B[1] - A[1];
  const len = Math.hypot(dx, dy);
  const px = -dy / len;
  const py = dx / len;
  const bow = (r % 2 ? 1 : -1) * 0.12 * len;
  const C: V3 = [(A[0] + B[0]) / 2 + px * bow, (A[1] + B[1]) / 2 + py * bow, 0.9];
  const p = bezier(A, C, B, t);
  // Two loosely twisted strands with a slow wobble.
  const twist = Math.sin(t * Math.PI * 5 + r * 1.3 + strand * Math.PI) * 0.035;
  const wob = Math.sin(t * Math.PI * 3 + r * 2.1) * 0.03;
  return [p[0] + px * (twist + wob), p[1] + py * (twist + wob), p[2] + Math.cos(t * Math.PI * 5 + strand * Math.PI) * 0.03];
}

function explTopic(k: number, N: number, centers: V3[], rand: () => number): [V3, number][] {
  const out: [V3, number][] = [];
  const C = centers[k];
  const links = ALL_REFS.map((ref, r) => ({ ref, r })).filter(({ ref }) => ref[0] === k || ref[1] === k);
  const jitter = () => (rand() - 0.5) * 0.02;
  const linkDirs: V3[] = links.map(({ ref }) => {
    const O = centers[ref[0] === k ? ref[1] : ref[0]];
    return norm([O[0] - C[0], O[1] - C[1], 0.0001]);
  });
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // Core: a lumpy blob rather than a ball, swelling toward each link like
  // the base of a dendrite. The lumps are seeded per topic.
  const coreN = Math.round(N * 0.2);
  const ph = [rand() * 6.3, rand() * 6.3, rand() * 6.3];
  for (let i = 0; i < coreN; i++) {
    const [o] = rest(i, coreN);
    const l = Math.hypot(...o);
    const d: V3 = [o[0] / l, o[1] / l, o[2] / l];
    const lump = 0.2 * Math.sin(3 * d[0] + ph[0]) * Math.sin(2.6 * d[1] + ph[1]) + 0.14 * Math.sin(4 * d[2] + 2 * d[0] + ph[2]);
    const pull = 0.5 * Math.max(0, ...linkDirs.map((L) => dot(d, L))) ** 4;
    const sc = 0.34 * (1 + lump + pull);
    out.push([[o[0] * sc, o[1] * sc, o[2] * sc * 0.8], EXPL_CORE]);
  }

  // Paths: this topic builds its half of each, from its core to the middle.
  // Dots are shared in proportion to length, so long paths stay as dense as
  // short ones.
  const budget = Math.round(N * 0.58);
  const lens = links.map(({ ref }) => Math.hypot(centers[ref[1]][0] - centers[ref[0]][0], centers[ref[1]][1] - centers[ref[0]][1]));
  const totalLen = lens.reduce((x, y) => x + y, 0);
  for (const [li, { ref, r }] of links.entries()) {
    const [a, b] = ref;
    const A = centers[a];
    const B = centers[b];
    const fromA = k === a;
    const len = lens[li];
    // Capped, so a topic with a single link doesn't pack it solid; the
    // spare dots go to the dead-end branches.
    const count = Math.min(Math.floor((budget * len) / totalLen), Math.round(len * 14));
    const twigEvery = 12;
    for (let j = 0; j < count; j++) {
      const f = (j + 0.5) / count;
      // Global path parameter: 0 at A, 1 at B; this half runs core to middle.
      const t = fromA ? 0.08 + f * 0.42 : 0.92 - f * 0.42;
      let p = pathPoint(r, A, B, t, j % 2);
      if (j % twigEvery === twigEvery - 1) {
        // A short side twig off the path.
        const q = pathPoint(r, A, B, t + 0.01, 0);
        const dx = q[0] - p[0];
        const dy = q[1] - p[1];
        const l = Math.hypot(dx, dy) || 1;
        const side = rand() < 0.5 ? 1 : -1;
        const reach = 0.05 + rand() * 0.1;
        p = [p[0] - (dy / l) * reach * side, p[1] + (dx / l) * reach * side, p[2] + (rand() - 0.5) * 0.1];
        out.push([[p[0] - C[0] + jitter(), p[1] - C[1] + jitter(), p[2] - C[2] + jitter()], -1]);
        continue;
      }
      out.push([[p[0] - C[0] + jitter(), p[1] - C[1] + jitter(), p[2] - C[2] + jitter()], (t + r * 0.37) % 1]);
    }
  }

  // Dead-end branches with whatever is left, pointing away from the links
  // and mostly in the plane of the page. They reach well past the core and
  // fork at the end, thinning out, so they read as reaching broadly.
  const left = N - out.length;
  const cands: V3[] = [];
  for (let i = 0; i < 18; i++) {
    const y = 1 - (2 * (i + 0.5)) / 18;
    const rr = Math.sqrt(1 - y * y);
    cands.push([Math.cos(i * GOLDEN) * rr, y, Math.sin(i * GOLDEN) * rr]);
  }
  const score = (d: V3) => Math.max(-1, ...linkDirs.map((l) => dot(d, l))) + Math.abs(d[2]) * 0.8;
  const dirs = cands.sort((p, q) => score(p) - score(q)).slice(0, 4);
  const branches = dirs.map((d) => {
    const side = norm(Math.abs(d[2]) > 0.95 ? [1, 0, 0] : [-d[1], d[0], 0.0001]);
    return { d, side, reach: 1.5 + rand() * 0.7, bend: (rand() - 0.5) * 0.6 };
  });
  for (let i = 0; i < left; i++) {
    const { d, side, reach, bend } = branches[i % branches.length];
    const j = Math.floor(i / branches.length);
    const f = (j + 0.5) / Math.ceil(left / branches.length);
    const along = 0.28 + reach * f ** 1.3;
    const fork = f > 0.55 ? (j % 2 ? 1 : -1) * (f - 0.55) * 0.9 : 0;
    const off = bend * Math.sin(f * Math.PI) + fork + Math.sin(f * 14 + j) * 0.025;
    out.push([
      [d[0] * along + side[0] * off + jitter(), d[1] * along + side[1] * off + jitter(), d[2] * along + side[2] * off + jitter()],
      f * 0.5,
    ]);
  }
  return out.slice(0, N);
}

const FORMS: Record<Exclude<Lens, 'expl'>, (i: number, N: number) => [V3, number]> = { rest, arch, rules, vision };

export function buildGraph(seed = 7, n = 2400, m = 360): Graph {
  const rand = mulberry32(seed);
  const gauss = () => {
    const u = Math.max(rand(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const K = TOPIC_NAMES.length;
  const total = n + m;

  // Chaos: particles clumped around random blobs.
  const blobs: V3[] = Array.from({ length: 28 }, () => [
    (rand() * 2 - 1) * 8.5,
    (rand() * 2 - 1) * 4.5,
    (rand() * 2 - 1) * 4,
  ]);
  const chaos = new Float32Array(n * 3);
  for (let p = 0; p < n; p++) {
    const b = blobs[Math.floor(rand() * blobs.length)];
    for (let a = 0; a < 3; a++) chaos[p * 3 + a] = b[a] + gauss() * 1.3;
  }

  // Regions: k-means over chaos positions, so Act 1 can map without moving.
  const topic = new Uint8Array(total);
  let cc: V3[] = Array.from({ length: K }, (_, k) => {
    const p = Math.floor((k / K) * n);
    return [chaos[p * 3], chaos[p * 3 + 1], chaos[p * 3 + 2]];
  });
  for (let iter = 0; iter < 8; iter++) {
    const sum = Array.from({ length: K }, () => [0, 0, 0, 0]);
    for (let p = 0; p < n; p++) {
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < K; k++) {
        const d = (chaos[p * 3] - cc[k][0]) ** 2 + (chaos[p * 3 + 1] - cc[k][1]) ** 2 + (chaos[p * 3 + 2] - cc[k][2]) ** 2;
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      topic[p] = best;
      sum[best][0] += chaos[p * 3];
      sum[best][1] += chaos[p * 3 + 1];
      sum[best][2] += chaos[p * 3 + 2];
      sum[best][3]++;
    }
    cc = sum.map((s, k) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cc[k]));
  }

  // Match regions to the nearest lattice node, so Act 2 paths are short.
  const regionToNode = new Array<number>(K).fill(-1);
  const used = new Set<number>();
  const pairs: [number, number, number][] = [];
  for (let r = 0; r < K; r++)
    for (let k = 0; k < K; k++) {
      const np = nodePos(k);
      pairs.push([r, k, (cc[r][0] - np[0]) ** 2 + (cc[r][1] - np[1]) ** 2]);
    }
  pairs.sort((a, b) => a[2] - b[2]);
  for (const [r, k] of pairs) {
    if (regionToNode[r] !== -1 || used.has(k)) continue;
    regionToNode[r] = k;
    used.add(k);
  }
  for (let p = 0; p < n; p++) topic[p] = regionToNode[topic[p]];
  const chaosCenters: V3[] = new Array(K);
  for (let r = 0; r < K; r++) chaosCenters[regionToNode[r]] = cc[r];

  const chaosRadius = new Array<number>(K).fill(0);
  const counts = new Array<number>(K).fill(0);
  for (let p = 0; p < n; p++) {
    const c = chaosCenters[topic[p]];
    chaosRadius[topic[p]] += (chaos[p * 3] - c[0]) ** 2 + (chaos[p * 3 + 1] - c[1]) ** 2 + (chaos[p * 3 + 2] - c[2]) ** 2;
    counts[topic[p]]++;
  }
  for (let k = 0; k < K; k++) chaosRadius[k] = Math.sqrt(chaosRadius[k] / Math.max(counts[k], 1));


  // Proposal particles: about 40% are trimmed, survivors join a topic.
  const propTrimmed = new Uint8Array(m);
  for (let q = 0; q < m; q++) {
    propTrimmed[q] = rand() < 0.4 ? 1 : 0;
    topic[n + q] = PROPOSAL_TOPICS[q % PROPOSAL_TOPICS.length];
  }

  // Formations. Members of a topic are its kept code particles plus the
  // proposal survivors that will join it, shuffled so the survivors' slots
  // are gaps spread through the formation until Act 4 fills them.
  const centers = Array.from({ length: K }, (_, k) => nodePos(k));
  const off = {} as Record<Lens, Float32Array>;
  const phase = {} as Record<Lens, Float32Array>;
  for (const l of LENSES) {
    off[l] = new Float32Array(total * 3);
    phase[l] = new Float32Array(total).fill(-1);
  }
  for (let k = 0; k < K; k++) {
    const members: number[] = [];
    for (let p = 0; p < n; p++) if (topic[p] === k) members.push(p);
    for (let q = 0; q < m; q++) if (topic[n + q] === k && !propTrimmed[q]) members.push(n + q);
    for (let i = members.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [members[i], members[j]] = [members[j], members[i]];
    }
    const N = members.length;
    const explForm = explTopic(k, N, centers, rand);
    members.forEach((p, i) => {
      for (const l of LENSES) {
        const [o, ph] = l === 'expl' ? explForm[i] : FORMS[l](i, N);
        off[l].set(o, p * 3);
        phase[l][p] = ph;
      }
    });
  }

  // Diamond lattice behind the topics.
  const seg: number[] = [];
  for (let i = -4; i <= 4; i++)
    for (let j = -3; j <= 3; j++) {
      if ((i + j) % 2 !== 0) continue;
      for (const dj of [1, -1]) {
        const i2 = i + 1;
        const j2 = j + dj;
        if (i2 > 4 || j2 < -3 || j2 > 3) continue;
        seg.push(i * SPACING_X, j * SPACING_Y, LATTICE_Z, i2 * SPACING_X, j2 * SPACING_Y, LATTICE_Z);
      }
    }

  // Proposal knot: a loose cloud, and the aligned shape survivors take when
  // the vision lens assesses it.
  const propStart = new Float32Array(m * 3);
  const propKnot = new Float32Array(m * 3);
  const propAligned = new Float32Array(m * 3);
  const propPhase = new Float32Array(m);
  let fi = 0;
  const fitters = m - propTrimmed.reduce((a, b) => a + b, 0);
  for (let q = 0; q < m; q++) {
    const kx = KNOT[0] + gauss() * 0.75;
    const ky = KNOT[1] + gauss() * 0.75;
    const kz = KNOT[2] + gauss() * 0.75;
    propKnot.set([kx, ky, kz], q * 3);
    propStart.set([kx + 12 + rand() * 4, ky + 5 + rand() * 2, kz - 2], q * 3);
    if (!propTrimmed[q]) {
      const [o, ph] = vision(fi++, fitters, 0.9);
      propPhase[q] = ph;
      propAligned.set([KNOT[0] + o[0], KNOT[1] + o[1], KNOT[2] + o[2]], q * 3);
    } else {
      propAligned.set([kx, ky, kz], q * 3);
    }
  }

  return {
    n, m, chaos, topic, off, phase, chaosCenters, chaosRadius, centers,
    lattice: new Float32Array(seg), propStart, propKnot, propAligned, propTrimmed, propPhase,
  };
}
