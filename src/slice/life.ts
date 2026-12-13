// Citizen life is cosmetic. Geometry is instanced, and only street cameras pay
// for detailing the wayfinding posts or articulating individual commuters.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCKS, EXTENT, ORIGIN, PITCH, Shared, mulberry } from './city';

const ink = 0x131a26, glass = 0x263b52, metal = 0x74818c, ice = 0xa5ecff, red = 0xff2315;
const paint = -1;
const tau = Math.PI * 2;

// Each model has a single material. Paint picks up the instance colour, while
// emissive lenses and exposed metal retain their own colours.
class Model {
  pieces: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, x: number, y: number, z: number, tint: number, emit = 0) {
    const c = new THREE.Color(tint === paint ? 0xffffff : tint);
    const size = g.attributes.position.count;
    const colors = new Float32Array(size * 3);
    const surfaces = new Float32Array(size * 2);
    for (let i = 0; i < size; i++) {
      colors.set([c.r, c.g, c.b], i * 3);
      surfaces.set([tint === paint ? 1 : 0, emit], i * 2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('surface', new THREE.BufferAttribute(surfaces, 2));
    this.pieces.push(g.translate(x, y, z));
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, emit = 0) {
    this.add(new THREE.BoxGeometry(w, h, d), x, y, z, tint, emit);
  }
  // Taper and sweep a box at the roof to form sloping windows and bodywork.
  shell(y: number, z: number, w: number, h: number, d: number, taper: number, sweep: number, tint: number) {
    const g = new THREE.BoxGeometry(w, h, d);
    const v = g.attributes.position;
    for (let i = 0; i < v.count; i++) {
      if (v.getY(i) > 0) v.setXYZ(i, v.getX(i) * 0.88, v.getY(i), v.getZ(i) * taper + sweep);
    }
    g.computeVertexNormals();
    this.add(g, 0, y, z, tint);
  }
  finish() {
    return mergeGeometries(this.pieces);
  }
}

function paintMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.28 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 surface; varying vec3 vLamp;\n' + shader.vertexShader.replace(
      '#include <color_vertex>', `
        #include <color_vertex>
        vColor.rgb = mix(color, vColor.rgb, surface.x);
        vLamp = surface.y * vColor.rgb;
      `,
    );
    shader.fragmentShader = 'varying vec3 vLamp;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', 'totalEmissiveRadiance += vLamp;',
    );
  };
  return mat;
}

// Local +Z points towards the front of every vehicle.
function coupe(close: boolean) {
  const m = new Model();
  // Slightly tucked lower fascia, with a raked bonnet.
  m.shell(0.53, 0, 1.92, 0.57, 4.48, 1.02, 0, paint);
  m.shell(1.07, -0.18, 1.74, 0.51, 3.42, 0.49, -0.16, glass);
  m.box(0, 1.33, -0.34, 1.54, 0.05, 1.74, paint);
  m.box(0, 0.69, -2.29, 1.72, 0.082, 0.045, red, 4);
  m.box(0, 0.65, 2.28, 1.78, 0.18, 0.056, ink);
  for (const side of [-1, 1]) {
    m.box(side * 0.64, 0.65, 2.31, 0.41, 0.085, 0.03, ice, 5);
    if (!close) continue;
    m.box(side * 0.813, 1.065, -0.26, 0.068, 0.54, 0.12, ink);
    m.box(side * 0.865, 0.795, -0.17, 0.04, 0.046, 3.36, metal);
    m.box(side * 0.89, 0.69, -0.12, 0.064, 0.032, 0.18, ink);
    m.box(side * 0.89, 0.69, -1.18, 0.064, 0.032, 0.18, ink);
    m.box(side * 0.83, 0.43, 2.28, 0.12, 0.15, 0.06, ink);
    m.box(side * 0.915, 0.53, 2.02, 0.036, 0.044, 0.18, 0xff8829, 1.4);
    m.box(side * 0.95, 0.34, 0, 0.09, 0.1, 2.36, ink);
    m.box(side * 0.96, 0.927, 0.87, 0.25, 0.082, 0.18, ink);
    for (const z of [-1.44, 1.44]) {
      m.add(new THREE.CylinderGeometry(0.36, 0.36, 0.27, 12).rotateZ(Math.PI / 2), side * 0.91, 0.36, z, 0x080a10);
      m.add(new THREE.CylinderGeometry(0.235, 0.235, 0.03, 10).rotateZ(Math.PI / 2), side * 1.05, 0.36, z, metal);
    }
  }
  if (close) {
    m.box(0, 0.39, 2.25, 1.31, 0.15, 0.12, ink);
    m.box(0, 0.63, 2.31, 0.78, 0.018, 0.015, ice, 1.63);
    m.box(0, 0.22, 0, 1.87, 0.084, 4.58, ink);
    m.box(0, 0.82, -2.14, 1.69, 0.041, 0.37, ink);
    m.box(0, 1.359, -0.41, 1.29, 0.01, 1.36, glass);
    m.box(0, 0.4, -2.31, 1.64, 0.19, 0.04, ink);
    m.box(0, 0.44, -2.34, 0.42, 0.11, 0.03, 0xffb35f, 0.6);
  }
  return m.finish();
}

// The commuter service rides the same open corridors as road traffic, with a
// separate flight level for each direction of travel.
function skyBus() {
  const m = new Model();
  m.shell(-0.65, 0, 3.55, 1.35, 18.9, 1.03, 0.19, paint);
  m.shell(0.72, -0.33, 3.15, 1.43, 18, 0.76, -1.24, glass);
  m.box(0, 1.48, -1.57, 2.86, 0.17, 13.72, paint);
  m.box(0, 1.72, -2, 1.78, 0.34, 7, ink);
  for (let i = 0; i < 12; i++) m.box(0, 1.91, -5 + i * 0.55, 1.6, 0.08, 0.15, metal);
  m.box(0, 1.61, 3.53, 1.84, 0.1, 0.78, metal);
  m.box(0, -0.9, 9.7, 2.96, 0.34, 0.19, ink);
  m.box(0, -0.31, -9.56, 3, 0.13, 0.12, red, 3);
  m.box(0, -1.46, 0, 2.67, 0.3, 16, ink);
  m.box(0, -0.36, 9.88, 2.58, 0.12, 0.18, ice, 3);
  for (const side of [-1, 1]) {
    m.box(side * 1.73, -0.66, 0, 0.18, 0.14, 16.6, ice, 2.3);
    for (let j = 0; j < 10; j++) {
      m.box(side * 1.51, 0.64, -7.74 + 1.27 * j, 0.15, 0.93, 1.13, j % 4 ? 0xffcf8f : 0xf2e3bc, j % 3 ? 1 : 0.32);
    }
    m.box(side * 1.5, 1.36, -1.56, 0.16, 0.13, 13.67, ink);
    m.box(side * 1.71, -0.17, -1.55, 0.12, 0.075, 13.64, metal);
    for (let i = 0; i < 8; i++) m.box(side * 1.73, -0.96, -3 + i * 0.72, 0.18, 0.34, 0.18, ink);
    for (const z of [-7, 5.5]) {
      m.box(side * 2, -0.73, z, 0.92, 0.96, 4.54, ink);
      m.box(side * 2, -0.12, z, 1, 0.29, 4.35, metal);
      m.box(side * 2, -0.68, z - 2.3, 0.78, 0.36, 0.14, ice, 4.5);
      m.box(side * 2.47, -0.53, z, 0.11, 0.15, 1.84, red, 2);
      for (const d of [-1.68, 1.68]) m.box(side * 2, -0.66, z + d, 1.07, 1.12, 0.31, metal);
      m.box(side * 2, -0.7, z + 2.24, 0.67, 0.21, 0.12, glass);
    }
  }
  return m.finish();
}

function observer() {
  const m = new Model();
  m.box(0, 0, 0, 1.05, 0.58, 1.5, ink);
  m.box(0, 0.33, 0, 1.2, 0.14, 1.39, metal);
  m.box(0, 0.04, 0.78, 0.86, 0.13, 0.1, red, 3);
  for (const side of [-1, 1]) {
    m.box(side * 0.97, 0.05, 0, 0.94, 0.16, 0.43, metal);
    m.add(new THREE.CylinderGeometry(0.6, 0.46, 0.38, 12), side * 1.37, 0.16, 0, ink);
    m.add(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 12), side * 1.37, -0.05, 0, red, 2);
  }
  return m.finish();
}

// Articulated at shoulders and hips in opposing pairs. Instances share four
// limb meshes, keeping the vertex shader independent of the animation clock.
function commuter() {
  const body = new Model(), arm = new Model(), leg = new Model(), umbrella = new Model();
  // High collar, illuminated visor, seams and pockets preserve the silhouette
  // of a rain jacket even when seen from a few metres away.
  body.add(new THREE.CylinderGeometry(0.218, 0.191, 0.59, 8).scale(1, 1, 0.79), 0, 1.17, 0, paint);
  body.add(new THREE.CylinderGeometry(0.154, 0.183, 0.113, 8), 0, 1.474, 0, ink);
  body.add(new THREE.CylinderGeometry(0.18, 0.195, 0.067, 8).scale(1, 1, 0.81), 0, 0.89, 0, ink);
  body.box(0, 1.18, 0.158, 0.019, 0.496, 0.03, ink);
  body.box(0.098, 1.35, 0.141, 0.073, 0.05, 0.028, ink);
  body.box(0.098, 1.35, 0.161, 0.053, 0.018, 0.018, ice, 1.1);
  for (const side of [-1, 1]) {
    body.add(new THREE.BoxGeometry(0.026, 0.14, 0.035).rotateZ(-0.42 * side), side * 0.116, 1.051, 0.119, ink);
    body.add(new THREE.SphereGeometry(0.081, 6, 4), side * 0.199, 1.374, 0, paint);
  }
  body.add(new THREE.SphereGeometry(0.132, 8, 6).scale(1, 1.26, 1), 0, 1.61, 0.025, 0xa77860);
  body.add(new THREE.SphereGeometry(0.145, 8, 6, 0, tau, 0, 1.92).scale(1, 1.22, 1), 0, 1.64, -0.004, ink);
  body.add(new THREE.CylinderGeometry(0.151, 0.146, 0.085, 10, 1, true, -1.48, 2.96), 0, 1.626, 0.019, 0x0e1627);
  body.add(new THREE.CylinderGeometry(0.153, 0.153, 0.013, 10, 1, true, -1.27, 2.54), 0, 1.63, 0.021, ice, 0.84);
  body.add(new THREE.CylinderGeometry(0.134, 0.093, 0.085, 8, 1, true, -1.45, 2.9), 0, 1.549, 0.023, ink);
  body.box(0, 1.25, -0.19, 0.31, 0.35, 0.14, ink);
  body.box(0, 1.35, -0.263, 0.23, 0.03, 0.02, ice, 0.85);
  arm.add(new THREE.CylinderGeometry(0.073, 0.056, 0.54, 6), 0, -0.24, 0, paint);
  arm.add(new THREE.CylinderGeometry(0.062, 0.058, 0.045, 6), 0, -0.427, 0, ink);
  arm.add(new THREE.SphereGeometry(0.065, 6, 4), 0, -0.55, 0, ink);
  leg.add(new THREE.CylinderGeometry(0.097, 0.064, 0.79, 6), 0, -0.38, 0, 0x233046);
  leg.add(new THREE.CylinderGeometry(0.088, 0.087, 0.118, 6), 0, -0.418, 0, ink);
  leg.box(0, -0.81, 0.042, 0.14, 0.11, 0.25, ink);
  umbrella.add(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 5).rotateX(-0.19).rotateZ(0.111), 0.16, 1.6, 0.294, metal);
  umbrella.add(new THREE.CylinderGeometry(0.46, 0.68, 0.17, 10), 0.09, 2.035, 0.18, paint, 0.13);
  umbrella.add(new THREE.ConeGeometry(0.46, 0.11, 10), 0.09, 2.175, 0.18, paint, 0.18);
  umbrella.add(new THREE.CylinderGeometry(0.68, 0.68, 0.026, 10), 0.09, 1.95, 0.18, ink);
  return { body: body.finish(), arm: arm.finish(), leg: leg.finish(), umbrella: umbrella.finish() };
}

function placard() {
  const m = new Model();
  m.box(0.22, 1.58, 0.41, 0.034, 1.48, 0.035, metal);
  m.box(0.22, 2.32, 0.41, 1.13, 0.66, 0.046, ink);
  m.box(0.22, 2.32, 0.41, 1.06, 0.59, 0.056, red, 0.98);
  for (const side of [-1, 1]) {
    m.add(new THREE.BoxGeometry(0.1, 0.56, 0.072).rotateZ(0.76 * side), 0.22, 2.32, 0.41, 0xffffff, 1);
  }
  return m.finish();
}

function wayfinder() {
  const m = new Model();
  m.box(0, 0.085, 0, 1.45, 0.17, 0.49, ink);
  m.box(0, 1.4, 0, 1.14, 2.72, 0.27, metal);
  m.box(0, 1.74, 0, 1.21, 2.18, 0.36, ink);
  m.box(0, 2.87, 0, 1.37, 0.06, 0.54, paint, 2);
  // A backlit schematic of the local rail line, readable from either side.
  m.box(0, 1.78, 0, 1.07, 1.85, 0.37, glass, 0.6);
  m.box(0, 2.47, 0, 0.93, 0.19, 0.39, paint, 1.2);
  m.box(-0.28, 1.64, 0, 0.034, 1.11, 0.39, paint, 1.4);
  for (let i = 0; i < 5; i++) {
    m.box(-0.28, 1.11 + i * 0.26, 0, 0.095, 0.095, 0.4, 0xf1f7ff, 1.4);
    m.box(0.11, 1.11 + i * 0.26, 0, i % 2 ? 0.45 : 0.33, 0.038, 0.39, 0xd1dcf0, 1);
  }
  return m.finish();
}

// A single ground decal for the tyre contact shadow and both pairs of lights.
function lightPools() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 384;
  const g = canvas.getContext('2d')!;
  g.translate(64, 140);
  g.scale(20, 20);
  function pool(x: number, z: number, w: number, d: number, color: string) {
    g.save();
    g.translate(x, z);
    g.scale(w, d);
    const p = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    p.addColorStop(0, color);
    p.addColorStop(1, 'transparent');
    g.fillStyle = p;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  pool(0, 0, 1.63, 3.6, '#000000');
  for (const x of [-0.73, 0.73]) {
    pool(x, -2.52, 0.76, 2.85, '#ff2218ab');
    pool(x, 4.02, 1.25, 6.8, '#bfe7ff8f');
    pool(x, 2.76, 0.6, 2.55, '#ffffffb0');
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

const colors = (values: number[]) => values.map(c => new THREE.Color(c));
const enamel = colors([0xaac6d1, 0xe6e6df, 0xc9d9dd, 0x334357, 0xfe9c28, 0xaf4333, 0x355c6f, 0x4a434f]);
const fabric = colors([0x6c7184, 0xbe5535, 0x333b57, 0x145975, 0xe3ac22, 0x344153, 0x975789, 0x607f7f]);
const routes = colors([ice, 0xffb455, 0x76d6bd]);
const striker = new THREE.Color(0xff5125);
const white = new THREE.Color(0xffffff);

// All travel times are integer multiples of the time to cover one block.
// Cars cross the island, returning via the far bank where there are bridges,
// or braking and making a semicircular U-turn before the quay elsewhere.
function route(line: number, lane: number, eastWest: boolean) {
  const positiveBridge = Math.abs(line) === 3.5 * PITCH;
  const negativeBridge = positiveBridge && !(eastWest && line < 0);
  const plus = (BLOCKS + (negativeBridge ? 3 : 0) + (positiveBridge ? 3 : 1)) * PITCH;
  const minus = (BLOCKS + (positiveBridge ? 3 : 0) + (negativeBridge ? 3 : 1)) * PITCH;
  const travel = plus + minus;
  return { line, lane, eastWest, positiveBridge, negativeBridge, plus, travel };
}

function follow(r: ReturnType<typeof route>, distance: number, pos: THREE.Vector2, forward: THREE.Vector2) {
  const d = distance % r.travel;
  const outward = d < r.plus;
  const dir = outward ? 1 : -1;
  const startBridge = outward ? r.negativeBridge : r.positiveBridge;
  const endBridge = outward ? r.positiveBridge : r.negativeBridge;
  let along = d - (outward ? 0 : r.plus) - (startBridge ? 3 * PITCH : 0) + ORIGIN;
  let angle = 0;
  if (!endBridge && along > EXTENT / 2) {
    const straight = 8;
    const length = 2 * straight + Math.PI * r.lane;
    const t = (along - EXTENT / 2) / PITCH;
    // Smoothly brake to the apex, accelerating back to cruise speed on exit.
    const slow = (PITCH - length) / 4;
    const arc = (length - slow) * t + slow * (1 + (2 * t - 1) ** 5) / 2;
    angle = THREE.MathUtils.clamp((arc - straight) / r.lane, 0, Math.PI);
    along = EXTENT / 2 + Math.min(arc, straight, length - arc) + r.lane * Math.sin(angle);
  }
  const side = r.eastWest ? dir : -dir;
  const cross = r.line + side * Math.cos(angle) * r.lane;
  pos.set(dir * along, cross);
  forward.set(dir * Math.cos(angle), -side * Math.sin(angle));
  if (!r.eastWest) {
    pos.set(pos.y, pos.x);
    forward.set(forward.y, forward.x);
  }
}

export function createLife(scene: THREE.Scene, shared: Shared, reduced: boolean) {
  const rng = mulberry(0x740a);
  const root = new THREE.Group();
  root.name = 'Street life';
  scene.add(root);

  const painted = paintMaterial();
  const batches: THREE.InstancedMesh[] = [];
  function batch(name: string, g: THREE.BufferGeometry, count: number, mat: THREE.Material = painted) {
    const mesh = new THREE.InstancedMesh(g, mat, count);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    batches.push(mesh);
    root.add(mesh);
    return mesh;
  }
  function put(mesh: THREE.InstancedMesh, transform: THREE.Matrix4, tint = white) {
    if (mesh.material === painted) mesh.setColorAt(mesh.count, tint);
    mesh.setMatrixAt(mesh.count++, transform);
  }

  const vehicle = new THREE.Vector2(), heading = new THREE.Vector2();
  const traffic: {
    route: ReturnType<typeof route>; offset: number; threshold: number; color: THREE.Color; scale: number;
  }[] = [];
  for (let road = 0; road <= BLOCKS; road++) {
    for (const lane of [2, 5.5]) {
      for (const eastWest of [false, true]) {
        const path = route(ORIGIN + road * PITCH, lane, eastWest);
        for (let j = 0; j < path.travel / PITCH; j++) {
          traffic.push({
            route: path,
            // Both axes run a green wave. Half a block of separation and
            // bounded jitter let the two flows cross without collisions.
            offset: (j + (eastWest ? 0.62 : 0.12)) * PITCH + (rng() - 0.5) * 15,
            threshold: rng() * (Math.abs(path.line) < 64 ? 0.4 : path.positiveBridge ? 0.7 : 1),
            color: enamel[Math.floor(rng() * enamel.length)], scale: 0.91 + rng() * 0.18,
          });
        }
      }
    }
  }
  const cars = batch('Coupe', coupe(true), traffic.length);
  const distant = batch('Distant traffic', coupe(false), traffic.length);
  const pools = batch('Reflected headlights', new THREE.PlaneGeometry(6.4, 19.2).rotateX(-Math.PI / 2).translate(0, 0.038, 2.6), traffic.length, lightPools());
  const bus = batch('Aerial commuter service', skyBus(), 16);
  const drone = batch('Civic observers', observer(), 24);
  const cone = batch('Survey lights', new THREE.CylinderGeometry(0.18, 4, 11, 16, 1, true).translate(0, -5.5, 0), 24,
    new THREE.MeshBasicMaterial({ color: 0xff4121, transparent: true, opacity: 0.115, depthWrite: false, blending: THREE.AdditiveBlending }));
  const g = commuter();
  const torsos = batch('Commuters', g.body, 192);
  const arms = batch('Sleeves', g.arm, 384);
  const legs = batch('Boots', g.leg, 384);
  const umbrellas = batch('Umbrellas', g.umbrella, 192);
  const shadows = batch('Contact shadows', new THREE.PlaneGeometry(1.1, 1.6).rotateX(-Math.PI / 2), 192,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.78, depthWrite: false, map: shared.sprite }));
  const pickets = batch('Walkout', placard(), 20);
  const stops = batch('Wayfinding', wayfinder(), BLOCKS * BLOCKS * 2);

  const lightsGeo = new THREE.BufferGeometry();
  const points = new THREE.BufferAttribute(new Float32Array((traffic.length * 2 + 100) * 3), 3);
  const hues = new THREE.BufferAttribute(new Float32Array(points.array.length), 3);
  lightsGeo.setAttribute('position', points);
  lightsGeo.setAttribute('color', hues);
  const lights = new THREE.Points(lightsGeo, new THREE.PointsMaterial({
    vertexColors: true, size: 6, blending: THREE.AdditiveBlending, depthWrite: false,
    transparent: true, map: shared.sprite, toneMapped: false,
  }));
  lights.frustumCulled = false;
  root.add(lights);
  let n = 0;
  function halo(x: number, y: number, z: number, warm: boolean, intensity: number) {
    points.setXYZ(n, x, y, z);
    if (warm) hues.setXYZ(n, 1.55 * intensity, 0.045 * intensity, 0.009 * intensity);
    else hues.setXYZ(n, 0.59 * intensity, 0.94 * intensity, 1.15 * intensity);
    n++;
  }

  const pose = new THREE.Object3D();
  function place(x: number, y: number, z: number, angle: number, size = 1) {
    pose.position.set(x, y, z);
    pose.rotation.set(0, angle, 0);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    return pose.matrix;
  }
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), bounds = new THREE.Sphere();
  const seen = (x: number, y: number, z: number, r: number) => {
    bounds.center.set(x, y, z);
    bounds.radius = r;
    return frustum.intersectsSphere(bounds);
  };
  const world = new THREE.Matrix4(), joint = new THREE.Matrix4();
  function walker(x: number, z: number, heading: number, phase: number, index: number, rain: boolean, rally: boolean) {
    if (torsos.count >= 192 || !seen(x, 1, z, 2.5)) return;
    const step = Math.sin(phase) * 0.41;
    const coat = rally && index % 3 !== 1 ? striker : fabric[index % fabric.length];
    const open = rain && !rally && index % 3 === 1;
    const sign = rally && index % 3 === 0;
    const height = 0.93 + (index % 7) * 0.023;
    world.copy(place(x, 0.094, z, heading, height));
    put(shadows, world);
    world.elements[13] -= 0.012 + 0.055 * (step / 0.41) ** 2;
    put(torsos, world, coat);
    if (open) put(umbrellas, world, coat);
    if (sign) put(pickets, world);
    for (const side of [-1, 1]) {
      joint.makeRotationX(step * side).setPosition(side * 0.107, 0.87, 0).premultiply(world);
      put(legs, joint);
      joint.makeRotationX((open || sign) && side === 1 ? -0.85 : -step * side).setPosition(side * 0.224, 1.4, 0).premultiply(world);
      put(arms, joint, coat);
    }
  }
  function footTraffic(t: number, camera: THREE.Camera, density: number, strike: boolean, rain: boolean, glow: boolean) {
    const { x, y, z } = camera.position;
    if (y > 140) return;
    const radius = glow ? 112 : 78;
    const pace = Math.ceil(3 + density * 25);
    for (let i = 0; i < BLOCKS * BLOCKS; i++) {
      const cx = ORIGIN + (i % BLOCKS + 0.5) * PITCH;
      const cz = ORIGIN + (Math.floor(i / BLOCKS) + 0.5) * PITCH;
      if (Math.abs(cx - x) > radius + 34 || Math.abs(cz - z) > radius + 34) continue;
      for (const side of [-1, 1]) {
        if (seen(cx + side * 33.36, 1.5, cz + side * 14, 2)) {
          put(stops, place(cx + side * 33.36, 0.08, cz + side * 14, side * Math.PI / 2), routes[i % routes.length]);
        }
      }
      for (let j = 0; j < pace; j++) {
        // Pedestrians circulate on the sidewalk of their own block. The two
        // directions have separate tracks and slightly different strides.
        const index = i * 37 + j;
        const dir = index % 2 ? 1 : -1;
        const half = 32.34 + dir * 0.43;
        const distance = t * (1.18 + (index % 4) * 0.11);
        const progress = (4 + ((distance * dir / (half * 2) + index * 1.52786) % 4)) % 4;
        const edge = Math.floor(progress);
        const u = (progress - edge - 0.5) * half * 2;
        const px = cx + (edge === 0 ? u : edge === 1 ? half : edge === 2 ? -u : -half);
        const pz = cz + (edge === 0 ? -half : edge === 1 ? u : edge === 2 ? half : -u);
        if ((px - x) ** 2 + (pz - z) ** 2 + y * y > radius * radius) continue;
        walker(px, pz, (dir - edge) * Math.PI / 2, distance * 4.4 + index, index, rain, false);
      }
    }
    if (strike) {
      // A walkout leaves the streets quieter and the central plaza crowded.
      for (let i = 0; i < 52; i++) {
        const a = Math.floor(i / 13) * tau / 4 + ((i % 13) - 6) * 0.045;
        const r = 28.75 + Math.sin(i * 1.83) * 1.6;
        const turn = Math.sin(i * 8.47 + t * 0.93) * 0.28;
        walker(Math.sin(a) * r, Math.cos(a) * r, a + Math.PI + turn, 0, i, rain, true);
      }
    }
  }

  return {
    update(clock: number, camera: THREE.Camera, citizens: number, oversight: number, strike: boolean, glow: boolean, rain: boolean) {
      const t = reduced ? 0 : clock;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const mesh of batches) mesh.count = 0;
      n = 0;
      const density = Math.min(1, 0.065 + Math.sqrt(citizens / 2600) * 0.81) * (strike ? 0.46 : 1);
      const headway = density * (glow ? 0.58 : 0.35);
      const eye = camera.position;
      for (const car of traffic) {
        if (car.threshold > headway) continue;
        follow(car.route, car.offset + t * 13, vehicle, heading);
        const x = vehicle.x, z = vehicle.y, dx = heading.x, dz = heading.y;
        if (!seen(x, 1, z, 14)) continue;
        const d2 = (x - eye.x) ** 2 + eye.y ** 2 + (z - eye.z) ** 2;
        const angle = Math.atan2(dx, dz);
        const matrix = place(x, 0, z, angle, car.scale);
        if (glow || d2 < 420 ** 2) put(d2 < 86 ** 2 ? cars : distant, matrix, car.color);
        if (glow || d2 < 140 ** 2) put(pools, matrix);
        const brightness = Math.min(1.6, d2 / 21000 + 0.16);
        const tip = 2.4 * car.scale;
        halo(x + dx * tip, 0.75, z + dz * tip, false, brightness);
        halo(x - dx * tip, 0.75, z - dz * tip, true, brightness);
      }
      // The express crosses the downtown roofline. Other services weave
      // between towers, above the open road corridors.
      const service = Math.floor((glow ? 5 : 4) + density * (glow ? 11 : 5));
      for (let i = 0; i < service; i++) {
        const axis = i % 2;
        const dir = i % 4 < 2 ? 1 : -1;
        const line = ORIGIN + PITCH * ((i * 3 + 4) % (BLOCKS + 1));
        const s = i === 1 ? (t * 26 + 654) % 1420 - 710 : (((t * 36 + 1160 + i * 613) % 2200) - 1100) * dir;
        const altitude = i === 1 ? 133 : 48 + (i % 4) * 24;
        const x = axis ? s : line, z = axis ? line : s;
        const dx = axis ? dir : 0, dz = axis ? 0 : dir;
        if (!seen(x, altitude, z, 14)) continue;
        const size = i === 1 ? 1.35 : 1;
        put(bus, place(x, altitude, z, Math.atan2(dx, dz), size), enamel[i % enamel.length]);
        halo(x + size * 10 * dx, altitude, z + size * 10 * dz, false, 2);
        halo(x - size * 10 * dx, altitude, z - size * 10 * dz, false, 2);
      }
      // Policy choices are also visible on the street. A private city has no
      // observers. Total oversight patrols the avenues with lit survey cones.
      const observers = oversight === 2 ? 20 : oversight === 1 ? 2 : 0;
      for (let i = 0; i < observers; i++) {
        const line = ORIGIN + ((i * 7 + 4) % (BLOCKS + 1)) * PITCH;
        const a = t * 0.051 + i * 2.4;
        const along = Math.sin(a) * 340;
        const m = place(i % 2 ? line : along, 11.15 + 0.12 * Math.sin(a * 9), i % 2 ? along : line,
          (i % 2 ? 0 : Math.PI / 2) + (Math.cos(a) < 0 ? Math.PI : 0));
        put(drone, m);
        if (oversight === 2) put(cone, m);
      }
      footTraffic(t, camera, density, strike, rain, glow);
      for (const mesh of batches) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      lightsGeo.setDrawRange(0, n);
      points.needsUpdate = hues.needsUpdate = true;
    },
  };
}
