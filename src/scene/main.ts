// Low-fidelity pass: CPU-updated points and lines, driven by a scroll-scrubbed
// GSAP timeline. The fidelity pass moves the per-particle work into shaders.

import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  AXON_TIPS,
  buildGraph,
  DENDRITE_TIPS,
  LAYER_Y,
  LENSES,
  NEW_REFS,
  REFS,
  TOPIC_NAMES,
  type Lens,
  type V3,
} from './graph';

gsap.registerPlugin(ScrollTrigger);

type Guide = Exclude<Lens, 'rest'>;

const PALETTE = ['#7ee0a1', '#5cc8d6', '#c6e36b', '#8fb8ff', '#e0b56b', '#b59cf0', '#6fdcc0', '#f08fb0'];
const DIM = new THREE.Color('#3b4a44');
const WEED = new THREE.Color('#c0613a');
const AMBER = new THREE.Color('#ffc861');
const NEW = new THREE.Color('#eef6ff');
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
  prune: 0,
  legend: 0,
  arch: 0,
  rules: 0,
  vision: 0,
  expl: 0,
  propIn: 0,
  fit: 0,
  trim: 0,
  merge: 0,
  check: 0,
  newRefs: 0,
  explore: 0,
};

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const fract = (x: number) => x - Math.floor(x);
const bump = (x: number, w: number) => Math.exp(-((x / w) ** 2));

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

function label(text: string, cls: string): CSS2DObject {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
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

export function start(canvas: HTMLCanvasElement, labelLayer: HTMLElement, hud: HTMLElement, legend: HTMLElement) {
  const mobile = window.matchMedia('(max-width: 700px)').matches;
  const g = buildGraph(7, mobile ? 1600 : 2600, mobile ? 260 : 380);
  const total = g.n + g.m;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor('#0a0f0d');
  const labels = new CSS2DRenderer({ element: labelLayer });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#0a0f0d', 18, 42);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 19);
  const look = new THREE.Vector3();

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.enabled = false;

  // Particles: code and proposal in one buffer, one draw call.
  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pgeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pmat = new THREE.PointsMaterial({
    size: mobile ? 0.2 : 0.16,
    map: softDot([[0, 1], [0.3, 0.7], [1, 0]]),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  scene.add(new THREE.Points(pgeo, pmat));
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
  // Explanations: the neurons connect. Each ref becomes a synapse from one
  // topic's axon terminal to the facing dendrite tip of the other, with
  // signals travelling along it, so the whole system reads as one network.
  // The endpoints turn with the topics, so they're rebuilt every frame. The
  // proposal's new refs join once it has merged.
  const SYN = [...REFS.map((r) => [...r, 0]), ...NEW_REFS.map((r) => [...r, 1])] as [number, number, number][];
  const SYN_STEPS = 18;
  const PULSES = 3;
  const synPos = new Float32Array(SYN.length * SYN_STEPS * 6);
  const synGeo = new THREE.BufferGeometry();
  synGeo.setAttribute('position', new THREE.BufferAttribute(synPos, 3));
  const synLines = new THREE.LineSegments(
    synGeo,
    new THREE.LineBasicMaterial({
      color: LENS_COLOR.expl,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const pulsePos = new Float32Array(SYN.length * PULSES * 3);
  const pulseGeo = new THREE.BufferGeometry();
  pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
  const pulses = new THREE.Points(
    pulseGeo,
    new THREE.PointsMaterial({
      size: 0.3,
      map: softDot([[0, 1], [0.25, 0.6], [1, 0]]),
      color: '#f1e8ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  scene.add(lattice, refs, newRefs, archBands, synLines, pulses);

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

  // Legend: which lens is active. Clickable once the reader can explore.
  const legendItems = new Map<Guide, HTMLElement>();
  legend.querySelectorAll<HTMLElement>('[data-lens]').forEach((el) => legendItems.set(el.dataset.lens as Guide, el));
  const legendNote = legend.querySelector<HTMLElement>('.note')!;
  let manual: { lens: Guide; until: number } | null = null;
  legendItems.forEach((el, key) =>
    el.addEventListener('click', () => {
      manual = { lens: key, until: performance.now() / 1000 + 10 };
    }),
  );

  // Timeline: one unit per 100vh of scroll. Acts 2 and 4 are twice as long.
  //   hero 0 | act1 1 | act2 2..3 | act3 4 | act4 5..6 | act5 7
  const UNITS = 7;
  const tl = gsap.timeline({ defaults: { ease: 'none' } });
  tl.set({}, {}, UNITS)
    // Act 1: map without moving
    .to(S, { map: 1, duration: 0.7 }, 0.2)
    .to(camera.position, { x: 1.5, y: 0.5, z: 17, duration: 1 }, 0)
    // Act 2: structure, then the architecture and rules lenses
    .to(S, { lattice: 1, duration: 0.5 }, 1.0)
    .to(S, { structure: 1, drift: 0, duration: 0.6 }, 1.1)
    .to(S, { prune: 1, duration: 0.3 }, 1.5)
    .to(camera.position, { x: 0, y: 0, z: 15, duration: 0.8 }, 1)
    .to(S, { legend: 1, duration: 0.2 }, 1.8)
    .to(S, { arch: 1, duration: 0.3 }, 2.0)
    .to(camera.position, { x: -1, y: 0.5, z: 12.5, duration: 0.6 }, 2.0)
    .to(S, { arch: 0, rules: 1, duration: 0.3 }, 2.65)
    .to(camera.position, { x: 1, y: -0.2, z: 13, duration: 0.6 }, 2.65)
    .to(S, { rules: 0, duration: 0.3 }, 3.35)
    // Act 3: a proposal, assessed under the vision lens
    .to(S, { propIn: 1, duration: 0.5 }, 3.4)
    .to(camera.position, { x: 5, y: 3, z: 13, duration: 0.8 }, 3.3)
    .to(look, { x: 3, y: 1.5, z: 1, duration: 0.8 }, 3.3)
    .to(S, { vision: 1, duration: 0.25 }, 3.8)
    .to(S, { fit: 1, duration: 0.3 }, 3.9)
    .to(S, { trim: 1, duration: 0.3 }, 4.15)
    .to(S, { vision: 0, duration: 0.2 }, 4.45)
    // Act 4: survivors slot into the gaps, checked by the rules lens
    .to(S, { merge: 1, duration: 0.5 }, 4.5)
    .to(camera.position, { x: 1.5, y: -0.4, z: 13, duration: 0.8 }, 4.4)
    .to(look, { x: 1.2, y: -0.4, z: 0, duration: 0.8 }, 4.4)
    .to(S, { rules: 1, duration: 0.2 }, 4.95)
    .to(S, { check: 1, duration: 0.35 }, 5.0)
    .to(S, { newRefs: 1, duration: 0.25 }, 5.25)
    // ...then morph straight to the explanations lens: the explanations
    // update with the merge.
    .to(S, { rules: 0, expl: 1, duration: 0.3 }, 5.5)
    .to(camera.position, { x: 1, y: 0.3, z: 15.5, duration: 0.6 }, 5.5)
    .to(look, { x: 0.6, y: 0, z: 0, duration: 0.6 }, 5.5)
    .to(S, { expl: 0, duration: 0.2 }, 6.35)
    // Act 5: pull back, lenses cycle, reader explores
    .to(camera.position, { x: 0, y: 3, z: 22, duration: 0.7 }, 6.3)
    .to(look, { x: 0, y: 0, z: 0, duration: 0.7 }, 6.3)
    .to(S, { explore: 1, duration: 0.1 }, 6.85);

  ScrollTrigger.create({
    trigger: '#story',
    start: 'top top',
    end: 'bottom bottom',
    scrub: 0.8,
    animation: tl,
    onUpdate: (st) => (hud.textContent = `t ${(st.progress * UNITS).toFixed(2)}`),
  });

  let visible = true;
  const features = document.getElementById('features');
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    // The fixed overlays belong to the scene; hide them once it's gone.
    legend.style.visibility = hud.style.visibility = visible ? '' : 'hidden';
  }).observe(document.getElementById('story')!);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    labels.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 64 : 50;
    if (w > 900) camera.setViewOffset(w, h, -w * 0.11, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const c = new THREE.Color();
  const lensMix = new THREE.Color();
  const W: Record<Lens, number> = { rest: 1, arch: 0, rules: 0, vision: 0, expl: 0 };

  // Smoothed lens weights for Act 5. While scrolling they follow the timeline
  // exactly; once the reader can explore, they ease toward a one-hot target,
  // so a switch morphs straight from one formation to the next.
  const Wsm: Record<Guide, number> = { arch: 0, rules: 0, vision: 0, expl: 0 };
  const HOLD = 4.5;
  let cycleStart = -1;
  let lastT = 0;

  // Sets W and returns how strongly any guidance lens is active.
  function lensWeights(t: number): number {
    const dt = Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    if (S.explore > 0.5) {
      // The cycle starts at Architecture the moment the reader arrives.
      if (cycleStart < 0) cycleStart = t;
      let target: Guide;
      if (manual && t < manual.until) {
        target = manual.lens;
      } else {
        if (manual) {
          // Carry on the cycle from the lens the reader picked.
          cycleStart = t - (GUIDES.indexOf(manual.lens) + 1) * HOLD;
          manual = null;
        }
        target = GUIDES[Math.floor((t - cycleStart) / HOLD) % GUIDES.length];
      }
      const k = 1 - Math.exp(-dt * 2.2);
      for (const l of GUIDES) Wsm[l] += ((l === target ? 1 : 0) - Wsm[l]) * k;
    } else {
      cycleStart = -1;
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
    if (W.expl > 0 && g.phase.expl[p] >= 0)
      h += W.expl * (0.4 + 0.6 * bump(fract(g.phase.expl[p] - t * 0.35 + 0.5) - 0.5, 0.08));
    return Math.min(h, 1);
  }

  // Rebuild the synapse curves and move the signals along them.
  const tipA = new THREE.Vector3();
  const tipB = new THREE.Vector3();
  const ctrl = new THREE.Vector3();
  function updateSynapses(t: number, ca: number, sa: number) {
    const rot = (v: V3, c: V3, out: THREE.Vector3) =>
      out.set(c[0] + v[0] * ca - v[2] * sa, c[1] + v[1], c[2] + v[0] * sa + v[2] * ca);
    let o = 0;
    let po = 0;
    SYN.forEach(([a, b, isNew], idx) => {
      const A = g.centers[a];
      const B = g.centers[b];
      rot(AXON_TIPS[idx % AXON_TIPS.length], A, tipA);
      // The dendrite tip on B that faces the sending terminal.
      let best = Infinity;
      for (const d of DENDRITE_TIPS) {
        rot(d, B, ctrl);
        const dist = ctrl.distanceToSquared(tipA);
        if (dist < best) {
          best = dist;
          tipB.copy(ctrl);
        }
      }
      const show = !isNew || S.newRefs > 0.5;
      if (!show) tipB.copy(tipA);
      ctrl.addVectors(tipA, tipB).multiplyScalar(0.5);
      ctrl.z += 0.9;
      const at = (u: number, i: number, arr: Float32Array) => {
        const v = 1 - u;
        arr[i] = v * v * tipA.x + 2 * v * u * ctrl.x + u * u * tipB.x;
        arr[i + 1] = v * v * tipA.y + 2 * v * u * ctrl.y + u * u * tipB.y;
        arr[i + 2] = v * v * tipA.z + 2 * v * u * ctrl.z + u * u * tipB.z;
      };
      for (let k = 0; k < SYN_STEPS; k++) {
        at(k / SYN_STEPS, o, synPos);
        at((k + 1) / SYN_STEPS, o + 3, synPos);
        o += 6;
      }
      for (let k = 0; k < PULSES; k++) {
        at(fract(t * 0.35 + k / PULSES + idx * 0.17), po, pulsePos);
        if (!show) pulsePos[po + 2] = -100;
        po += 3;
      }
    });
    synGeo.attributes.position.needsUpdate = true;
    pulseGeo.attributes.position.needsUpdate = true;
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = now / 1000;
    const active = lensWeights(t);
    const s = ease(S.structure);
    const wob = 0.22 * S.drift + 0.015;
    const weedness = clamp01((S.structure - 0.3) / 0.4);
    const prune = S.prune * S.prune;
    // All topics turn together, so shared structure reads as shared.
    const ang = t * 0.15;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const scanX = (fract(t * 0.18) * 2 - 1) * 12;
    const mg = ease(S.merge);
    const pin = ease(S.propIn);
    const fit = ease(S.fit);
    const flash = Math.sin(S.check * Math.PI);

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
        if (w === 0) continue;
        lx += g.off[l][i] * w;
        ly += g.off[l][i + 1] * w;
        lz += g.off[l][i + 2] * w;
      }
      const sx = C[0] + lx * ca - lz * sa;
      const sy = C[1] + ly;
      const sz = C[2] + lx * sa + lz * ca;

      let x: number;
      let y: number;
      let z: number;
      if (p < g.n) {
        const isStray = g.stray[p] === 1;
        const f = isStray ? s * 0.35 : s;
        const tx = isStray ? C[0] : sx;
        const ty = isStray ? C[1] : sy;
        const tz = isStray ? C[2] : sz;
        x = g.chaos[i] + (tx - g.chaos[i]) * f;
        y = g.chaos[i + 1] + (ty - g.chaos[i + 1]) * f;
        z = g.chaos[i + 2] + (tz - g.chaos[i + 2]) * f;
        x += Math.sin(t * 0.7 + p * 1.7) * wob;
        y += Math.cos(t * 0.6 + p * 2.3) * wob;
        z += Math.sin(t * 0.5 + p * 0.9) * wob;
        if (isStray) y -= prune * 10;

        c.copy(DIM).lerp(topicColors[k], S.map * (0.55 + 0.45 * s));
        if (isStray) {
          c.lerp(WEED, weedness).multiplyScalar(1 - S.prune);
        } else if (active > 0) {
          const h = highlight(p, x, t, scanX);
          c.multiplyScalar(1 - 0.5 * active * (1 - h)).lerp(lensMix, h * 0.85);
        }
      } else {
        const q = p - g.n;
        const j = q * 3;
        const trimmed = g.propTrimmed[q] === 1;
        x = g.propStart[j] + (g.propKnot[j] - g.propStart[j]) * pin;
        y = g.propStart[j + 1] + (g.propKnot[j + 1] - g.propStart[j + 1]) * pin;
        z = g.propStart[j + 2] + (g.propKnot[j + 2] - g.propStart[j + 2]) * pin;
        x += (g.propAligned[j] - x) * fit;
        y += (g.propAligned[j + 1] - y) * fit;
        z += (g.propAligned[j + 2] - z) * fit;
        if (trimmed) {
          y -= S.trim * S.trim * 10;
        } else {
          x += (sx - x) * mg;
          y += (sy - y) * mg;
          z += (sz - z) * mg;
        }
        x += Math.sin(t * 1.3 + q) * 0.04 * (1 - mg);
        y += Math.cos(t * 1.1 + q * 1.3) * 0.04 * (1 - mg);

        c.copy(NEW).multiplyScalar(0.85);
        if (trimmed) {
          c.lerp(WEED, clamp01(S.fit * 1.5)).multiplyScalar(1 - S.trim);
        } else {
          c.lerp(LENS_COLOR.vision, S.vision * 0.5);
          c.lerp(AMBER, flash * 0.9);
          c.lerp(topicColors[k], clamp01((S.check - 0.5) * 2));
          if (S.merge >= 1 && active > 0) {
            const h = highlight(p, x, t, scanX);
            c.multiplyScalar(1 - 0.5 * active * (1 - h)).lerp(lensMix, h * 0.85);
          }
        }
        c.multiplyScalar(pin);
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

    lattice.material.opacity = 0.3 * S.lattice * (1 - 0.5 * active);
    refs.material.opacity = 0.4 * s * (1 - 0.7 * active);
    newRefs.material.opacity = 0.85 * S.newRefs * (1 - 0.5 * active);
    archBands.material.opacity = 0.9 * W.arch;
    synLines.material.opacity = 0.7 * W.expl;
    pulses.material.opacity = W.expl;
    if (W.expl > 0.001) updateSynapses(t, ca, sa);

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
    legendNote.textContent = top ? (legendItems.get(top)?.dataset.note ?? '') : '';
    legend.classList.toggle('interactive', S.explore > 0.5);

    controls.enabled = S.explore > 0.5;
    if (controls.enabled) {
      controls.update();
    } else {
      controls.target.copy(look);
      camera.lookAt(look);
    }
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
