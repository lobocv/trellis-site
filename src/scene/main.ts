// Low-fidelity pass: CPU-updated points and lines, driven by a scroll-scrubbed
// GSAP timeline. The fidelity pass moves the per-particle work into shaders.

import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  buildGraph,
  EXPL_CORE,
  KNOT,
  LAYER_Y,
  LENSES,
  NEW_REFS,
  REFS,
  TOPIC_NAMES,
  VISION_DIR,
  type Lens,
  type V3,
} from './graph';

gsap.registerPlugin(ScrollTrigger);

type Guide = Exclude<Lens, 'rest'>;

const PALETTE = ['#7ee0a1', '#5cc8d6', '#c6e36b', '#8fb8ff', '#e0b56b', '#b59cf0', '#6fdcc0', '#f08fb0'];
const DIM = new THREE.Color('#3b4a44');
const AMBER = new THREE.Color('#ffc861');
const NEW = new THREE.Color('#eef6ff');
// Proposal dots that fail the vision check burn away in this.
const ATTACK = new THREE.Color('#ff2b1c');
const LENS_COLOR: Record<Guide, THREE.Color> = {
  arch: new THREE.Color('#9ad8ff'),
  rules: new THREE.Color('#ffd27a'),
  vision: new THREE.Color('#fff4cf'),
  expl: new THREE.Color('#d2bcff'),
};
const GUIDES: Guide[] = ['arch', 'rules', 'vision', 'expl'];

// Everything the timeline animates. Lens weights are blended; the resting
// formation fills whatever the guidance lenses leave.
const S = {
  drift: 1,
  map: 0,
  lattice: 0,
  structure: 0,
  legend: 0,
  arch: 0,
  rules: 0,
  vision: 0,
  expl: 0,
  propIn: 0,
  scan: 0,
  merge: 0,
  check: 0,
  newRefs: 0,
  explore: 0,
  tend: 0,
};

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const fract = (x: number) => x - Math.floor(x);
const bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));
const hash = (x: number) => fract(Math.sin(x * 12.9898) * 43758.5453);

// A point on the same lifted curve the refs are drawn with.
function onCurve(a: V3, b: V3, t: number, out: V3): V3 {
  const u = 1 - t;
  for (let i = 0; i < 3; i++) {
    const mid = (a[i] + b[i]) / 2 + (i === 2 ? 1.2 : 0);
    out[i] = u * u * a[i] + 2 * u * t * mid + t * t * b[i];
  }
  return out;
}

function softDot(stops: [number, number][]): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, a] of stops) grd.addColorStop(o, `rgba(255,255,255,${a})`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// The text sits in an inner span so it can be nudged (to keep labels from
// overlapping on phones) without fighting the position CSS2DRenderer sets.
function label(text: string, cls: string): CSS2DObject {
  const el = document.createElement('div');
  el.className = cls;
  const span = document.createElement('span');
  span.textContent = text;
  el.append(span);
  return new CSS2DObject(el);
}

function curve(a: V3, b: V3): number[] {
  const pts: number[] = [];
  const steps = 16;
  const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 1.2];
  for (let s = 0; s < steps; s++) {
    for (const t of [s / steps, (s + 1) / steps]) {
      const u = 1 - t;
      pts.push(
        u * u * a[0] + 2 * u * t * mid[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * mid[1] + t * t * b[1],
        u * u * a[2] + 2 * u * t * mid[2] + t * t * b[2],
      );
    }
  }
  return pts;
}

function lines(pts: number[], color: string | THREE.Color) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.LineSegments(geo, mat);
}

// Soft ribbons between pairs of points, in the XY plane, fading at the edges
// across their width and at both ends.
function bands(pairs: [V3, V3][], yOff: number, width: number, color: THREE.Color) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g2 = c.getContext('2d')!;
  const img = g2.createImageData(64, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const across = Math.exp(-(((y - 31.5) / 14) ** 2));
      const along = Math.min(1, x / 10, (63 - x) / 10);
      img.data.set([255, 255, 255, Math.round(255 * across * along)], (y * 64 + x) * 4);
    }
  g2.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);

  const pos: number[] = [];
  const uv: number[] = [];
  for (const [A, B] of pairs) {
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const len = Math.hypot(dx, dy);
    // Start and end at the edge of each topic, not its centre.
    const ux = dx / len;
    const uy = dy / len;
    const a = [A[0] + ux * 0.8, A[1] + yOff + uy * 0.8];
    const b = [B[0] - ux * 0.8, B[1] + yOff - uy * 0.8];
    const nx = -uy * (width / 2);
    const ny = ux * (width / 2);
    const quad = [
      [a[0] + nx, a[1] + ny, 0, 1], [a[0] - nx, a[1] - ny, 0, 0], [b[0] + nx, b[1] + ny, 1, 1],
      [b[0] + nx, b[1] + ny, 1, 1], [a[0] - nx, a[1] - ny, 0, 0], [b[0] - nx, b[1] - ny, 1, 0],
    ];
    for (const [x, y, u, v] of quad) {
      pos.push(x, y, 0);
      uv.push(u, v);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(geo, mat);
}

export function start(canvas: HTMLCanvasElement, labelLayer: HTMLElement, legend: HTMLElement) {
  const mobile = window.matchMedia('(max-width: 700px)').matches;
  const g = buildGraph(7, mobile ? 1600 : 2600, mobile ? 260 : 380);
  const total = g.n + g.m;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Phones get a higher cap: their screens are dense, and the scene is drawn
  // smaller there, so dots rendered at 1.75 and scaled up look soft.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 2.5 : 1.75));
  renderer.setClearColor('#0a0f0d');
  const labels = new CSS2DRenderer({ element: labelLayer });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#0a0f0d', 18, 42);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 19);
  const look = new THREE.Vector3();
  // The timeline moves this, not the camera. Each frame the camera sits along
  // the same line from `look`, pulled back by `pullBack` units on narrow
  // screens so the whole graph fits. A fixed amount, not a multiple, so close
  // shots pull back more than the wide one.
  const cam = camera.position.clone();
  const camOffset = new THREE.Vector3();
  let pullBack = 0;

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.enabled = false;
  // OrbitControls sets touch-action: none on the canvas, which stops a swipe
  // anywhere on the scene from scrolling the page. On touch screens, dragging
  // to look around is off and swipes scroll; the lens buttons still work.
  const touch = window.matchMedia('(pointer: coarse)').matches;
  canvas.style.touchAction = touch ? 'pan-y' : 'none';
  if (touch) {
    const hint = document.querySelector<HTMLElement>('.panel .hint');
    if (hint) hint.textContent = 'Pick a view below.';
  }

  // Particles: code and proposal in one buffer, one draw call.
  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pgeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pmat = new THREE.PointsMaterial({
    size: 0.16,
    // A harder, brighter core on phones, so small dots stay crisp.
    map: softDot(mobile ? [[0, 1], [0.4, 0.9], [0.65, 0.3], [1, 0]] : [[0, 1], [0.3, 0.7], [1, 0]]),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(pgeo, pmat));
  // Every point material, with its desktop size, so resize can scale them up
  // when the camera pulls back on portrait screens.
  const pointMats: THREE.PointsMaterial[] = [pmat];
  const baseSize = new Map<THREE.PointsMaterial, number>();

  // A second, larger and softer dot under each proposal dot. It only lights
  // while the vision scan passes, so hits read as a glow, not just a colour.
  const gpos = new Float32Array(g.m * 3);
  const gcol = new Float32Array(g.m * 3);
  const ggeo = new THREE.BufferGeometry();
  ggeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
  ggeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  const glow = new THREE.Points(
    ggeo,
    new THREE.PointsMaterial({
      size: 0.6,
      map: softDot([[0, 0.8], [0.25, 0.35], [1, 0]]),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  // Positions change every frame, so the bounds three.js computes once would
  // be stale (they'd be taken while the proposal is still off screen).
  glow.frustumCulled = false;
  scene.add(glow);
  pointMats.push(glow.material);

  // How far along the vision direction each proposal dot sits, 0 to 1. The
  // scan sweeps the proposal in this order, the same way the vision pulse
  // flows through the topics.
  const scanAt = new Float32Array(g.m);
  {
    let lo = Infinity;
    let hi = -Infinity;
    for (let q = 0; q < g.m; q++) {
      let v = 0;
      for (let a = 0; a < 3; a++) v += (g.propKnot[q * 3 + a] - KNOT[a]) * VISION_DIR[a];
      scanAt[q] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    for (let q = 0; q < g.m; q++) scanAt[q] = (scanAt[q] - lo) / (hi - lo);
  }
  const topicColors = PALETTE.map((c) => new THREE.Color(c));

  // Lattice, refs, new refs.
  const lattice = lines(Array.from(g.lattice), '#4d6d5c');
  const refPts = REFS.flatMap(([a, b]) => curve(g.centers[a], g.centers[b]));
  const refs = lines(refPts, '#8fcfae');
  const newRefPts = NEW_REFS.flatMap(([a, b]) => curve(g.centers[a], g.centers[b]));
  const newRefs = lines(newRefPts, '#ffe3a0');

  // Lens overlays that cross topics.
  // Architecture: one soft glowing band per ref, at the highlighted (middle)
  // layer, so the layer reads as continuing from topic to topic.
  const archBands = bands(
    REFS.map(([a, b]) => [g.centers[a], g.centers[b]] as [V3, V3]),
    LAYER_Y[1],
    0.22,
    LENS_COLOR.arch,
  );
  scene.add(lattice, refs, newRefs, archBands);

  // Topic glows: soft halos instead of hard outlines.
  const haloTex = softDot([[0, 0.55], [0.4, 0.18], [1, 0]]);
  const halos = TOPIC_NAMES.map((name, k) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTex,
        color: PALETTE[k],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const l = label(name, 'topic-label');
    scene.add(sprite, l);
    return { sprite, label: l };
  });

  // On phones the topics sit close together on screen, so their labels can
  // overlap. Each frame, push any label that overlaps one above it down until
  // it clears, easing the offsets so labels glide rather than jump.
  const nudge = halos.map(() => 0);
  function separateLabels() {
    const boxes = halos
      .map((hl, k) => {
        const el = hl.label.element as HTMLElement;
        const span = el.firstElementChild as HTMLElement;
        if (el.style.display === 'none' || parseFloat(el.style.opacity || '1') < 0.05) return null;
        const r = span.getBoundingClientRect();
        // The box where the label would be with no nudge.
        return { k, span, left: r.left, right: r.right, top: r.top - nudge[k], h: r.height };
      })
      .filter((b) => b !== null)
      .sort((a, b) => a.top - b.top);
    const placed: { left: number; right: number; top: number; bottom: number }[] = [];
    for (const b of boxes) {
      let top = b.top;
      for (const p of placed)
        if (b.left < p.right + 4 && b.right > p.left - 4 && top < p.bottom + 2 && top + b.h > p.top) top = p.bottom + 2;
      placed.push({ left: b.left, right: b.right, top, bottom: top + b.h });
      nudge[b.k] += (top - b.top - nudge[b.k]) * 0.25;
      b.span.style.transform = `translateY(${nudge[b.k].toFixed(1)}px)`;
    }
  }

  // Act 5: agents tending the product. A few jobs run at once, each on its
  // own loop: a patch of dots in one topic slips out of formation and dims, a
  // spark travels along a ref to it, and the patch snaps back into place with
  // a green flash. It runs under every lens, so upkeep reads as continuous.
  const JOBS = 3;
  const JOB_PERIOD = 4.2;
  const TRAIL = 7;
  const FIX = new THREE.Color('#a8ffc8');
  const SPARK = new THREE.Color('#e8fff0');
  const jobs = Array.from({ length: JOBS }, () => ({ k: -1, dx: 0, dy: 0, dz: 0, dis: 0, flash: 0 }));
  const spos = new Float32Array(JOBS * TRAIL * 3);
  const scol = new Float32Array(JOBS * TRAIL * 3);
  const bpos = new Float32Array(JOBS * 3);
  const bcol = new Float32Array(JOBS * 3);
  function pointLayer(p: Float32Array, cl: Float32Array, size: number, tex: THREE.Texture) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const pts = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size,
        map: tex,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    pts.frustumCulled = false;
    scene.add(pts);
    pointMats.push(pts.material);
    return geo;
  }
  const sparkGeo = pointLayer(spos, scol, 0.28, softDot([[0, 1], [0.25, 0.6], [1, 0]]));
  const burstGeo = pointLayer(bpos, bcol, 1.8, softDot([[0, 0.7], [0.3, 0.25], [1, 0]]));
  const from3: V3 = [0, 0, 0];
  const to3: V3 = [0, 0, 0];
  const at3: V3 = [0, 0, 0];

  // Positions the jobs, sparks and bursts for this frame. `turn` is how far
  // the formations have rotated, so a patch stays on the same dots.
  function tendJobs(t: number, turn: number) {
    const ct = Math.cos(turn);
    const st = Math.sin(turn);
    for (let j = 0; j < JOBS; j++) {
      const job = jobs[j];
      const cyc = t / JOB_PERIOD + j / JOBS;
      const n = Math.floor(cyc);
      const u = cyc - n;
      const seed = n * 7.13 + j * 3.71;
      const [ra, rb] = REFS[Math.floor(hash(seed) * REFS.length)];
      const flip = hash(seed + 1) < 0.5;
      const src = flip ? rb : ra;
      job.k = S.tend > 0 ? (flip ? ra : rb) : -1;
      const yy = hash(seed + 2) * 1.6 - 0.8;
      const th = hash(seed + 3) * Math.PI * 2;
      const rr = Math.sqrt(1 - yy * yy);
      const lx = Math.cos(th) * rr;
      const lz = Math.sin(th) * rr;
      job.dx = lx * ct - lz * st;
      job.dy = yy;
      job.dz = lx * st + lz * ct;
      // Slip out, hold until the spark arrives, then snap back.
      job.dis = S.tend * ease(clamp01(u / 0.2)) * (1 - ease(clamp01((u - 0.47) / 0.1)));
      job.flash = S.tend * bump(u - 0.52, 0.07);

      const C = g.centers[flip ? ra : rb];
      from3[0] = g.centers[src][0];
      from3[1] = g.centers[src][1];
      from3[2] = g.centers[src][2];
      to3[0] = C[0] + job.dx * 0.95;
      to3[1] = C[1] + job.dy * 0.95;
      to3[2] = C[2] + job.dz * 0.95;
      const v = (u - 0.12) / 0.36;
      for (let i = 0; i < TRAIL; i++) {
        const vi = v - i * 0.03;
        const o = (j * TRAIL + i) * 3;
        const on = vi >= 0 && vi <= 1 ? clamp01(vi / 0.08) * (1 - i / TRAIL) : 0;
        onCurve(from3, to3, clamp01(ease(clamp01(vi))), at3);
        spos[o] = at3[0];
        spos[o + 1] = at3[1];
        spos[o + 2] = at3[2];
        const b = on * S.tend * (i === 0 ? 1.3 : 0.8);
        scol[o] = SPARK.r * b;
        scol[o + 1] = SPARK.g * b;
        scol[o + 2] = SPARK.b * b;
      }
      bpos[j * 3] = to3[0];
      bpos[j * 3 + 1] = to3[1];
      bpos[j * 3 + 2] = to3[2];
      bcol[j * 3] = FIX.r * job.flash * 0.8;
      bcol[j * 3 + 1] = FIX.g * job.flash * 0.8;
      bcol[j * 3 + 2] = FIX.b * job.flash * 0.8;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.color.needsUpdate = true;
  }

  // Legend. While scrolling it's only a caption naming the active lens; the
  // buttons appear at the end of the journey, where the reader picks a lens
  // and it stays until they pick another. The journey ends on Explanations.
  const legendItems = new Map<Guide, HTMLElement>();
  legend.querySelectorAll<HTMLElement>('[data-lens]').forEach((el) => legendItems.set(el.dataset.lens as Guide, el));
  const legendNote = legend.querySelector<HTMLElement>('.note')!;
  const legendName = legendNote.querySelector<HTMLElement>('.name')!;
  const legendText = legendNote.querySelector<HTMLElement>('.text')!;
  let picked: Guide = 'expl';
  legendItems.forEach((el, key) => el.addEventListener('click', () => (picked = key)));

  // Timeline: one unit per 100vh of scroll. Act 1 is one and a half times as
  // long as the hero; every act after it is twice as long.
  //   hero 0 | act1 1..1.5 | act2 2.5..3.5 | act3 4.5..5.5 | act4 6.5..7.5 | act5 8.5..9.5
  // A long act holds its card still while the scene animates.
  const UNITS = 9.5;
  const tl = gsap.timeline({ defaults: { ease: 'none' } });
  tl.set({}, {}, UNITS)
    // Act 1: map without moving
    .to(S, { map: 1, duration: 1 }, 0.3)
    .to(cam, { x: 1.5, y: 0.5, z: 17, duration: 1 }, 0)
    // Act 2: structure, then the architecture and rules lenses
    .to(S, { lattice: 1, duration: 0.5 }, 1.5)
    .to(S, { structure: 1, drift: 0, duration: 0.6 }, 1.6)
    .to(cam, { x: 0, y: 0, z: 15, duration: 0.8 }, 1.5)
    .to(S, { legend: 1, duration: 0.2 }, 2.3)
    .to(S, { arch: 1, duration: 0.3 }, 2.5)
    .to(cam, { x: -1, y: 0.5, z: 12.5, duration: 0.6 }, 2.5)
    .to(S, { arch: 0, rules: 1, duration: 0.3 }, 3.15)
    .to(cam, { x: 1, y: -0.2, z: 13, duration: 0.6 }, 3.15)
    // Act 3: a proposal, assessed under the vision lens. Rules morphs
    // straight into vision, and the vision pulse scans the proposal.
    .to(S, { rules: 0, vision: 1, duration: 0.4 }, 3.85)
    .to(S, { propIn: 1, duration: 0.6 }, 4)
    .to(cam, { x: 5, y: 3, z: 13, duration: 0.8 }, 3.8)
    .to(look, { x: 3, y: 1.5, z: 1, duration: 0.8 }, 3.8)
    // The scan waits for the card to settle, and runs while it holds.
    .to(S, { scan: 1, duration: 0.75 }, 4.7)
    // Act 4: survivors slot into the gaps; vision morphs straight into the
    // rules lens, which checks them
    .to(S, { vision: 0, rules: 1, duration: 0.4 }, 6)
    .to(S, { merge: 1, duration: 0.5 }, 6)
    .to(cam, { x: 1.5, y: -0.4, z: 13, duration: 0.8 }, 5.9)
    .to(look, { x: 1.2, y: -0.4, z: 0, duration: 0.8 }, 5.9)
    .to(S, { check: 1, duration: 0.35 }, 6.5)
    .to(S, { newRefs: 1, duration: 0.25 }, 6.75)
    // ...then morph straight to the explanations lens: the explanations
    // update with the merge.
    .to(S, { rules: 0, expl: 1, duration: 0.3 }, 7)
    .to(cam, { x: 1, y: 0.3, z: 15.5, duration: 0.6 }, 7)
    .to(look, { x: 0.6, y: 0, z: 0, duration: 0.6 }, 7)
    // Act 5: pull back on the network; the reader explores. The act holds
    // for a full screen of scroll, so there's room to stop and click.
    .to(cam, { x: 0, y: 3, z: 22, duration: 0.7 }, 7.8)
    .to(look, { x: 0, y: 0, z: 0, duration: 0.7 }, 7.8)
    .to(S, { tend: 1, duration: 0.4 }, 7.9)
    .to(S, { explore: 1, duration: 0.1 }, 8.35);

  ScrollTrigger.create({
    trigger: '#story',
    start: 'top top',
    end: 'bottom bottom',
    scrub: 0.8,
    animation: tl,
  });

  let visible = true;
  const features = document.getElementById('features');
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    // The fixed overlays belong to the scene; hide them once it's gone.
    legend.style.visibility = visible ? '' : 'hidden';
  }).observe(document.getElementById('story')!);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    labels.setSize(w, h);
    camera.aspect = w / h;
    const aspect = w / h;
    camera.fov = aspect < 1 ? 60 : 50;
    // Desktop: shift the graph right, clear of the cards on the left.
    // Portrait: pull back so the graph fits the width, and shift it down,
    // below the cards at the top of the screen.
    pullBack = aspect < 1 ? Math.min(20, (1 / aspect - 1) * 16) : 0;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.11, 0, w, h);
    else if (aspect < 1) camera.setViewOffset(w, h, 0, -h * 0.14, w, h);
    else camera.clearViewOffset();
    // Pulling back shrinks the dots; grow them back part of the way.
    const sizeScale = 1 + pullBack / 22;
    for (const m of pointMats) {
      if (!baseSize.has(m)) baseSize.set(m, m.size);
      m.size = baseSize.get(m)! * sizeScale;
    }
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const c = new THREE.Color();
  const glowC = new THREE.Color();
  const lensMix = new THREE.Color();
  const W: Record<Lens, number> = { rest: 1, arch: 0, rules: 0, vision: 0, expl: 0 };

  // Smoothed lens weights for Act 5. While scrolling they follow the timeline
  // exactly; once the reader can explore, they ease toward the lens they
  // picked, so a switch morphs straight from one formation to the next.
  const Wsm: Record<Guide, number> = { arch: 0, rules: 0, vision: 0, expl: 0 };
  let lastT = 0;

  // Sets W and returns how strongly any guidance lens is active.
  function lensWeights(t: number): number {
    const dt = Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    if (S.explore > 0.5) {
      const k = 1 - Math.exp(-dt * 2.2);
      for (const l of GUIDES) Wsm[l] += ((l === picked ? 1 : 0) - Wsm[l]) * k;
    } else {
      picked = 'expl';
      for (const l of GUIDES) Wsm[l] = S[l];
    }
    for (const l of GUIDES) W[l] = Wsm[l];
    let sum = 0;
    for (const l of GUIDES) sum += W[l];
    if (sum > 1) for (const l of GUIDES) W[l] /= sum;
    const active = Math.min(sum, 1);
    W.rest = 1 - active;
    lensMix.setRGB(0, 0, 0);
    for (const l of GUIDES) {
      lensMix.r += LENS_COLOR[l].r * W[l];
      lensMix.g += LENS_COLOR[l].g * W[l];
      lensMix.b += LENS_COLOR[l].b * W[l];
    }
    if (active > 0) lensMix.multiplyScalar(1 / active);
    return active;
  }

  // Highlight strength of particle p under the current lens mix.
  function highlight(p: number, wx: number, t: number, scanX: number): number {
    let h = 0;
    if (W.arch > 0 && g.phase.arch[p] >= 0) h += W.arch;
    if (W.rules > 0) h += W.rules * bump(wx - scanX, 0.45);
    if (W.vision > 0) h += W.vision * bump(fract(g.phase.vision[p] - t * 0.45 + 0.5) - 0.5, 0.09);
    const pe = g.phase.expl[p];
    if (W.expl > 0 && pe >= EXPL_CORE) h += W.expl * 0.75;
    else if (W.expl > 0 && pe >= 0)
      h += W.expl * (0.35 + 0.65 * bump(fract(pe * 2 - t * 0.5 + 0.5) - 0.5, 0.06));
    return Math.min(h, 1);
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = now / 1000;
    const active = lensWeights(t);
    const s = ease(S.structure);
    const wob = 0.22 * S.drift + 0.015;
    // All topics turn together, so shared structure reads as shared.
    const ang = t * 0.15;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const scanX = (fract(t * 0.18) * 2 - 1) * 12;
    const mg = ease(S.merge);
    const pin = ease(S.propIn);
    const flash = Math.sin(S.check * Math.PI);
    tendJobs(t, ang * (1 - W.expl));

    for (let p = 0; p < total; p++) {
      const i = p * 3;
      const k = g.topic[p];
      const C = g.centers[k];
      // Structured position: blend of the lens formations, rotated.
      let lx = 0;
      let ly = 0;
      let lz = 0;
      for (const l of LENSES) {
        const w = W[l];
        if (w === 0 || l === 'expl') continue;
        lx += g.off[l][i] * w;
        ly += g.off[l][i + 1] * w;
        lz += g.off[l][i + 2] * w;
      }
      // The explanations network is laid out between topic centres, so it
      // doesn't turn with the rest.
      const we = W.expl;
      const sx = C[0] + lx * ca - lz * sa + g.off.expl[i] * we;
      const sy = C[1] + ly + g.off.expl[i + 1] * we;
      const sz = C[2] + lx * sa + lz * ca + g.off.expl[i + 2] * we;

      let x: number;
      let y: number;
      let z: number;
      if (p < g.n) {
        // Every code dot finds its place; Trellis organises the codebase but
        // never removes anything from it.
        x = g.chaos[i] + (sx - g.chaos[i]) * s;
        y = g.chaos[i + 1] + (sy - g.chaos[i + 1]) * s;
        z = g.chaos[i + 2] + (sz - g.chaos[i + 2]) * s;
        x += Math.sin(t * 0.7 + p * 1.7) * wob;
        y += Math.cos(t * 0.6 + p * 2.3) * wob;
        z += Math.sin(t * 0.5 + p * 0.9) * wob;

        // Tending: dots in a job's patch slip outward and jitter, then snap
        // back as the spark lands.
        let slip = 0;
        let fixed = 0;
        if (S.tend > 0) {
          const rx = sx - C[0];
          const ry = sy - C[1];
          const rz = sz - C[2];
          const rl = Math.hypot(rx, ry, rz) || 1;
          for (const job of jobs) {
            if (job.k !== k) continue;
            const m = clamp01(((rx * job.dx + ry * job.dy + rz * job.dz) / rl - 0.8) / 0.12);
            if (m === 0) continue;
            const d = job.dis * m;
            x += job.dx * 0.35 * d + Math.sin(t * 2.1 + p * 3.7) * 0.16 * d;
            y += job.dy * 0.35 * d + Math.cos(t * 1.9 + p * 2.9) * 0.16 * d;
            z += job.dz * 0.35 * d + Math.sin(t * 2.3 + p * 1.3) * 0.16 * d;
            slip = Math.max(slip, d);
            fixed = Math.max(fixed, job.flash * m);
          }
        }

        c.copy(DIM).lerp(topicColors[k], S.map * (0.55 + 0.45 * s));
        if (active > 0) {
          const h = highlight(p, x, t, scanX);
          c.multiplyScalar(1 - 0.5 * active * (1 - h)).lerp(lensMix, h * 0.85);
        }
        if (slip > 0) c.lerp(DIM, slip * 0.6);
        if (fixed > 0) c.lerp(FIX, fixed * 0.9).multiplyScalar(1 + fixed * 1.2);
      } else {
        const q = p - g.n;
        const j = q * 3;
        const trimmed = g.propTrimmed[q] === 1;
        // d > 0 once the scan front has passed this dot. The front runs past
        // both ends, so every dot is fully resolved by the end of the scan.
        const d = S.scan * 1.6 - 0.2 - scanAt[q];
        const front = bump(d, 0.07);
        const fitL = trimmed ? 0 : ease(clamp01(d / 0.18));
        x = g.propStart[j] + (g.propKnot[j] - g.propStart[j]) * pin;
        y = g.propStart[j + 1] + (g.propKnot[j + 1] - g.propStart[j + 1]) * pin;
        z = g.propStart[j + 2] + (g.propKnot[j + 2] - g.propStart[j + 2]) * pin;
        // The aligned shape turns with the topics, so its streams always
        // point the same way as theirs.
        const ax = g.propAligned[j] - KNOT[0];
        const az = g.propAligned[j + 2] - KNOT[2];
        x += (KNOT[0] + ax * ca - az * sa - x) * fitL;
        y += (g.propAligned[j + 1] - y) * fitL;
        z += (KNOT[2] + ax * sa + az * ca - z) * fitL;
        let gl = 0;
        if (trimmed) {
          // Hit: flash red and shudder. Then burn away: drift apart, rise
          // like embers and flicker out.
          const hit = clamp01(d / 0.05);
          const burn = clamp01((d - 0.1) / 0.25);
          const shake = 0.015 * hit * (1 - burn);
          x += Math.sin(t * 47 + q * 3.1) * shake + (x - KNOT[0]) * burn * 0.7;
          y += Math.cos(t * 41 + q * 1.7) * shake + (y - KNOT[1]) * burn * 0.7 + burn * burn * 1.2;
          z += (z - KNOT[2]) * burn * 0.7;
          const flare = bump(d - 0.06, 0.08);
          const flicker = 1 - burn * (0.5 + 0.5 * Math.sin(t * 31 + q * 7.3));
          c.copy(NEW).multiplyScalar(0.85).lerp(ATTACK, hit).multiplyScalar((1 + 1.6 * flare) * flicker * (1 - burn));
          gl = (flare * 0.8 + hit * 0.25) * flicker * (1 - burn);
          glowC.copy(ATTACK).multiplyScalar(gl);
        } else {
          x += (sx - x) * mg;
          y += (sy - y) * mg;
          z += (sz - z) * mg;
          // Dimmer until scanned, so the front reads as it sweeps through.
          c.copy(NEW).multiplyScalar(0.55 + 0.3 * fitL);
          c.lerp(LENS_COLOR.vision, S.vision * 0.5 * fitL);
          // The scan front, then the vision pulse running along the stream
          // each survivor joined, like the streams in every topic.
          const pulse = S.vision * fitL * (1 - mg) * bump(fract(g.propPhase[q] - t * 0.45 + 0.5) - 0.5, 0.09);
          const lit = Math.max(front, pulse);
          c.lerp(LENS_COLOR.vision, lit * 0.8).multiplyScalar(1 + lit * 1.2);
          gl = front * 0.3 * (1 - mg);
          glowC.copy(LENS_COLOR.vision).multiplyScalar(gl);
          c.lerp(AMBER, flash * 0.9);
          c.lerp(topicColors[k], clamp01((S.check - 0.5) * 2));
          if (S.merge >= 1 && active > 0) {
            const h = highlight(p, x, t, scanX);
            c.multiplyScalar(1 - 0.5 * active * (1 - h)).lerp(lensMix, h * 0.85);
          }
        }
        x += Math.sin(t * 1.3 + q) * 0.04 * (1 - mg);
        y += Math.cos(t * 1.1 + q * 1.3) * 0.04 * (1 - mg);
        c.multiplyScalar(pin);
        gpos[j] = x;
        gpos[j + 1] = y;
        gpos[j + 2] = z;
        gcol[j] = glowC.r * pin;
        gcol[j + 1] = glowC.g * pin;
        gcol[j + 2] = glowC.b * pin;
      }
      pos[i] = x;
      pos[i + 1] = y;
      pos[i + 2] = z;
      col[i] = c.r;
      col[i + 1] = c.g;
      col[i + 2] = c.b;
    }
    pgeo.attributes.position.needsUpdate = true;
    pgeo.attributes.color.needsUpdate = true;
    ggeo.attributes.position.needsUpdate = true;
    ggeo.attributes.color.needsUpdate = true;

    lattice.material.opacity = 0.3 * S.lattice * (1 - 0.5 * active);
    // Under the explanations lens the dots themselves are the connections.
    refs.material.opacity = 0.4 * s * (1 - 0.7 * active) * (1 - W.expl);
    newRefs.material.opacity = 0.85 * S.newRefs * (1 - 0.5 * active) * (1 - W.expl);
    archBands.material.opacity = 0.9 * W.arch;

    halos.forEach(({ sprite, label: l }, k) => {
      const a = g.chaosCenters[k];
      const b = g.centers[k];
      sprite.position.set(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s - 0.3);
      sprite.scale.setScalar(g.chaosRadius[k] * 2.6 * (1 - s) + 3.4 * s);
      sprite.material.opacity = S.map * (0.35 - 0.15 * s) * (1 - 0.4 * active);
      l.position.set(sprite.position.x, sprite.position.y + 1.3 * s + g.chaosRadius[k] * 0.8 * (1 - s), sprite.position.z);
      (l.element as HTMLElement).style.opacity = String(S.map);
    });

    // Fade the legend out as the feature sections come up under it.
    const fTop = features ? features.getBoundingClientRect().top / window.innerHeight : 2;
    legend.style.opacity = String(S.legend * clamp01((fTop - 0.8) / 0.15));
    let top: Guide | null = null;
    for (const l of GUIDES) if (W[l] > 0.5) top = l;
    legendItems.forEach((el, key) => el.classList.toggle('active', key === top));
    legendName.textContent = top ? (legendItems.get(top)?.textContent ?? '') : '';
    legendText.textContent = top ? (legendItems.get(top)?.dataset.note ?? '') : '';
    legend.classList.toggle('interactive', S.explore > 0.5);

    controls.enabled = !touch && S.explore > 0.5;
    if (controls.enabled) {
      controls.update();
    } else {
      controls.target.copy(look);
      camOffset.subVectors(cam, look);
      camera.position.copy(look).add(camOffset.setLength(camOffset.length() + pullBack));
      camera.lookAt(look);
    }
    renderer.render(scene, camera);
    labels.render(scene, camera);
    if (mobile) separateLabels();
  }
  requestAnimationFrame(frame);
}
