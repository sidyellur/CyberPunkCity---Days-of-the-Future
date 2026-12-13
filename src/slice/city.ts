// Procedural district: every tower, sign and street is generated from a seed and an intent.
import * as THREE from 'three';
import { Facade, glazing, districtGlass, shadow, steel, footprint, disc } from './facade';
import { frontage, nexus, reactor, Section, tower } from './architecture';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BLOCKS = 9;
export const BLOCK = 64;
export const STREET = 18;
export const PITCH = BLOCK + STREET;
export const EXTENT = BLOCKS * PITCH;
export const ORIGIN = -EXTENT / 2;
export const GROUND_TILES = 78;

export type Character = 'efficient' | 'balanced' | 'green';
export type IntentKey = Character; // the slice's three briefs are the three characters

/** How the Architect dresses a block. Game intents and slice characters both reduce to one of these. */
export interface BlockStyle {
  district?: 'housing' | 'farms' | 'industry' | 'commerce' | 'power' | 'research' | 'park' | 'defence';
  height: number;
  park: number; // chance that a lot becomes green space
  signs: number;
  palette: number[];
  windows: number[]; // indexes into the window texture set
  lots?: 1 | 2 | 4; // force how the block is carved up
  slim?: number; // extra taper per setback, for needle towers
}

export const CYAN = 0x2ee6ff, MAGENTA = 0xff3d8b, AMBER = 0xffb347, VIOLET = 0xa06bff, GREEN = 0x4dffa6, ICE = 0xbfe9ff, ORANGE = 0xff7a3d;

export interface CharacterDef { label: string; blurb: string; style: BlockStyle }
export const INTENTS: Record<Character, CharacterDef> = {
  efficient: {
    label: 'Dense', blurb: 'Maximum floor area. Taller, tighter, colder.',
    style: { height: 1.3, park: 0, signs: 0.75, palette: [CYAN, ICE, AMBER, CYAN], windows: [1, 1, 3, 0] },
  },
  balanced: {
    label: 'Balanced', blurb: 'Commerce, housing and light in equal measure.',
    style: { height: 1, park: 0.07, signs: 1, palette: [CYAN, MAGENTA, AMBER, VIOLET], windows: [0, 1, 2, 3] },
  },
  green: {
    label: 'Green', blurb: 'Lower skyline, open ground, room to breathe.',
    style: { height: 0.68, park: 0.3, signs: 0.5, palette: [GREEN, CYAN, AMBER, GREEN], windows: [0, 0, 1, 3] },
  },
};

export function mulberry(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Textures (all drawn in code) ----------

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Signage in an invented script, so no real brand or language is implied. */
function signTexture(rng: () => number, color: string, vertical: boolean): THREE.CanvasTexture {
  const w = vertical ? 96 : 320, h = vertical ? 384 : 128;
  return canvasTexture(w, h, g => {
    const backdrop = g.createLinearGradient(0,0,0,h);
    backdrop.addColorStop(0, '#172333');
    backdrop.addColorStop(1, '#070b18');
    g.fillStyle = backdrop;
    g.fillRect(0, 0, w, h);
    g.shadowBlur = 12;
    g.shadowColor = color;
    g.strokeStyle = color; g.lineWidth = 4;
    g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = color; g.lineCap = 'square';
    const n = vertical ? 5 : 6;
    const cell = vertical ? (h - 40) / n : (w - 40) / n;
    for (let i = 0; i < n; i++) {
      const ox = vertical ? 22 : 20 + i * cell + 6, oy = vertical ? 20 + i * cell + 6 : 24;
      const gw = vertical ? w - 44 : cell - 14, gh = vertical ? cell - 14 : h - 48;
      // Each glyph: a few strokes on a 3x4 lattice.
      g.lineWidth = 5;
      g.beginPath();
      const strokes = 3 + Math.floor(rng() * 3);
      for (let k = 0; k < strokes; k++) {
        const x1 = Math.floor(rng() * 3) / 2, y1 = Math.floor(rng() * 4) / 3;
        const horizontal = rng() < 0.5;
        const x2 = horizontal ? Math.floor(rng() * 3) / 2 : x1, y2 = horizontal ? y1 : Math.floor(rng() * 4) / 3;
        g.moveTo(ox + x1 * gw, oy + y1 * gh); g.lineTo(ox + x2 * gw, oy + y2 * gh);
      }
      // The sloped stem is shared by all letters.
      g.moveTo(ox+gw*.2,oy+gh); g.lineTo(ox+gw*.35,oy); g.lineTo(ox+gw,oy);
      g.stroke();
      if (rng() < 0.3) g.fillRect(ox + gw * 0.35, oy + gh * 0.4, gw * 0.3, gh * 0.2);
    }
  });
}

/** Lamp positions within one block tile, relative to the block centre. */
export function lampSpots(): [number, number][] {
  const e = BLOCK / 2 - 1.2, out: [number, number][] = [];
  for (const t of [-20, 0, 20]) out.push([t, -e], [t, e], [-e, t], [e, t]);
  return out;
}

function glowSprite(): THREE.CanvasTexture {
  return canvasTexture(128, 128, g => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

// A single shared alpha-tested spray. Paint twig forks first, then dappled leaves,
// leaving gaps through which neighbouring branches and the sky can be seen.
function leafSpray(): THREE.CanvasTexture {
  const rng = mulberry(7231);
  return canvasTexture(256, 256, g => {
    const twig = (x: number, y: number, length: number, a: number, order: number) => {
      const u = x + length * Math.sin(a), v = y - length * Math.cos(a);
      g.strokeStyle = '#4c4033';
      g.lineWidth = .8 + order * .72;
      g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke();
      if (order) {
        for (let k = -1; k <= 1; ++k) {
          twig(u, v, length * (.62 + rng() * .17), a*.73 + k*.79 + (rng()-.5)*.45, order-1);
        }
        return;
      }
      for (let i = 0; i < 13; ++i) {
        const theta = rng() * Math.PI * 2, r = rng()*22;
        const px = u + Math.cos(theta)*r, py = v + Math.sin(theta)*r;
        const light = 21 + rng()*25 + (1-py/256)*15;
        g.fillStyle = `hsl(${85+rng()*54}, ${25+rng()*25}%, ${light}%)`;
        g.beginPath();
        g.ellipse(px, py, 3 + rng()*5, 1.6 + rng()*2, theta, 0, Math.PI*2);
        g.fill();
      }
    };
    twig(128, 255, 55, 0, 4);
    twig(128, 234, 48, -.66, 3);
    twig(128, 234, 48, .66, 3);
  });
}

// Place sprays around a spiral with broad low boughs and an upright crown.
// All 32 sprays share one instanced mesh per block, including their shading.
function canopy(): THREE.BufferGeometry {
  const xyz: number[] = [], uv: number[] = [], colors: number[] = [], indices: number[] = [];
  const rng = mulberry(267);
  for (let i = 0; i < 32; ++i) {
    const y = i/31, a = i*2.4;
    const c = Math.cos(a), s = Math.sin(a);
    const spread = (.79 + rng()*.38) * Math.sqrt(1-y*y);
    const w = .39 + rng()*.32;
    const rise = .26 + .62*y + rng()*.27;
    const start = -1 + y*1.24;
    const shade = .54 + y*.49 + rng()*.19;
    const k = xyz.length/3;
    for (const [u, v] of [[0,0],[1,0],[1,1],[0,1]]) {
      const r = spread * (.1 + v), side = (u*2-1)*w;
      xyz.push(c*r+s*side, start+rise*v, s*r-c*side);
      uv.push(u,v);
      const brightness = shade * (.5 + v*.6);
      colors.push(brightness, brightness, brightness);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export interface Shared {
  reflections?: ReturnType<typeof districtGlass>;
  leaves: THREE.CanvasTexture;
  windows: THREE.MeshStandardMaterial[];
  neon: THREE.MeshBasicMaterial;
  signs: { mat: THREE.MeshBasicMaterial; vertical: boolean; color: number }[];
  ground: THREE.MeshStandardMaterial;
  sprite: THREE.CanvasTexture;
  spire: THREE.MeshStandardMaterial;
}

export function createShared(): Shared {
  const rng = mulberry(77);
  const sets: [string[], number][] = [
    [['#ffcb86', '#ff9257', '#9fe9ff'], 0.42], // warm residential
    [['#bfe9ff', '#9fe9ff', '#ffffff'], 0.44], // cool offices
    [['#ff9cc4', '#ffd9a0', '#c9adff'], 0.36], // pink nightlife
    [['#c9adff', '#9fe9ff', '#ffd9a0'], 0.4], // violet
    [['#7dffb8', '#c8ffd8', '#ff9cc4'], 0.65], // grow-lights (vertical farms)
    [['#ff9a50', '#ffd9a0', '#ff5a4d'], 0.2], // industrial
    [['#9ff6ff', '#ffffff', '#2ee6ff'], 0.88], // reactor halls
  ];
  const reflections = districtGlass(mulberry(377), BLOCKS, PITCH);
  const windows = sets.map(([hues, lit]) => glazing(rng, hues, lit, reflections));
  const signColors = [CYAN, MAGENTA, AMBER, GREEN, VIOLET, 0xff5a4d];
  const signs: Shared['signs'] = [];
  for (let i = 0; i < 12; i++) {
    const color = signColors[i % signColors.length];
    const vertical = i % 2 === (i < 6 ? 0 : 1);
    const map = signTexture(rng, '#' + color.toString(16).padStart(6, '0'), vertical);
    const mat = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, toneMapped: false });
    mat.color.setScalar(1.7);
    signs.push({ mat, vertical, color });
  }
  const ground = new THREE.MeshStandardMaterial();
  const spire = glazing(rng, ['#bfe9ff', '#ffbb78', '#ffffff'], .44, reflections);
  return {
    windows, signs, ground, spire, reflections, sprite: glowSprite(), leaves: leafSpray(),
    neon: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}

// ---------- Geometry helpers ----------

export interface Structure {
  group: THREE.Group | null;
  holo: THREE.LineSegments | null;
  height: number;
  x: number;
  z: number;
  radius: number;
  dist: number;
  color: THREE.Color;
  start: number;
  rise: number;
  /** Fraction already standing when the rise begins (an existing tower growing taller). */
  from: number;
  p: number;
  done: boolean;
  trees: [number, number]; // range in the block's tree instances
}

export interface Block {
  reflection?: (s: Structure, p: number) => void;
  bx: number;
  bz: number;
  root: THREE.Group;
  structures: Structure[];
  decals: THREE.InstancedMesh;
  trees: THREE.InstancedMesh;
  treeBase: THREE.Matrix4[];
}

export const blockCenter = (bx: number, bz: number) => ({ x: ORIGIN + (bx + 0.5) * PITCH, z: ORIGIN + (bz + 0.5) * PITCH });
export const MID = (BLOCKS - 1) / 2;

// Street-level details are generated when first approached. Looking down
// at the skyline doesn't allocate or submit hundreds of distant shopfronts.
class DoorLOD extends THREE.LOD {
  private near = new THREE.Group();
  constructor(base: Section, private readonly create: () => THREE.Mesh) {
    super();
    this.position.set(base.cx,3,base.cz);
    this.addLevel(this.near,0);
    this.addLevel(new THREE.Group(),105,.11);
  }

  override update(camera: THREE.Camera) {
    super.update(camera);
    if (!this.near.visible || this.near.children.length) return;
    const mesh = this.create();
    mesh.position.copy(this.position).negate();
    this.near.add(mesh);
    mesh.updateMatrixWorld();
  }
}

function buildTower(sections: Section[], rng: () => number, shared: Shared, bodyMat: THREE.Material, accent: THREE.Color, signDensity: number, isSpire: boolean, district?: BlockStyle['district']) {
  const edges = sections.map(s => new THREE.EdgesGeometry(new THREE.BoxGeometry(s.w, s.h, s.d)).translate(s.cx, s.y0 + s.h / 2, s.cz));
  const group = new THREE.Group();
  const f = new Facade(rng);
  const base = sections[0], last = sections[sections.length - 1];
  const height = isSpire ? nexus(f)
    : district === 'power' ? reactor(f, last.y0 + last.h)
    : tower(f, sections, rng, accent, district);
  // Signs.
  const store = district === 'commerce';
  const count = isSpire ? 0 : Math.floor(rng() * 3.4 * signDensity) + (store ? 2 : 0);
  for (let i = 0; i < count; i++) {
    const fascia = store && i < 2;
    const s = fascia ? shared.signs[1 + 2 * Math.floor(rng()*3)] : shared.signs[Math.floor(rng() * shared.signs.length)];
    const sec = fascia || rng() < 0.6 ? base : sections[Math.floor(rng() * sections.length)];
    const low = rng() < 0.5;
    const big = !low && sec.h > 40 && rng() < 0.5 ? 1.9 : 1;
    const sw = fascia ? 6.5 : Math.min((s.vertical ? 4 + rng() * 2 : 12 + rng() * 9) * big,
      s.vertical ? 7 : Math.min(sec.w, sec.d)*.8);
    const sh = s.vertical ? sw * 4 : sw * 0.4;
    const y = fascia ? 6.8 : low ? 8 + sh / 2 + rng() * 10 : sec.y0 + sec.h - sh / 2 - 3 - rng() * Math.max(0, sec.h - sh - 12) * 0.4;
    const face = fascia ? i * 2 + Math.floor(rng()*2) : Math.floor(rng() * 4), along = fascia ? 0 : rng() - .5;
    if (y - sh / 2 < sec.y0 + 4 || y + sh / 2 > sec.y0 + sec.h + 2) continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), s.mat);
    const off = s.vertical ? 1.4 + sw / 2 : 1.6;
    if (face < 2) {
      const sign = face === 0 ? 1 : -1;
      mesh.position.set(sec.cx + along * Math.max(0, sec.w - sw - 2), y, sec.cz + sign * (sec.d / 2 + off));
      if (s.vertical) mesh.rotation.y = Math.PI / 2; else if (sign < 0) mesh.rotation.y = Math.PI;
    } else {
      const sign = face === 2 ? 1 : -1;
      mesh.position.set(sec.cx + sign * (sec.w / 2 + off), y, sec.cz + along * Math.max(0, sec.d - sw - 2));
      mesh.rotation.y = s.vertical ? 0 : (sign * Math.PI) / 2;
    }
    // The sign bracket is batched into the facade. Omit small lettering beyond
    // legible distance without adding a separate update loop.
    const side = face % 2 ? -1 : 1;
    for (const k of [-.41,.41]) {
      const a = mesh.position;
      if (face < 2) f.box(a.x,y+sh*k,a.z-side*(s.vertical ? sw/2+.52 : .9),.46,.34,2,shadow);
      else f.box(a.x-side*(s.vertical ? sw/2+.52 : .9),y+sh*k,a.z,2,.34,.46,shadow);
    }
    const lod = new THREE.LOD();
    lod.position.copy(mesh.position);
    mesh.position.set(0,0,0);
    lod.addLevel(mesh, 0);
    lod.addLevel(new THREE.Group(), Math.max(sw,sh) * 22, .15);
    group.add(lod);
  }
  const body = f.mesh(bodyMat);
  if (district === 'power') body.position.set(base.cx, 0, base.cz);
  group.add(body);
  if (!isSpire && district !== 'power') {
    const seed = rng() * 1e9;
    group.add(new DoorLOD(base, () => {
      const detail = mulberry(seed);
      const doors = new Facade(detail);
      frontage(doors,base,detail,accent,district,PITCH);
      return doors.mesh(bodyMat);
    }));
  }

  const holoMat = new THREE.LineBasicMaterial({ color: isSpire ? 0xffffff : 0x2ee6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const holo = new THREE.LineSegments(mergeGeometries(edges), holoMat);
  return { group, holo, height };
}

const scratch = new THREE.Matrix4();
const maxDist = Math.hypot(MID, MID) * PITCH;

/**
 * Design one city block. The same seed always yields the same lots, footprints and signage, so
 * rebuilding a block with a taller style grows the towers that were already there.
 * `falloff` makes blocks shorter toward the edge of the district (used by the slice's skyline).
 */
export function buildBlock(shared: Shared, bx: number, bz: number, seed: number, style: BlockStyle, falloff = true): Block {
  const rng = mulberry(seed * 9973 + bx * 131 + bz * 17 + 5);
  const root = new THREE.Group();
  const structures: Structure[] = [];
  const treeBase: THREE.Matrix4[] = [];
  const treeColors: THREE.Color[] = [];
  const { x: cx, z: cz } = blockCenter(bx, bz);
  const inner = BLOCK - 8; // pavement all round

  // Carve the block into 1, 2 or 4 lots.
  const roll = rng(), alongX = rng() < 0.5, split = 0.38 + rng() * 0.24;
  const n = style.lots ?? (roll < 0.22 ? 1 : roll < 0.58 ? 2 : 4);
  const lots: [number, number, number, number][] = [];
  if (n === 1) lots.push([cx, cz, inner, inner]);
  else if (n === 2) {
    const a = inner * split - 2, b = inner * (1 - split) - 2;
    if (alongX) lots.push([cx - inner / 2 + a / 2, cz, a, inner], [cx + inner / 2 - b / 2, cz, b, inner]);
    else lots.push([cx, cz - inner / 2 + a / 2, inner, a], [cx, cz + inner / 2 - b / 2, inner, b]);
  } else {
    const h = inner / 2 - 2;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lots.push([cx + (sx * inner) / 4, cz + (sz * inner) / 4, h, h]);
  }

  for (const [lx, lz, lw, ld] of lots) {
    // Every random draw below happens for every lot, whatever the style, so layouts stay stable.
    const r = Array.from({ length: 8 }, rng);
    const lotRng = mulberry(Math.floor(r[7] * 1e9));
    const dist = Math.hypot(lx, lz);
    const accent = new THREE.Color(style.palette[Math.floor(r[0] * style.palette.length)]);
    const base = { x: lx, z: lz, radius: Math.max(lw, ld) / 2, dist, start: 0, rise: 0, from: 0, p: 0, done: false };
    // Even a green brief needs one functional building. Limit the exception to
    // the final lot so every seed that already had a tower keeps its layout.
    const needsTower = style.district && style.district !== 'park'
      && structures.length === lots.length - 1 && structures.every(s => s.trees[1] > 0);
    if (!needsTower && r[1] < style.park) {
      const first = treeBase.length;
      const count = Math.round((lw * ld) / 45);
      const beds = new Facade(lotRng);
      const group = new THREE.Group();
      beds.prism(footprint(lx,lz,lw,ld,.22), 0, .52, steel);
      beds.prism(footprint(lx,lz,lw-1,ld-1,.22), .52, .22, new THREE.Color(0x265b48));
      beds.box(lx, .73, lz, lw-1, .1, 2.35, steel);
      beds.box(lx, .73, lz, 2.35, .11, ld-1, steel);
      for (const side of [-1,1]) {
        beds.box(lx,.28,lz+side*ld/2, lw*.68,.18,.14,accent,true);
        beds.box(lx+side*lw/2,.28,lz, .14,.18,ld*.68,accent,true);
      }
      const bark = new THREE.Color(0x52473d);
      for (let i = 0; i < count; i++) {
        const s = 1.4 + lotRng() * 2.1;
        const x = lx + (i % 2 ? 1 : -1) * (2 + lotRng() * (lw*.5-4));
        const z = lz + (i % 4 < 2 ? 1 : -1) * (2 + lotRng() * (ld*.5-4));
        const h = s*(1.1 + lotRng()*.64);
        const angle = i * 2.4;
        beds.prism(disc(x,z,.21,5), .72, h+1.3, bark, false, disc(x,z,.07,5));
        // The trunk forks just below the lowest boughs. These tapered limbs
        // share the raised bed's mesh, leaving foliage in a single draw call.
        for (const side of [-1, 1]) {
          const tip = disc(x + side*s*.49*Math.cos(angle), z + side*s*.49*Math.sin(angle), .042, 3);
          beds.prism(disc(x,z,.15,3), 1.6 + side*.18, h*.61, bark, false, tip);
        }
        scratch.makeRotationY(angle).scale(vec.set(s,h,s)).setPosition(x, h + 1.9,z);
        treeBase.push(scratch.clone());
        treeColors.push(new THREE.Color(0xc6e6fd).lerp(new THREE.Color(0xffefa4),lotRng()));
      }
      group.add(beds.mesh(shared.windows[0]));
      structures.push({ ...base, group, holo: null, height: 8, color: new THREE.Color(GREEN), trees: [first, treeBase.length] });
      continue;
    }
    const fall = falloff ? 1.2 - 0.62 * (dist / maxDist) : 1;
    let H = (55 + r[2] * 130) * fall * style.height;
    if (r[3] < 0.08) H *= 1.55;
    H = Math.max(14, H);
    const count = style.district === 'power' ? 1 : Math.min(Math.floor(H / 13), 1 + Math.floor(r[4] * 3.6));
    const sections: Section[] = [];
    let w = lw, d = ld, sx = lx, sz = lz, y0 = 0;
    for (let i = 0; i < count; i++) {
      const h = i === count - 1 ? H - y0 : Math.min(H - y0 - 8 * (count - i - 1), (H - y0) * (0.3 + lotRng() * 0.35));
      sections.push({ w, d, cx: sx, cz: sz, y0, h });
      y0 += h;
      const taper = style.slim ?? 0;
      const nw = w * (0.68 + lotRng() * 0.2 - taper), nd = d * (0.68 + lotRng() * 0.2 - taper);
      sx += (lotRng() - 0.5) * (w - nw); sz += (lotRng() - 0.5) * (d - nd);
      w = nw; d = nd;
    }
    const mat = shared.windows[style.windows[Math.floor(r[5] * style.windows.length)]];
    const t = buildTower(sections, lotRng, shared, mat, accent, style.signs, false, style.district);
    structures.push({ ...base, ...t, color: accent, trees: [0, 0] });
  }

  for (const s of structures) {
    if (s.group) { s.group.visible = false; root.add(s.group); }
    if (s.holo) { s.holo.visible = false; root.add(s.holo); }
  }

  // Coloured light spilling onto the street around each tower.
  const decalMat = new THREE.MeshBasicMaterial({
    map: shared.sprite, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.32,
    polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false,
  });
  const decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), decalMat, structures.length);
  structures.forEach((s, i) => { decals.setMatrixAt(i, scratch.makeScale(0, 0, 0)); decals.setColorAt(i, s.color); });
  decals.frustumCulled = false;
  root.add(decals);

  const treeMat = new THREE.MeshStandardMaterial({
    map: shared.leaves, alphaTest: .37, vertexColors: true, side: THREE.DoubleSide, roughness: 1,
  });
  const trees = new THREE.InstancedMesh(canopy(), treeMat, Math.max(1, treeBase.length));
  treeBase.forEach((_, i) => { trees.setMatrixAt(i, scratch.makeScale(0, 0, 0)); trees.setColorAt(i, treeColors[i]); });
  trees.count = treeBase.length;
  // The first frame has zero-scale instances. A fixed bound remains valid as
  // the crowns grow and lets the street camera skip parks behind the viewer.
  trees.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 7, cz), BLOCK * .8);
  trees.castShadow = trees.receiveShadow = true;
  root.add(trees);

  const block: Block = { bx, bz, root, structures, decals, trees, treeBase };
  const grid = shared.reflections;
  if (grid) {
    const paint = grid.claim(bx,bz);
    block.reflection = (s, p) => {
      // One tower can occupy the whole site, a pair of quarters, or just one.
      for (let q=0; q<4; ++q) {
        if (s.x !== cx && (s.x > cx) !== !!(q & 1)) continue;
        if (s.z !== cz && (s.z > cz) !== !!(q & 2)) continue;
        paint(q, s.color, s.trees[1] ? 0 : s.height*p);
      }
    };
    for (const s of structures) block.reflection(s,0);
  }
  return block;
}

export function disposeBlock(block: Block): void {
  if (block.reflection) for (const s of block.structures) block.reflection(s,0);
  block.root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.LineSegments) (o.material as THREE.Material).dispose();
  });
  (block.decals.material as THREE.Material).dispose();
  (block.trees.material as THREE.Material).dispose();
}

/** The Architect's spire, for the central plaza. */
export function buildSpire(shared: Shared): { structure: Structure; top: number } {
  const rng = mulberry(31337);
  const sections: Section[] = [];
  let y0 = 0, w = 52;
  for (const h of [16, 45, 80, 82, 47]) { sections.push({ w, d: w, cx: 0, cz: 0, y0, h }); y0 += h; w *= 0.82; }
  const sp = buildTower(sections, rng, shared, shared.spire, new THREE.Color(CYAN), 0, true);
  sp.group.visible = false; sp.holo.visible = false;
  return {
    structure: { ...sp, x: 0, z: 0, radius: 23, dist: 0, color: new THREE.Color(CYAN), start: 0, rise: 9, from: 0, p: 0, done: false, trees: [0, 0] },
    top: sp.height,
  };
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const vec = new THREE.Vector3();

/**
 * Advance one structure's build animation to time `now`: first a flickering hologram of the plan,
 * then the tower rising out of the ground. `block` is null for the spire.
 */
export function animateStructure(block: Block | null, s: Structure, index: number, now: number): void {
  if (s.done) return;
  const plan = s.start - 1.6;
  if (now < plan) return;
  if (now < s.start) {
    if (s.holo) {
      s.holo.visible = true;
      (s.holo.material as THREE.LineBasicMaterial).opacity = 0.75 * ((now - plan) / 1.6) * (0.75 + 0.25 * Math.sin(now * 40 + index));
    }
    if (s.from > 0) show(block, s, index, s.from);
    return;
  }
  const k = Math.min(1, (now - s.start) / s.rise);
  const p = s.from + (1 - s.from) * ease(k);
  show(block, s, index, p);
  if (s.holo) {
    s.holo.visible = k < 1;
    (s.holo.material as THREE.LineBasicMaterial).opacity = 0.75 * (1 - k);
  }
  if (k >= 1) s.done = true;
}

function show(block: Block | null, s: Structure, index: number, p: number): void {
  s.p = p;
  if (s.group) {
    s.group.visible = true;
    s.group.position.y = -(s.height + 3) * (1 - p);
  }
  if (!block) return;
  block.reflection?.(s,p);
  const r = s.radius * 3.4 * p;
  block.decals.setMatrixAt(index, scratch.makeScale(r, 1, r).setPosition(s.x, 0.12, s.z));
  block.decals.instanceMatrix.needsUpdate = true;
  for (let t = s.trees[0]; t < s.trees[1]; t++) {
    const base = block.treeBase[t];
    scratch.copy(base).scale(vec.set(p, p, p));
    scratch.elements[13] = base.elements[13] * p;
    block.trees.setMatrixAt(t, scratch);
    block.trees.instanceMatrix.needsUpdate = true;
  }
}
