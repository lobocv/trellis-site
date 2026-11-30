// Generates the fictional codebase the scene animates. Everything is seeded,
// so the layout is identical on every load. Nothing here is real Trellis data.

export type V3 = [number, number, number];

export const TOPIC_NAMES = [
  'API',
  'Auth',
  'Billing',
  'Search',
  'Storage',
  'Jobs',
  'Notifications',
  'Users',
];

// Topic positions on the diamond lattice, as (column, row). (i + j) is even
// for every node, so each one sits on a lattice crossing.
const NODES: [number, number][] = [
  [0, 2],
  [-2, 0],
  [0, 0],
  [2, 0],
  [-3, -1],
  [-1, -1],
  [1, -1],
  [3, -1],
];

export const SPACING_X = 2.6;
export const SPACING_Y = 2.3;
export const LATTICE_Z = -0.8;

// Refs between topics (indices into TOPIC_NAMES).
export const REFS: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [3, 7], [1, 2],
];

// The proposal from Acts 3 and 4 lands in these topics and adds these refs.
export const PROPOSAL_TOPICS = [3, 5, 6];
export const NEW_REFS: [number, number][] = [[3, 5], [5, 6]];
export const KNOT: V3 = [5.5, 3.4, 2.5];

export interface Graph {
  n: number; // code particles
  m: number; // proposal particles
  chaos: Float32Array;
  structured: Float32Array;
  topic: Uint8Array;
  stray: Uint8Array;
  chaosCenters: V3[];
  chaosRadius: number[];
  centers: V3[];
  lattice: Float32Array; // line segment pairs
  propStart: Float32Array;
  propKnot: Float32Array;
  propTarget: Float32Array;
  propTopic: Uint8Array;
  propTrimmed: Uint8Array;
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

export function buildGraph(seed = 7, n = 2400, m = 360): Graph {
  const rand = mulberry32(seed);
  const gauss = () => {
    const u = Math.max(rand(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  const K = TOPIC_NAMES.length;

  // Chaos: particles clumped around random blobs, like a codebase that grew
  // without a plan.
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

  // Regions: k-means over the chaos positions, so Act 1 can outline topics
  // without moving anything.
  const topic = new Uint8Array(n);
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
        const dx = chaos[p * 3] - cc[k][0];
        const dy = chaos[p * 3 + 1] - cc[k][1];
        const dz = chaos[p * 3 + 2] - cc[k][2];
        const d = dx * dx + dy * dy + dz * dz;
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

  // Match each region to the lattice node nearest it, so particles travel
  // short, coherent paths in Act 2.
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
    chaosRadius[topic[p]] +=
      (chaos[p * 3] - c[0]) ** 2 + (chaos[p * 3 + 1] - c[1]) ** 2 + (chaos[p * 3 + 2] - c[2]) ** 2;
    counts[topic[p]]++;
  }
  for (let k = 0; k < K; k++) chaosRadius[k] = Math.sqrt(chaosRadius[k] / Math.max(counts[k], 1));

  const centers = Array.from({ length: K }, (_, k) => nodePos(k));
  const structured = new Float32Array(n * 3);
  const stray = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const c = centers[topic[p]];
    for (let a = 0; a < 3; a++) structured[p * 3 + a] = c[a] + gauss() * 0.42;
    stray[p] = rand() < 0.14 ? 1 : 0;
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

  // Proposal particles.
  const propStart = new Float32Array(m * 3);
  const propKnot = new Float32Array(m * 3);
  const propTarget = new Float32Array(m * 3);
  const propTopic = new Uint8Array(m);
  const propTrimmed = new Uint8Array(m);
  for (let p = 0; p < m; p++) {
    const t = PROPOSAL_TOPICS[p % PROPOSAL_TOPICS.length];
    propTopic[p] = t;
    propTrimmed[p] = rand() < 0.4 ? 1 : 0;
    const kx = KNOT[0] + gauss() * 0.75;
    const ky = KNOT[1] + gauss() * 0.75;
    const kz = KNOT[2] + gauss() * 0.75;
    propKnot.set([kx, ky, kz], p * 3);
    propStart.set([kx + 12 + rand() * 4, ky + 5 + rand() * 2, kz - 2], p * 3);
    const c = centers[t];
    // Land on the side of the cluster facing the knot, so new growth reads.
    propTarget.set([c[0] + 0.35 + gauss() * 0.35, c[1] + 0.3 + gauss() * 0.35, c[2] + 0.4 + gauss() * 0.3], p * 3);
  }

  return {
    n,
    m,
    chaos,
    structured,
    topic,
    stray,
    chaosCenters,
    chaosRadius,
    centers,
    lattice: new Float32Array(seg),
    propStart,
    propKnot,
    propTarget,
    propTopic,
    propTrimmed,
  };
}
