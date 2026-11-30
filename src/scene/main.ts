// Low-fidelity pass: CPU-updated points and lines, driven by a scroll-scrubbed
// GSAP timeline. The fidelity pass moves the per-particle work into shaders.

import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  buildGraph,
  KNOT,
  NEW_REFS,
  REFS,
  TOPIC_NAMES,
  type V3,
} from './graph';

gsap.registerPlugin(ScrollTrigger);

const PALETTE = ['#7ee0a1', '#5cc8d6', '#c6e36b', '#8fb8ff', '#e0b56b', '#b59cf0', '#6fdcc0', '#f08fb0'];
const DIM = new THREE.Color('#3b4a44');
const WEED = new THREE.Color('#c0613a');
const AMBER = new THREE.Color('#ffc861');
const NEW = new THREE.Color('#eef6ff');

const GUIDANCE = [
  { key: 'vision', label: 'Vision', pos: [0, 7.2, -3] as V3 },
  { key: 'arch', label: 'Architecture', pos: [-12, 0.5, -3] as V3 },
  { key: 'rules', label: 'Rules', pos: [12, 0.5, -3] as V3 },
  { key: 'expl', label: 'Explanations', pos: [0, -6.8, -3] as V3 },
] as const;
type GKey = (typeof GUIDANCE)[number]['key'];

// Everything the timeline animates.
const S = {
  drift: 1,
  map: 0,
  lattice: 0,
  structure: 0,
  prune: 0,
  propIn: 0,
  trim: 0,
  merge: 0,
  check: 0,
  newRefs: 0,
  explore: 0,
  vision: 0,
  arch: 0,
  rules: 0,
  expl: 0,
};

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

function softDot(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function label(text: string, cls: string): CSS2DObject {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  return new CSS2DObject(el);
}

function curve(a: V3, b: V3): Float32Array {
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
  return new Float32Array(pts);
}

function lines(segs: Float32Array[], color: string): THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> {
  const total = segs.reduce((s, a) => s + a.length, 0);
  const buf = new Float32Array(total);
  let o = 0;
  for (const s of segs) {
    buf.set(s, o);
    o += s.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(buf, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  return new THREE.LineSegments(geo, mat);
}

export function start(canvas: HTMLCanvasElement, labelLayer: HTMLElement, hud: HTMLElement) {
  const mobile = window.matchMedia('(max-width: 700px)').matches;
  const g = buildGraph(7, mobile ? 1400 : 2400, mobile ? 240 : 360);
  const total = g.n + g.m;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor('#0a0f0d');

  const labels = new CSS2DRenderer({ element: labelLayer });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#0a0f0d', 18, 42);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 19);
  const look = new THREE.Vector3(0, 0, 0);
  const focus = new THREE.Vector3(0, 0, 0); // where guidance beams point

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.enabled = false;

  const world = new THREE.Group();
  scene.add(world);

  // Particles: code and proposal in one buffer, one draw call.
  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pgeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pmat = new THREE.PointsMaterial({
    size: mobile ? 0.2 : 0.17,
    map: softDot(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  world.add(new THREE.Points(pgeo, pmat));
  const topicColors = PALETTE.map((c) => new THREE.Color(c));

  // Lattice, refs, new refs.
  const lattice = lines([g.lattice], '#5d7f6c');
  const refs = lines(REFS.map(([a, b]) => curve(g.centers[a], g.centers[b])), '#9fd8b8');
  const newRefs = lines(NEW_REFS.map(([a, b]) => curve(g.centers[a], g.centers[b])), '#ffe3a0');
  world.add(lattice, refs, newRefs);

  // Topic outlines: start around the chaos regions, tighten onto the lattice.
  const outlineGeo = new THREE.IcosahedronGeometry(1, 1);
  const outlines = TOPIC_NAMES.map((name, k) => {
    const mesh = new THREE.Mesh(
      outlineGeo,
      new THREE.MeshBasicMaterial({ color: PALETTE[k], wireframe: true, transparent: true, opacity: 0, depthWrite: false }),
    );
    const l = label(name, 'topic-label');
    l.position.set(0, 1.15, 0);
    mesh.add(l);
    world.add(mesh);
    return { mesh, label: l };
  });

  // Guidance planes and beams.
  const guidance = {} as Record<GKey, { plane: THREE.Mesh; edge: THREE.LineSegments; beam: THREE.Line; label: CSS2DObject }>;
  for (const gd of GUIDANCE) {
    const geo = new THREE.PlaneGeometry(4.2, 2.2);
    const plane = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: '#cfe8da', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: '#cfe8da', transparent: true, opacity: 0 }),
    );
    plane.position.set(...gd.pos);
    edge.position.set(...gd.pos);
    const l = label(gd.label, 'guide-label');
    plane.add(l);
    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const beam = new THREE.Line(bgeo, new THREE.LineBasicMaterial({ color: '#fff2c4', transparent: true, opacity: 0 }));
    scene.add(plane, edge, beam);
    guidance[gd.key] = { plane, edge, beam, label: l };
  }

  // Timeline: one unit per act. Act k is fully on screen at time k.
  const tl = gsap.timeline({ defaults: { ease: 'none' } });
  tl.set({}, {}, 5) // pin the length to 5 units
    // Hero -> Act 1: map without moving
    .to(S, { map: 1, duration: 0.7 }, 0.2)
    .to(camera.position, { x: 1.5, y: 0.5, z: 17, duration: 1 }, 0)
    // Act 2: structure
    .to(S, { lattice: 1, arch: 1, rules: 1, duration: 0.5 }, 1.0)
    .to(S, { structure: 1, drift: 0, duration: 0.6 }, 1.2)
    .to(S, { prune: 1, duration: 0.3 }, 1.7)
    .to(S, { arch: 0, rules: 0, duration: 0.2 }, 1.85)
    .to(camera.position, { x: 0, y: 0, z: 17.5, duration: 1 }, 1)
    // Act 3: proposal checked against the vision
    .to(focus, { x: KNOT[0], y: KNOT[1], z: KNOT[2], duration: 0.01 }, 2.3)
    .to(S, { propIn: 1, duration: 0.5 }, 2.0)
    .to(S, { vision: 1, rules: 1, duration: 0.25 }, 2.4)
    .to(S, { trim: 1, duration: 0.35 }, 2.6)
    .to(S, { vision: 0, rules: 0, duration: 0.2 }, 2.95)
    .to(camera.position, { x: 5, y: 3, z: 14, duration: 1 }, 2)
    .to(look, { x: 3, y: 1.5, z: 1, duration: 1 }, 2)
    // Act 4: built into the structure, reviewed, merged
    .to(focus, { x: 1.5, y: -0.6, z: 0, duration: 0.01 }, 3.3)
    .to(S, { merge: 1, duration: 0.55 }, 3.05)
    .to(S, { rules: 1, expl: 1, duration: 0.2 }, 3.4)
    .to(S, { check: 1, duration: 0.35 }, 3.55)
    .to(S, { newRefs: 1, duration: 0.25 }, 3.7)
    .to(S, { rules: 0, expl: 0, duration: 0.2 }, 3.9)
    .to(camera.position, { x: 1, y: -0.5, z: 15, duration: 1 }, 3)
    .to(look, { x: 0.8, y: -0.3, z: 0, duration: 1 }, 3)
    // Act 5: pull back
    .to(camera.position, { x: 0, y: 3, z: 22, duration: 0.9 }, 4)
    .to(look, { x: 0, y: 0, z: 0, duration: 0.9 }, 4)
    .to(S, { explore: 1, duration: 0.1 }, 4.85);

  ScrollTrigger.create({
    trigger: '#story',
    start: 'top top',
    end: 'bottom bottom',
    scrub: 0.8,
    animation: tl,
    onUpdate: (st) => {
      const t = st.progress * 5;
      hud.textContent = `act ${Math.round(t)} · ${(st.progress * 100).toFixed(0)}%`;
    },
  });

  // Pause rendering when the story is off-screen.
  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(document.getElementById('story')!);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    labels.setSize(w, h);
    camera.aspect = w / h;
    // Keep the whole lattice in frame on narrow screens.
    camera.fov = w / h < 1 ? 62 : 50;
    // On wide screens, shift the scene right so the text panel doesn't cover it.
    if (w > 900) camera.setViewOffset(w, h, -w * 0.11, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const c = new THREE.Color();
  const tmp = new THREE.Color();

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = now / 1000;

    const s = ease(S.structure);
    const wob = 0.22 * S.drift + 0.03;
    const weedness = clamp01((S.structure - 0.4) / 0.4);
    const prune = S.prune * S.prune;

    for (let p = 0; p < g.n; p++) {
      const i = p * 3;
      const k = g.topic[p];
      const isStray = g.stray[p] === 1;
      let x = g.chaos[i] + (g.structured[i] - g.chaos[i]) * (isStray ? s * 0.35 : s);
      let y = g.chaos[i + 1] + (g.structured[i + 1] - g.chaos[i + 1]) * (isStray ? s * 0.35 : s);
      let z = g.chaos[i + 2] + (g.structured[i + 2] - g.chaos[i + 2]) * (isStray ? s * 0.35 : s);
      x += Math.sin(t * 0.7 + p * 1.7) * wob;
      y += Math.cos(t * 0.6 + p * 2.3) * wob;
      z += Math.sin(t * 0.5 + p * 0.9) * wob;
      if (isStray) y -= prune * 10;
      pos[i] = x;
      pos[i + 1] = y;
      pos[i + 2] = z;

      c.copy(DIM).lerp(topicColors[k], S.map * (0.55 + 0.45 * s));
      if (isStray) c.lerp(WEED, weedness).multiplyScalar(1 - S.prune);
      col[i] = c.r;
      col[i + 1] = c.g;
      col[i + 2] = c.b;
    }

    const pin = ease(S.propIn);
    const mg = ease(S.merge);
    const flash = Math.sin(S.check * Math.PI);
    for (let q = 0; q < g.m; q++) {
      const i = (g.n + q) * 3;
      const j = q * 3;
      const trimmed = g.propTrimmed[q] === 1;
      let x = g.propStart[j] + (g.propKnot[j] - g.propStart[j]) * pin;
      let y = g.propStart[j + 1] + (g.propKnot[j + 1] - g.propStart[j + 1]) * pin;
      let z = g.propStart[j + 2] + (g.propKnot[j + 2] - g.propStart[j + 2]) * pin;
      if (trimmed) {
        y -= S.trim * S.trim * 10;
      } else {
        x += (g.propTarget[j] - x) * mg;
        y += (g.propTarget[j + 1] - y) * mg;
        z += (g.propTarget[j + 2] - z) * mg;
      }
      x += Math.sin(t * 1.3 + q) * 0.05;
      y += Math.cos(t * 1.1 + q * 1.3) * 0.05;
      pos[i] = x;
      pos[i + 1] = y;
      pos[i + 2] = z;

      c.copy(NEW).multiplyScalar(0.85);
      if (trimmed) {
        c.lerp(WEED, clamp01(S.trim * 3)).multiplyScalar(1 - S.trim);
      } else {
        c.lerp(AMBER, flash * 0.9);
        tmp.copy(topicColors[g.propTopic[q]]);
        c.lerp(tmp, clamp01((S.check - 0.5) * 2));
      }
      c.multiplyScalar(pin);
      col[i] = c.r;
      col[i + 1] = c.g;
      col[i + 2] = c.b;
    }
    pgeo.attributes.position.needsUpdate = true;
    pgeo.attributes.color.needsUpdate = true;

    lattice.material.opacity = 0.32 * S.lattice;
    refs.material.opacity = 0.5 * s;
    newRefs.material.opacity = 0.9 * S.newRefs;

    outlines.forEach(({ mesh, label: l }, k) => {
      const a = g.chaosCenters[k];
      const b = g.centers[k];
      mesh.position.set(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s);
      mesh.scale.setScalar(g.chaosRadius[k] * 0.7 * (1 - s) + 0.95 * s);
      mesh.rotation.y = t * 0.08 + k;
      (mesh.material as THREE.MeshBasicMaterial).opacity = S.map * (0.14 - 0.04 * s);
      (l.element as HTMLElement).style.opacity = String(S.map);
    });

    for (const gd of GUIDANCE) {
      const v = S[gd.key];
      const gg = guidance[gd.key];
      const base = Math.max(S.lattice, S.propIn) * 0.6;
      (gg.plane.material as THREE.MeshBasicMaterial).opacity = 0.03 * base + 0.2 * v;
      (gg.edge.material as THREE.LineBasicMaterial).opacity = 0.25 * base + 0.75 * v;
      (gg.label.element as HTMLElement).style.opacity = String(0.35 * base + 0.65 * v);
      (gg.label.element as HTMLElement).classList.toggle('active', v > 0.5);
      const bp = gg.beam.geometry.attributes.position as THREE.BufferAttribute;
      bp.setXYZ(0, ...gd.pos);
      bp.setXYZ(1, focus.x, focus.y, focus.z);
      bp.needsUpdate = true;
      (gg.beam.material as THREE.LineBasicMaterial).opacity = v * (0.6 + 0.4 * Math.sin(t * 8));
    }

    world.rotation.y = Math.sin(t * 0.12) * 0.12 * S.drift;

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
