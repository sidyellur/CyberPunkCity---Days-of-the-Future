import * as THREE from 'three';
import { BLOCKS, PITCH, blockCenter, mulberry, type Shared } from './city';

// One signal cycle keeps both directions of the vehicle flow in phase.
export const trafficClock = new WeakMap<Shared, number>();

const steel = 0x304151, silver = 0x83909d, dark = 0x111a24, amber = 0xffad42;
const cold = 0xc6f1ff, orange = 0xd47324;

type Footprint = { x: number; z: number; w: number; d: number };
type Piece = { transform: THREE.Matrix4; tint: THREE.Color; light: boolean };
type Lot = { parts: Piece[]; shadows: Footprint[] };
type Lens = { axis: number; height: number };

function kit() {
  const parts: Piece[] = [], shadows: Footprint[] = [];
  const origin = new THREE.Matrix4();
  function turn(x: number, z: number, side: number) {
    origin.makeRotationY(Math.PI * .5 * side).setPosition(x, 0, z);
  }
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, intensity = 0, angle = 0) {
    const transform = new THREE.Matrix4().makeRotationZ(angle).scale(new THREE.Vector3(w, h, d))
      .setPosition(x, y, z).premultiply(origin);
    parts.push({ transform, tint: new THREE.Color(color).multiplyScalar(intensity || 1), light: intensity > 0 });
  }
  function shadow(x: number, z: number, w: number, d: number) {
    const v = new THREE.Vector3(x, 0, z).applyMatrix4(origin);
    const swap = Math.abs(origin.elements[0]) < .1;
    shadows.push({ x: v.x, z: v.z, w: swap ? d : w, d: swap ? w : d });
  }
  return { parts, shadows, turn, box, shadow };
}

// Supplies and lifting rigs occupy the margins of unissued plots, leaving
// the centre free for the player's survey marker. A brief clears the yard.
function site(index: number): Lot {
  const { x, z } = blockCenter(index % BLOCKS, Math.floor(index / BLOCKS));
  const k = kit(), { box, shadow } = k;
  const r = mulberry(841 * index + 101);
  const side = Math.floor(r() * 4);
  const colors = [0x385468, 0x774435, 0x756641, 0x355e66, 0x5a6675];
  k.turn(x, z, side);

  // Spare slabs, prefabricated units and guide rails.
  const stacks = Math.floor(r() * 4);
  for (let i = 0; i < stacks; i++) {
    const u = -17 + i * 15;
    const depth = 2.7;
    const levels = 1 + Math.floor(r() * 2.4);
    shadow(u, 21, 12, depth);
    for (let j = 0; j < levels; j++) {
      const y = j * 2.8 + 1.46;
      box(colors[Math.floor(r() * colors.length)], u, y, 21, 12, 2.72, depth);
      box(dark, u, y - 1.28, 21, 12.1, .15, depth + .08);
      box(silver, u, y + 1.33, 21, 12.08, .12, depth + .03);
      box(0xd6d4b9, u + 3, y, 22.36, 3.2, .53, .04);
      for (const dz of [-.41, .41]) box(silver, u, y, 21+dz, 12.08, 2.67, .068);
      for (const off of [-5.8, 5.8]) box(steel, u + off, y, 21, .24, 2.8, depth + .16);
    }
  }
  for (const j of [-1, 1]) {
    const u = j * (13 + r() * 9);
    const v = r() * 10 - 11;
    shadow(u, v, 5.5, 10);
    const n = 1 + Math.floor(r() * 4);
    for (let f = 0; f < n; f++) {
      box(f % 2 ? 0x637280 : 0x4b5662, u, f * .63 + .32, v, 5.5, .57, 10);
    }
    for (const dx of [-2.3, 2.3]) box(steel, u + dx, n * .315, v, .35, n * .63, 10.1);
  }

  k.turn(x, z, side + 2);
  if (r() < .17 && Math.abs(x) + Math.abs(z) > PITCH) {
    // Tower crane. The backstay fits within the plot and the hook hangs
    // over the empty assembly area away from all four sidewalks.
    const h = 23 + 13 * r();
    const safety = 0xff351d;
    shadow(-13, 19, 8, 8);
    box(steel, -13, .89, 19, 7, 1.78, 7);
    for (const t of [-1, 1]) {
      for (const a of [-1, 1]) box(orange, -13 + a * 1.4, h * .5, 19 + t * 1.4, .36, h, .36);
      const rung = h / 8;
      for (let j = 0; j < 8; j++) {
        box(orange, -13, rung * (j + .5), 19 + t * 1.4, .24, Math.hypot(rung, 2.8), .24, 0,
          (j % 2 ? -1 : 1) * Math.atan(2.8 / rung));
      }
      box(amber, 0, h + t * .94, 19, 48, .4, 1.8);
      for (let j = -22; j < 24; j += 4) box(orange, j, h, 19 + t * .8, 4.4, .22, .22, 0, (j+22) % 8 ? .45 : -.45);
    }
    box(steel, -21, h + 1.3, 19, 5.5, 2.55, 3.8);
    box(0xb9c3c3, -10, h - 2.3, 19, 3, 3.2, 3);
    box(0x223644, -10, h - 2.1, 19, 3.15, 1.9, 3.02);
    box(cold, -10, h - 3.9, 19, 2.4, .2, 2.1, 3);
    box(orange, -13, h + 4, 19, .73, 8, .73);
    for (const dx of [-11, 37]) {
      box(steel, -13 + dx / 2, h + 4.45, 19, Math.hypot(dx, 7), .14, .14, 0, Math.atan(-7 / dx));
      box(safety, -13 + dx, h + 1.36, 19, .5, .41, .5, 4);
    }
    box(safety, -13, h + 8.2, 19, .56, .45, .56, 5);
    box(steel, 15, h - 6, 19, .15, 11, .16);
    box(amber, 15, h - 12, 19, 1.6, 1.08, 1);
  } else if (r() < .32) {
    // A row of concrete piers waiting for the district's superstructure.
    const rise = r() * 1.7 + 1.1;
    for (const u of [-18, -6, 6, 18]) {
      shadow(u, 21, 7, 6);
      box(steel, u, .56, 21, 7, 1.1, 6);
      box(0x88929a, u, 1.1+rise, 21, 5, rise * 2, 4);
      box(0x39444f, u, 1.1+rise*2, 21, 5.4, .32, 4.5);
      for (const du of [-2, 2]) {
        box(steel, u+du, 1.9+rise*2, 21, .19, 1.6, .19);
        box(amber, u+du, 2.74+rise*2, 21, .28, .21, .28, 2);
      }
    }
  } else {
    // Power cabinets, a temporary works office and a floodlight.
    const px = r() * 32 - 16;
    shadow(px, 22.5, 11, 6);
    box(steel, px, 1.61, 22.5, 11, 3.15, 6);
    box(silver, px, 3.24, 22.5, 11.6, .23, 6.25);
    box(dark, px, 1.95, 22.5, 10.2, 1.22, 6.08);
    box(r() < .45 ? amber : cold, px + 2.1, 1.97, 22.5, 5.2, .84, 6.13, 1.1);
    box(silver, px - 3.53, 1.29, 22.5, 1.57, 2.45, 6.2);
    box(dark, px - 3.53, 1.48, 22.5, .93, .79, 6.23);
    box(steel, px - 2.41, 1.18, 22.5, .29, .52, 6.21);
    box(amber, px - 2.41, 1.33, 22.5, .12, .11, 6.23, 1.6);
    for (let j = 0; j < 6; j++) box(steel, px-.25+j*.94, 1.97, 22.5, .083, .92, 6.16);
    box(steel, px-2, 3.91, 22.5, 3, 1.35, 3.4);
    box(silver, px-2, 4.58, 22.5, 3.1, .15, 3.45);
    box(dark, px - 6.2, 3.5, 24, .26, 7, .26);
    box(steel, px - 6.2, 7.1, 24, 2.35, 1.22, .45);
    box(cold, px - 6.2, 7.1, 24, 2.03, .91, .48, 3);
  }
  return k;
}

// Street fittings use the outer 80 cm of the curb. The main walking lane
// and the separate commuter tracks at 31.9 m and 32.8 m stay clear.
function curb() {
  const k = kit(), { box } = k;
  const u = 33.46;
  box(steel, u, .65, u, .47, 1.12, .47);
  box(silver, u, .16, u, .61, .16, .61);
  box(dark, u, 1.21, u, .49, .16, .49);
  box(silver, u, 3.83, u, .19, 5.5, .19);
  box(steel, u, 6.39, 35.48, .23, .28, 4.5);
  box(amber, u, 1.08, u, .61, .08, .61, 1.4);
  box(steel, u, 5.42, 37.4, .51, 1.68, .73);
  box(dark, u+.25, 5.42, 37.4, .06, 1.55, .58);
  for (const y of [4.91, 5.35, 5.79]) box(steel, u+.37, y+.2, 37.4, .26, .035, .44);
  for (let j = 0; j < 6; j++) box(silver, u-.257, 4.92 + j * .09, 37.4, .03, .028, .44);
  box(steel, u, 5.99, 37.4, .76, .09, .89);
  box(0x162531, u, 2.16, u, .42, .8, .63);
  box(cold, u, 2.26, u, .44, .22, .4, 1.64);
  // Paired protection posts beside the crossing.
  for (const a of [-28, 28]) {
    box(steel, a, .59, u, .25, 1.02, .25);
    box(silver, a, .18, u, .32, .2, .32);
    box(amber, a, .92, u, .26, .11, .26, 1.7);
    box(silver, a, 1.11, u, .27, .07, .27);
  }
  // Slatted bench with an under-seat light and a utility enclosure.
  box(steel, -8.4, .31, u, 2.12, .47, .52);
  for (let i = 0; i < 4; i++) box(0x937354, -8.4, .58, u + i * .151 - .225, 2.32, .09, .13);
  box(amber, -8.4, .42, u - .27, 1.88, .058, .05, 2);
  box(steel, 5, .7, u, 1.22, 1.28, .61);
  box(silver, 5, 1.35, u, 1.26, .09, .65);
  box(dark, 5, .93, u, 1.04, .36, .64);
  for (let j = 0; j < 3; j++) box(silver, 5, .8 + j * .12, u, .95, .024, .66);
  box(cold, 5.44, .55, u, .05, .14, .63, 1.8);
  return k.parts;
}

export function createStreets(scene: THREE.Scene, shared: Shared) {
  const unit = new THREE.BoxGeometry();
  const metal = new THREE.MeshLambertMaterial();
  // Exposed steel sheet on the longer modules is ribbed. Fade its
  // corrugations out with screen-space derivatives at skyline distances.
  metal.onBeforeCompile = shader => {
    const vars = 'varying vec3 vModule;\n';
    shader.vertexShader = vars + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float w = length(instanceMatrix[0].xyz);
      float h = length(instanceMatrix[1].xyz);
      vModule = vec3(position.x * w, position.y + .5, w > 9. && h > 2.5 && abs(normal.z) > .8 ? 1. : 0.);
    `);
    shader.fragmentShader = vars + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float ridge = cos(vModule.x * 18.);
      float fade = 1. - smoothstep(.06, .32, fwidth(vModule.x));
      outgoingLight *= 1. + (ridge * .26 - .16) * vModule.z * fade;
      outgoingLight *= .69 + .34 * smoothstep(.0, .55, vModule.y);
      #include <opaque_fragment>
    `);
  };
  const emit = new THREE.MeshBasicMaterial();
  function pool(capacity: number, material: THREE.Material) {
    const m = new THREE.InstancedMesh(unit, material, capacity);
    m.count = 0;
    m.frustumCulled = false;
    m.receiveShadow = material === metal;
    scene.add(m);
    return m;
  }
  function batch(size: number) {
    const solid = pool(size, metal), lit = pool(size, emit);
    const temp = new THREE.Matrix4();
    return {
      clear() { solid.count = lit.count = 0; },
      add(piece: Piece, transform?: THREE.Matrix4) {
        const m = piece.light ? lit : solid;
        m.setMatrixAt(m.count, transform ? temp.multiplyMatrices(transform, piece.transform) : piece.transform);
        m.setColorAt(m.count++, piece.tint);
      },
      finish() {
        for (const m of [solid, lit]) {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
      },
    };
  }
  const lots = Array.from({ length: BLOCKS ** 2 }, (_, i) => site(i));
  const yards = batch(lots.reduce((n, lot) => n + lot.parts.length, 0));
  // At most five rows by five columns fit the 161 m detail radius.
  const props = curb(), street = batch(props.length * 4 * 25);
  const bulbs = new THREE.InstancedMesh(new THREE.CylinderGeometry(.5,.5,1,12).rotateZ(Math.PI/2),
    new THREE.MeshBasicMaterial({ toneMapped: false }), 4 * 25 * 3);
  bulbs.count = 0;
  bulbs.frustumCulled = false;
  scene.add(bulbs);
  const lenses: Lens[] = [];
  const last = new THREE.Vector3(0, -1000, 0);
  const transform = new THREE.Matrix4();
  const red = new THREE.Color(0xff2606).multiplyScalar(2.85);
  const amberLamp = new THREE.Color(0xffa420).multiplyScalar(3.5);
  const green = new THREE.Color(0x12ff81).multiplyScalar(1.7);
  const off = new THREE.Color(0x172124);
  let active = -1;
  return {
    paint(occupied: Set<number>, g: CanvasRenderingContext2D) {
      yards.clear();
      g.fillStyle = '#0006';
      lots.forEach(({ parts, shadows }, i) => {
        if (occupied.has(i)) return;
        for (const part of parts) yards.add(part);
        for (const { x, z, w, d } of shadows) {
          for (const a of [1.6, .4]) g.fillRect(x - w / 2 - a, z - d / 2 - a, w + 2 * a, d + 2 * a);
        }
      });
      yards.finish();
    },
    frame(camera: THREE.Camera) {
      if (last.distanceToSquared(camera.position) > 8 ** 2) {
        last.copy(camera.position);
        street.clear();
        bulbs.count = 0;
        lenses.length = 0;
        active = -1;
        for (let i = 0; i < lots.length; i++) {
          const { x, z } = blockCenter(i % BLOCKS, Math.floor(i / BLOCKS));
          if ((x - last.x) ** 2 + (z - last.z) ** 2 + last.y ** 2 > 161 ** 2) continue;
          for (let side = 0; side < 4; side++) {
            transform.makeRotationY(side * Math.PI * .5).setPosition(x, 0, z);
            for (const piece of props) street.add(piece, transform);
            for (let j = 0; j < 3; j++) {
              const pose = new THREE.Matrix4().makeScale(.11, .32, .36)
                .setPosition(33.79, 5.79 - j * .44, 37.4).premultiply(transform);
              lenses.push({ axis: side % 2, height: j });
              bulbs.setMatrixAt(bulbs.count++, pose);
            }
          }
        }
        bulbs.instanceMatrix.needsUpdate = true;
        street.finish();
      }
      if (!bulbs.count) return;
      // Eastbound cars reach the crossing at .38 of a cycle. Centre
      // their green phase there, a half cycle before the north-south flow.
      const phase = ((trafficClock.get(shared) ?? 0) * 13 / PITCH + .87) % 1;
      const state = Math.floor(phase * 2) * 2 + (phase % .5 > .42 ? 1 : 0);
      if (active === state) return;
      active = state;
      lenses.forEach(({ axis, height }, i) => {
        const stop = axis !== Math.floor(state / 2);
        const which = stop ? 0 : state % 2 ? 1 : 2;
        bulbs.setColorAt(i, which !== height ? off : stop ? red : which === 1 ? amberLamp : green);
      });
      bulbs.instanceColor!.needsUpdate = true;
    },
  };
}
