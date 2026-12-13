import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PITCH, mulberry } from './city';

export const QUAY = 384;
const SHORE = 685;
const BAYS = 160;

// Recessed service courts, freight lanes and apron LEDs on the far bank.
function docks() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const g = tile.getContext('2d')!;
  const rng = mulberry(21);
  g.fillStyle = '#121c2e';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#2e3a47';
  g.fillRect(17, 17, 222, 222);
  for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
    const xx = 22 + 54 * x, zz = 22 + 54 * z;
    g.fillStyle = rng() < .5 ? '#1c2635' : '#151d28';
    g.fillRect(xx, zz, 50, 50);
    g.fillStyle = '#3a4956';
    g.fillRect(xx + 3, zz + 3, 40, 3);
    g.fillRect(xx + 3, zz + 3, 3, 40);
    g.fillStyle = '#526172';
    for (let i = 0; i < 5; i++) g.fillRect(xx + 9, zz + 10 + i * 6, 14 + 17 * rng(), 3);
  }
  for (let i = 0; i < 4; i++) {
    g.translate(256, 0); g.rotate(Math.PI / 2);
    for (let x = 0; x < 250; x += 10) {
      g.fillStyle = '#acbcb7';
      g.fillRect(x, 2, 6, 1);
      g.fillStyle = rng() < .6 ? '#a6511b' : '#5db8cb';
      g.fillRect(x, 14, rng() * 9, 1 + 3 * rng());
    }
  }
  const tex = new THREE.CanvasTexture(tile);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Tidal basin with a concrete sea wall, a chain of cargo piers and seven
// links to the older city. All steelwork, concrete and lights use two draws.
function civilWorks(scene: THREE.Scene) {
  const structure: { matrix: THREE.Matrix4; tint: THREE.Color }[] = [];
  const lamps: typeof structure = [];
  const rng = mulberry(9803);
  const concrete = 0x526174, steel = 0x293645, asphalt = 0x232c38, aqua = 0x9beaff, gold = 0xffad60;
  const up = new THREE.Vector3(0, 1, 0);
  const rotation = new THREE.Matrix4();
  function beam(c: number, a: number[], b: number[], width: number, depth: number, lit = false) {
    const start = new THREE.Vector3().fromArray(a);
    const axis = new THREE.Vector3().fromArray(b).sub(start);
    const scale = new THREE.Vector3(width, axis.length(), depth);
    const q = new THREE.Quaternion().setFromUnitVectors(up, axis.clone().normalize());
    const matrix = new THREE.Matrix4().compose(start.addScaledVector(axis, 0.5), q, scale).premultiply(rotation);
    (lit ? lamps : structure).push({ matrix, tint: new THREE.Color(c) });
  }
  function box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, lit = false) {
    const matrix = new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z).premultiply(rotation);
    (lit ? lamps : structure).push({ matrix, tint: new THREE.Color(c) });
  }
  function bridge(x: number, cable: boolean) {
    const end = Math.sqrt(SHORE ** 2 - x ** 2) + 12;
    const length = end - QUAY, mid = QUAY + length / 2;
    box(steel, x, -2.3, mid, 13, 2.2, length);
    box(asphalt, x, -0.77, mid, 18, 1.5, length);
    box(0xeeb880, x, 0.03, mid, 0.2, 0.07, length);
    for (const side of [-1, 1]) {
      const rail = x + side * 8.7;
      box(concrete, rail, 0.52, mid, 0.56, 1.15, length);
      box(cable ? aqua : gold, rail, 1.17, mid, 0.27, 0.17, length, true);
      for (let z = QUAY + 8; z < end; z += 8) box(0xa5acb2, x + side * 4, 0.03, z, 0.19, 0.08, 3);
      for (let z = QUAY + 16; z < end; z += 25) {
        box(steel, rail, 4, z, 0.29, 8, 0.29);
        box(gold, rail - side * 1.4, 8, z, 3.1, 0.31, 0.53, true);
      }
      if (cable) {
        const h = 56, tip = x + side * 3;
        beam(concrete, [rail + side * 2, -5, mid], [tip, h, mid], 3.1, 4.4);
        beam(aqua, [rail + side * 2, 0, mid + 2.23], [tip, h, mid + 2.23], 0.42, 0.65, true);
        box(0xff4834, tip, h, mid, 3.15, 0.88, 4.5, true);
        for (let i = 0; i < 7; i++) for (const dir of [-1, 1]) {
          const deckZ = mid + dir * (26 + i * 11);
          beam(0x91a0ac, [tip + 0.32 * (6 - i) * side, h - 19 + i * 2.8, mid], [rail, 0.8, deckZ], 0.32, 0.32);
        }
      }
    }
    if (cable) {
      box(concrete, x, 28, mid, 14, 3.5, 4);
      box(steel, x, -4.1, mid, 27, 5.5, 14);
      box(gold, x, -3.6, mid, 27.2, 0.54, 14.1, true);
    } else {
      for (let z = QUAY + 25; z < end; z += 45) box(concrete, x, -5, z, 11, 5.5, 5.6);
    }
  }

  for (let side = 0; side < 4; side++) {
    rotation.makeRotationY(side * Math.PI / 2);
    // Local +Z faces the shore. Openings at the north and west reserve
    // access for the waterfront megaprojects chosen by the player.
    box(concrete, 0, -4.05, QUAY - 2, QUAY * 2, 8, 4);
    box(steel, 0, -1.8, QUAY, QUAY * 2, 1.4, 1.4);
    box(steel, 0, -4.7, QUAY, QUAY * 2, 0.9, 1.4);
    for (let i = -4; i <= 4; i++) {
      const x = i * PITCH;
      box(steel, x, 0.49, QUAY - 0.6, 64, 0.98, 1.2);
      box(aqua, x, 1, QUAY - 0.6, 64, 0.2, 0.62, true);
      for (const offset of [-30, -10, 10, 30]) {
        box(asphalt, x + offset, -3.5, QUAY + 0.6, 2.5, 7, 1.8);
        box(gold, x + offset, -1.1, QUAY + 1.55, 1.7, 0.4, 0.22, true);
      }
    }
    for (let i = -4.5; i <= 4.5; i++) {
      const x = i * PITCH;
      // Relative to the west side, local +X points towards the south.
      if (Math.abs(i) === 3.5 && !(side === 3 && i < 0)) {
        bridge(x, (i > 0) === (side % 2 === 0));
        continue;
      }
      box(steel, x, 0.12, QUAY - 0.6, 18, 0.24, 1.2);
      box(gold, x, 0.25, QUAY - 0.6, 17.8, 0.09, 0.42, true);
    }
  }

  // The opposite bank is radial. A continuous land mass keeps distant
  // buildings rooted even when the camera zooms out above the skyline.
  const rim = new THREE.RingGeometry(SHORE, 5100, 192).rotateX(-Math.PI / 2);
  const { position, uv } = rim.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 87, position.getZ(i) / 87);
  const shore = new THREE.Mesh(rim, new THREE.MeshBasicMaterial({ map: docks() }));
  shore.position.y = -0.15;
  scene.add(shore);
  const sector = 2 * Math.PI * SHORE / BAYS;
  for (let i = 0; i < BAYS; i++) {
    const angle = i * Math.PI * 2 / BAYS;
    rotation.makeRotationAxis(up, angle);
    box(concrete, 0, -3.8, SHORE + 1.4, sector + 0.14, 7.5, 4);
    box(i % 4 ? gold : aqua, 0, -1.8, SHORE - 0.65, sector - 2, 0.43, 0.5, true);
    const h = 4 + rng() * 22;
    const along = Math.min(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) * SHORE;
    if (Math.abs(along - 3.5 * PITCH) < 28) continue;
    const width = sector - 1.5, depth = 16 + 8 * rng(), z = SHORE + 19;
    box(steel, 0, h * 0.5, z, width, h, depth);
    box(concrete, 0, h, z, width + 0.7, 0.57, depth + 0.7);
    box(i % 5 ? gold : aqua, 0, h * 0.68, z - depth / 2, width - 2, 0.7, 0.4, true);
    for (const offset of [-6, 0, 6]) {
      box(asphalt, offset, h + 0.61, z, 4, 1.14, depth * .73);
      box(i % 3 ? 0x497a8d : 0xc69968, offset, h + 1.21, z, 2.85, .22, depth * .6, true);
      box(steel, offset, h * .5, z - depth / 2, 1, h, 1.2);
    }
  }

  const unit = new THREE.BoxGeometry();
  for (const pieces of [structure, lamps]) {
    const material = pieces === lamps
      ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) })
      : new THREE.MeshLambertMaterial();
    const mesh = new THREE.InstancedMesh(unit, material, pieces.length);
    pieces.forEach(({ matrix, tint }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint);
    });
    scene.add(mesh);
  }
}

export function createHarbor(scene: THREE.Scene, grain: THREE.Texture, reduced: boolean) {
  civilWorks(scene);
  const clock = { value: 0 };
  const water = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), grain: { value: grain }, clock },
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec2 surface;
      void main() {
        surface = position.xz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec2 surface;
      uniform sampler2D grain;
      uniform float clock;
      void main() {
        vec3 eye = normalize(cameraPosition - vec3(surface.x, -6., surface.y));
        float t = clock * 0.004;
        vec2 low = texture2D(grain, surface / vec2(1750., 530.) + vec2(t, t)).rg - 0.5;
        vec2 high = texture2D(grain, surface / vec2(410., 127.) + vec2(-t, t)).rg - 0.5;
        float wave = low.x * 0.54 + high.y * 0.46;
        float grazing = pow(1.0 - clamp(eye.y + wave * 0.25, 0.0, 1.0), 3.0);
        vec2 look = eye.xz / max(length(eye.xz), 0.01);
        float west = pow(max(0., dot(look, vec2(0.751, 0.66)) + 0.21 * wave), 8.0);
        vec3 color = mix(vec3(0.006, 0.033, 0.052), vec3(0.17, 0.3, 0.46), grazing);
        color += vec3(0.82, 0.25, 0.08) * west * (0.052 + grazing);
        color *= 1.0 + wave * 0.69;

        // Broken vertical reflections of the quays and waterfront windows.
        float across = length(surface);
        float outer = ${SHORE}.0 - across;
        float inner = max(abs(surface.x), abs(surface.y)) - ${QUAY}.0;
        // Intersect the reflected eye ray with the circular sea wall.
        // Perturb both its root and slope for rough, wind-driven streaks.
        vec2 displaced = surface + (low + high) * 3.5;
        float projection = dot(surface, look);
        float run = projection + sqrt(max(0., projection*projection + (${SHORE}.0 + across) * outer));
        vec2 hit = displaced - run * (look + (low + high) * .12);
        float angle = atan(hit.x, hit.y);
        float bay = angle * (${BAYS}.0 / 6.2831853);
        float offset = fract(bay + 0.5);
        float rise = run * (eye.y + .21 * wave) / max(0.05, length(eye.xz));
        vec3 lights = mix(vec3(1., 0.36, 0.063), vec3(0.16, 0.7, 1.), 1. - step(.5, mod(floor(bay + .5), 4.)));
        float window = smoothstep(.34, .5, abs(fract(offset * 4.) - .5));
        float skyline = texture2D(grain, vec2((floor(bay*2.)+.5) / 256., .25)).b;
        float height = 21. + 90. * skyline;
        float bank = 1. - smoothstep(height - 8., height + 8., rise);
        color *= 1. - bank * .61;
        color += lights * exp(-max(0., rise) * 0.057) * (.49 + wave) * (.14 + window);
        color += lights * .066 * bank * smoothstep(.86, 1., fract(rise * .18 + skyline));
        // Near-side lamp reflections follow the eye ray to the quay on
        // each axis, so they stay below their lights when the view rotates.
        vec2 direction = (step(vec2(0.), look) * 2. - 1.) * max(abs(look), vec2(.001));
        vec2 dist = (surface - sign(direction) * ${QUAY}.0) / direction;
        float toQuay = max(dist.x, dist.y);
        vec2 wall = displaced - toQuay * (look + (low + high) * .13);
        float along = dist.x > dist.y ? wall.y : wall.x;
        float bulb = mod(along + 41., ${PITCH}.0);
        float band = abs(mod(bulb - 1., 20.) - 10.);
        float lit = (1. - smoothstep(${QUAY - 10}.0, ${QUAY}.0, abs(along))) * step(0., toQuay);
        color += vec3(1., 0.39, 0.08) * exp(-.12 * abs(toQuay) - band * .5) * (.54 + wave) * lit;
        color += vec3(.05, .32, .41) * exp(-.17 * inner) * (.55 + wave);
        color *= mix(0.36, 1.0, smoothstep(0., 4., min(inner, outer)));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  // Avoid drawing water beneath the island.
  const width = SHORE - QUAY;
  const panels: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const center = side * (QUAY + width / 2);
    panels.push(new THREE.PlaneGeometry(width, SHORE * 2).rotateX(-Math.PI / 2).translate(center, -6, 0));
    panels.push(new THREE.PlaneGeometry(QUAY * 2, width).rotateX(-Math.PI / 2).translate(0, -6, center));
  }
  scene.add(new THREE.Mesh(mergeGeometries(panels), water));
  return { frame(t: number) { clock.value = reduced ? 0 : t; } };
}
