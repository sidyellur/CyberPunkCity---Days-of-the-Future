// A dock on the seawall for each generation. +Z points from the dock towards the city.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Shared, mulberry } from './city';

type Point = [number, number, number];
type Project = { id: string; progress: number };
const sites: Record<string, Point> = {
  canopy: [-500, 88, 41], fusion: [-500, 97, 41],
  arcology: [-123, 135, -500], foundry: [-123, 105, -500],
  forum: [123, 70, -500], sentinel: [123, 180, -500],
  tether: [-500, 210, -205], ark: [-500, 165, -205],
};

export function landmarkPosition(id: string): THREE.Vector3 {
  return new THREE.Vector3(...sites[id]);
}

const TAU = 2 * Math.PI;
const carbon = 0x1c2735, steel = 0x576879, porcelain = 0xb8ccce, glass = 0x203d54;
const ice = 0x62ecff, amber = 0xff913a, mint = 0x54ffbc, red = 0xff403c;
const up = new THREE.Vector3(0, 1, 0);
const radial = (r: number, angle: number, y: number): Point => [r * Math.sin(angle), y, r * Math.cos(angle)];

// A 32 metre repeat of marine-grade cladding, with vents, hatches and runoff.
function cladding() {
  const rng = mulberry(72);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#252f37';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) for (let x = 0; x < 512; x += 64) {
    g.fillStyle = 'hsl(205 6% ' + (62 + rng() * 33) + '%)';
    g.fillRect(x + 1, y + 1, 63, 62);
    g.fillStyle = '#fff7';
    g.fillRect(x + 1, y + 1, 63, 1);
    if (rng() < .27) {
      g.fillStyle = '#26333acc';
      for (let j = 0; j < 6; j++) g.fillRect(x + 9, y + 24 + j * 5, 24, 3);
    } else if (rng() < .25) {
      g.strokeStyle = '#20273184';
      g.strokeRect(x + 8, y + 6, 47, 26);
      g.fillStyle = '#323338';
      g.fillRect(x + 36, y + 10, 14, 4);
    }
  }
  g.fillStyle = '#26333a1c';
  for (let i = 0; i < 500; i++) g.fillRect(rng() * 512, rng() * 512, 1 + rng() * 3, rng() * 68);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// One surface per project. Polished metal, glowing seams and occupied floors can
// share one draw call by encoding their finish on the vertices. A negative
// emission selects a window pattern scaled to the real dimensions of the piece.
function surface(shared: Shared, panels: THREE.Texture, limit: THREE.Uniform<number>) {
  const material = new THREE.MeshStandardMaterial({ map: panels, vertexColors: true, roughness: 0.35, metalness: 0.48 });
  material.onBeforeCompile = shader => {
    shader.uniforms.limitY = limit;
    shader.uniforms.interior = { value: shared.windows[0].emissiveMap };
    shader.vertexShader = 'attribute float finish; varying vec4 vPanel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
        vPanel = vec4(uv, finish, (modelMatrix * vec4(position, 1.)).y);`);
    shader.fragmentShader = 'varying vec4 vPanel; uniform float limitY; uniform sampler2D interior;\n' +
      shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = 0.7 - sampledDiffuseColor.r * 0.5;
      `).replace('#include <emissivemap_fragment>', `
        float ahead = vPanel.w - limitY;
        if (ahead > 0. && (ahead > 24. || mod(vPanel.w, 5.) > 0.8)) discard;
        if (vPanel.z < 0.) {
          totalEmissiveRadiance += texture2D(interior, vPanel.xy).rgb * -vPanel.z;
        } else {
          totalEmissiveRadiance += diffuseColor.rgb * vPanel.z;
        }
        totalEmissiveRadiance += vec3(0.18, 1.8, 2.7) * smoothstep(-3., 0., ahead);
      `);
  };
  return material;
}

function build(id: string, shared: Shared, panels: THREE.Texture) {
  const root = new THREE.Group();
  root.name = id;
  const [x, , z] = sites[id];
  root.position.set(x, 0, z);
  root.rotation.y = x === -500 ? Math.PI / 2 : 0;
  const limit = new THREE.Uniform(0);
  const mat = surface(shared, panels, limit);
  const parts: THREE.BufferGeometry[] = [];
  let halo: THREE.Sprite | undefined;
  let motion: ((seconds: number) => void) | undefined;
  const rng = mulberry(662);

  function batch() {
    const geometry = mergeGeometries(parts);
    parts.forEach(g => g.dispose());
    parts.length = 0;
    const mesh = new THREE.Mesh(geometry, mat);
    root.add(mesh);
    return mesh;
  }
  function piece(g: THREE.BufferGeometry, tint: number, emission = 0) {
    const c = new THREE.Color(tint);
    const { position, normal, uv } = g.attributes;
    const n = position.count;
    const color = new Float32Array(n * 3);
    const finish = new Float32Array(n).fill(emission);
    for (let i = 0; i < n; i++) {
      c.toArray(color, i * 3);
      // Glazing wraps the walls. Caps use solid cladding so they never sample
      // the constant white swatch at the corner of the window atlas.
      if (emission < 0 && Math.abs(normal.getY(i)) > .99) finish[i] = 0;
      if (finish[i] >= 0) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        const roof = Math.abs(normal.getY(i)) > .8;
        uv.setXY(i, (roof ? x : x + z) / 32, (roof ? z : y) / 32);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('finish', new THREE.BufferAttribute(finish, 1));
    parts.push(g);
  }
  function box(p: Point, size: Point, tint: number, emission = 0, yaw = 0) {
    piece(new THREE.BoxGeometry(...size).rotateY(yaw).translate(...p), tint, emission);
  }
  function tower(y: number, h: number, bottom: number, top: number, tint: number, emission = 0, cx = 0, cz = 0, n = 20) {
    const g = new THREE.CylinderGeometry(top, bottom, h, n);
    const uv = g.attributes.uv;
    if (emission < 0) for (let i = 0; i < (n + 1) * 2; i++) {
      uv.setXY(i, uv.getX(i) * TAU * top / 29, uv.getY(i) * h / 58 + cx);
    }
    piece(g.translate(cx, y + h / 2, cz), tint, emission);
  }
  function strut(a: Point, b: Point, r: number, tint: number, emission = 0, end = r) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const g = new THREE.CylinderGeometry(end, r, axis.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()));
    piece(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), tint, emission);
  }
  function ring(y: number, r: number, tube: number, tint: number, emission = 0, angle = Math.PI / 2) {
    piece(new THREE.TorusGeometry(r, tube, 6, 48).rotateX(angle).translate(0, y, 0), tint, emission);
  }
  function glow(color: number, y: number, w: number, h: number) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      color, map: shared.sprite, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sprite.position.y = y;
    sprite.scale.set(w, h, 1);
    root.add(sprite);
    halo = sprite;
    return sprite;
  }

  // Common base and access bridge, aligned with one of the four quay gates.
  tower(-14, 16, 76, 82, carbon);
  tower(2, 2, 82, 77, steel);
  tower(4, 8, 61, 54, glass, -1.7);
  tower(12, 2, 56, 55, steel);
  for (let i = 1; i < 20; i++) {
    const a = i * TAU / 20;
    box(radial(63, a, 8), [5, 9, 16], steel, 0, a);
    box(radial(72, a, 7), [3, 1.8, 1], amber, 3, a);
    box(radial(81, a, -1), [2, 10, 4], carbon, 0, a);
    if (i % 3 === 1) {
      const b = a + TAU / 40;
      box(radial(66, b, 6), [11, 4, 7], carbon, 0, b);
      box(radial(66, b, 8.4), [12, .8, 8], porcelain, 0, b);
      box(radial(70, b, 7), [10, .65, .6], ice, 1.6, b);
    }
  }
  box([0, 8, 59], [17, 8, 6], carbon);
  box([0, 12, 62], [18, 1, 2], ice, 1.3);
  piece(new THREE.BoxGeometry(17, 3, 42).rotateX(.1).translate(0, 0.5, 96), steel);
  for (const s of [-1, 1]) {
    piece(new THREE.BoxGeometry(1, 1.6, 42).rotateX(.1).translate(s * 8, 2.8, 96), carbon);
    piece(new THREE.BoxGeometry(.6, .45, 42).rotateX(.1).translate(s * 8, 3.6, 96), ice, 2);
    strut([s * 8, -7, 98], [s * 8, 1, 98], 1.7, steel);
    strut([s * 7, 4, 74], [s * 7, 14, 74], .35, carbon);
    box([s * 6, 14, 74], [3, .35, .8], amber, 4);
  }

  if (id === 'canopy') {
    // Condensation funnels. Tension rods fan out under scalloped collector leaves.
    for (const [cx, cz, y, r] of [[0, -14, 152, 56], [-44, 16, 98, 32], [34, 32, 76, 36]]) {
      tower(12, y - 12, r * 0.27, r * 0.12, glass, -1.25, cx, cz);
      tower(y - 16, 15, r * 0.1, r * 0.42, steel, 0, cx, cz);
      tower(y - 1, 3, r * 0.42, r * 0.45, mint, 1.8, cx, cz);
      for (let j = 0; j < 4; j++) {
        const level = 24 + j * (y - 30) / 5;
        const w = r * (.35 - j * .025);
        tower(level, 1.6, w, w, porcelain, 0, cx, cz);
      }
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12;
        const tip: Point = [cx + r * Math.sin(a), y + r * 0.3, cz + r * Math.cos(a)];
        const leaf = new THREE.SphereGeometry(1, 8, 5)
          .scale(r * 0.155, r * 0.045, r * 0.51).rotateX(-0.31).translate(0, r * 0.17, r * 0.55);
        piece(leaf.rotateY(a).translate(cx, y, cz), i % 2 ? 0x179a78 : 0x4dcf93, 0.5);
        strut([cx, y - r * 0.75, cz], tip, 2.1, porcelain, 0, 0.65);
        tip[1] += 2;
        strut([cx, y + 3, cz], tip, 0.65, mint, 2);
      }
    }
  } else if (id === 'fusion') {
    // The reactor hangs in a gimbal. The induction coils rotate behind the pylons.
    for (const s of [-1, 1]) for (const d of [-1, 1]) {
      strut([s * 36, 10, d * 32], [s * 60, 108, d * 10], 11, steel, 0, 6);
      strut([s * 36, 10, d * 42], [s * 60, 106, d * 16], 1.8, amber, 2);
    }
    tower(14, 10, 44, 38, glass, -1.4);
    ring(103, 60, 9, carbon, 0, 0);
    ring(103, 48, 3, amber, 4.8, 0);
    ring(103, 41, 0.85, 0xffd273, 3.5, 0);
    piece(new THREE.SphereGeometry(14, 24, 12).translate(0, 103, 0), 0xffcd6d, 5);
    glow(0xff7a22, 103, 131, 131);
    batch();
    for (const s of [-1, 1]) ring(0, 34, .8, amber, 2, s * 1.13);
    for (let i = 0; i < 32; i++) {
      const a = i * TAU / 32;
      piece(new THREE.BoxGeometry(9, 18, 21).translate(0, 60, 0).rotateZ(a), i % 4 ? steel : porcelain);
      piece(new THREE.BoxGeometry(6, 2, 23).translate(0, 56, 0).rotateZ(a), amber, 2.6);
    }
    const coils = batch();
    coils.position.y = 103;
    motion = t => { coils.rotation.z = 0.05 * t; };
  } else if (id === 'arcology') {
    // Paired residential terraces spiral around a shared lift shaft.
    tower(14, 269, 23, 13, steel);
    tower(283, 6, 16, 14, mint, 2);
    for (let i = 0; i < 11; i++) for (const s of [1, -1]) {
      const y = 15 + i * 24, a = i * 0.35;
      const [cx, , cz] = radial((31 - i * 0.7) * s, a, y);
      const r = 30 - i * 0.72;
      tower(y, 19, r * 0.89, r, glass, -1.6, cx, cz);
      tower(y + 19, 3, r, r + 2.5, porcelain, 0, cx, cz);
      tower(y + 22, 1.2, r + 2.5, r + 2.5, mint, 1.4, cx, cz);
      for (let j = 0; j < 8; j++) {
        const [dx, , dz] = radial(r - 1, a + j * TAU / 8, y);
        const tree = new THREE.SphereGeometry(1, 5, 4).scale(4.6, 3 + rng() * 4, 4.1);
        piece(tree.translate(cx + dx, y + 25, cz + dz), rng() < 0.5 ? 0x75a442 : 0x397d54, 0.35);
      }
    }
  } else if (id === 'foundry') {
    // Stepped furnaces, tall exhaust chimneys, overhead gantry and molten channels.
    tower(14, 42, 54, 46, carbon);
    for (let i = 0; i < 5; i++) ring(20 + i * 7, 54 - i * 1.4, 1.25, amber, 3);
    for (let i = 0; i < 4; i++) {
      const cx = i * 23 - 34;
      const y = [170, 226, 198, 137][i];
      tower(40, y - 40, 13, 7, steel, 0, cx, -18, 10);
      for (const k of [0, 6, 36]) tower(y - k - 3, 3, 8.4, 8.4, red, 3, cx, -18, 10);
      for (let k = 99; k < y - 18; k += 22) tower(k, 2, 12, 12, carbon, 0, cx, -18, 10);
      strut([cx, 65, -5], [cx, y, -11], 1.6, carbon);
      box([cx, 67, 15], [19, 48, 33], steel);
      for (let j = 0; j < 6; j++) box([cx, 62 + j * 4, 32], [15, 1.6, 1], amber, 2.7);
    }
    for (const s of [-1, 1]) strut([s * 53, 4, 34], [s * 42, 121, 30], 5, carbon);
    for (const y of [117, 129]) box([0, y, 30], [131, 3, 8], 0xca752e);
    for (let i = -6; i < 6; i++) strut([10 * i, i % 2 ? 117 : 129, 30], [10 * i + 10, i % 2 ? 129 : 117, 30], 1.5, steel);
    batch();
    box([0, 122, 30], [18, 11, 13], 0xca752e);
    for (const s of [-1, 1]) box([s * 6, 114, 30], [1.5, 22, 1.5], steel);
    box([0, 101, 30], [17, 11, 12], carbon);
    box([0, 99, 30], [18, 2, 13], amber, 2.8);
    const carriage = batch();
    motion = t => { carriage.position.x = Math.sin(t * .31) * 35; };
  } else if (id === 'forum') {
    // A fan of ivory acoustic shells around a glass assembly chamber.
    tower(14, 48, 40, 51, glass, -2.2);
    ring(62, 50, 2.5, amber, 2.2);
    piece(new THREE.SphereGeometry(1, 24, 12).scale(49, 37, 49).translate(0, 62, 0), 0x31759e, 0.36);
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16;
      const h = 102 - Math.cos(a) * 52;
      const sail = new THREE.SphereGeometry(1, 8, 6).scale(13.5, h / 2, 4)
        .rotateX(0.25).translate(0, h / 2 + 6, 57).rotateY(a);
      piece(sail, porcelain, 0.16);
      strut(radial(54, a, 13), radial(59 + h * 0.12, a, h + 4), 0.9, amber, 2.5);
    }
    for (let i = 0; i < 5; i++) ring(66 + i * 6.5, 49 * Math.sqrt(1 - ((4 + i * 6.5) / 37) ** 2), 1, porcelain);
    for (let i = 0; i < 12; i++) {
      const rib = new THREE.TorusGeometry(49, .6, 4, 16, Math.PI);
      piece(rib.scale(1, 37 / 49, 1).rotateY(i * Math.PI / 12).translate(0, 62, 0), steel);
    }
  } else if (id === 'sentinel') {
    // A slowly turning observation deck with panoramic lenses.
    tower(14, 208, 41, 12, carbon, 0, 0, 0, 8);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      strut(radial(52, a, 10), radial(17, a, 216), 8, steel, 0, 4);
      strut(radial(59, a, 10), radial(20, a, 216), 1, red, 2.2);
    }
    tower(206, 117, 15, 3, steel);
    tower(323, 30, 2, 1.5, red, 2.5);
    tower(202, 10, 21, 31, steel);
    ring(207, 28, 2, red, 3.5);
    batch();
    tower(0, 19, 19, 67, steel, 0, 0, 0, 12);
    tower(19, 10, 66, 66, glass, -1.8, 0, 0, 12);
    tower(29, 10, 68, 42, carbon, 0, 0, 0, 12);
    for (const s of [-1, 1]) {
      box([0, 24, 65 * s], [39, 21, 9], carbon);
      box([0, 24, 70 * s], [34, 7, 2], red, 4);
      box([0, 24, 72 * s], [6, 7, 2], amber, 5);
    }
    const radar = batch();
    radar.position.y = 212;
    motion = t => { radar.rotation.y = t * 0.13; };
  } else if (id === 'tether') {
    // Cable borne by four mooring towers with a cargo climber above the terminal.
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + Math.PI / 4;
      const knee = radial(39, a, 182);
      strut(radial(61, a, 10), knee, 14, steel, 0, 7);
      strut(knee, radial(12, a, 384), 7, porcelain, 0, 3);
      strut(radial(48, a, 126), radial(29, a + Math.PI / 2, 266), 2.6, steel);
      strut(radial(31, a, 326), radial(3, a, 521), 1.4, ice, 1.6);
    }
    tower(10, 13, 26, 31, ice, 2);
    for (const [y, r] of [[151, 52], [270, 41], [313, 33], [374, 22]]) {
      tower(y, 12, r * 0.59, r, steel);
      tower(y + 12, 10, r, r, glass, -2);
      ring(y + 22, r, 1.3, ice, 3);
    }
    tower(18, 400, 7, 5, carbon);
    tower(418, 1820, 2.9, 1, steel);
    batch();
    tower(-22, 14, 4, 11, steel);
    tower(-8, 18, 11, 11, carbon);
    tower(10, 18, 11, 4, porcelain);
    ring(7, 11, 1.6, amber, 3.5);
    const climber = batch();
    motion = t => { climber.position.y = 485 + 890 * (1 - Math.cos(t * 0.072)); };
  } else if (id === 'ark') {
    // The seed vessel sits inside a split launch cradle until it lifts clear.
    for (const s of [-1, 1]) {
      strut([s * 36, 10, 0], [s * 56, 174, 0], 16, steel, 0, 7);
      strut([s * 52, 10, 0], [s * 61, 205, 0], 2, mint, 1.8);
      for (let i = 0; i < 4; i++) box([s * 47, 38 + i * 36, 0], [18, 4, 8], carbon);
    }
    tower(14, 14, 39, 30, glass, -1.3);
    ring(28, 30, 2.6, mint, 3.4);
    batch();
    tower(0, 32, 23, 13, carbon);
    tower(32, 79, 15, 34, porcelain);
    tower(111, 44, 34, 29, 0x19614c, -1.5);
    tower(155, 56, 29, 3, porcelain);
    for (const y of [1, 25, 108, 153]) ring(y, y < 100 ? 23 - y * 0.3 : (y === 108 ? 34 : 30), 1.8, mint, 3);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      strut(radial(24, a, 8), radial(37, a, 109), 3, steel);
      strut(radial(37, a, 109), radial(31, a, 156), 3, porcelain);
      strut(radial(31, a, 156), radial(3, a, 212), 3, steel, 0, 1);
    }
    const vessel = batch();
    const plume = glow(mint, 26, 76, 120);
    motion = t => {
      const lift = THREE.MathUtils.smoothstep(t, 0, 8);
      vessel.position.y = 32 + lift * (91 + Math.sin(t * 0.35) * 4);
      plume.position.y = vessel.position.y - 12;
      plume.material.opacity = lift;
    };
  }
  if (parts.length) batch();
  motion?.(0);
  const height = new THREE.Box3().setFromObject(root).max.y;
  let commissioned: number | undefined;

  return {
    root,
    update(progress: number, t: number) {
      // Reel out the orbital cable only after its station has finished rising.
      const y = id === 'tether' ? 425 * progress + Math.max(progress - 0.9, 0) * 18200 : height * progress;
      limit.value = progress >= 1 ? 1e5 : y + 3;
      if (halo) halo.visible = progress >= 1;
      if (progress >= 1) commissioned ??= t;
      else commissioned = undefined;
      motion?.(commissioned === undefined ? 0 : t - commissioned);
    },
    dispose() {
      root.removeFromParent();
      root.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      halo?.material.dispose();
      mat.dispose();
    },
  };
}

export function createLandmarks(scene: THREE.Scene, shared: Shared, reducedMotion: boolean) {
  const docks = new Map<string, ReturnType<typeof build>>();
  let panels: THREE.Texture | undefined;
  return {
    update(projects: readonly Project[], seconds: number) {
      for (const [id, dock] of docks) if (!projects.some(p => p.id === id)) {
        dock.dispose();
        docks.delete(id);
      }
      for (const { id, progress } of projects) {
        let dock = docks.get(id);
        if (!dock) {
          dock = build(id, shared, panels ??= cladding());
          docks.set(id, dock);
          scene.add(dock.root);
        }
        dock.update(progress, reducedMotion ? 0 : seconds);
      }
    },
  };
}
