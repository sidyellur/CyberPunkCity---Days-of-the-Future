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
  // A working freight terminal. Each rail-mounted crane services a
  // moored barge. The outer basin leaves the landmark approaches clear.
  function terminal(index: number) {
    const y = SHORE - 31;
    const rust = 0x823f2e, yellow = 0xd77a2b, grey = 0x82919f;
    const height = 27 + (index % 3) * 5;
    box(concrete, 0, -3, SHORE - 6, 68, 5.6, 16);
    box(steel, 0, -1.9, SHORE - 14, 69, 1.8, 1.6);
    for (const side of [-1, 1]) {
      const x = 7.1 * side;
      for (const c of [-11, -1]) {
        box(steel, x, .81, SHORE + c, 5, 1.75, 3.2);
        beam(yellow, [x, 1.6, SHORE + c], [x*.61, height, SHORE - 8], 1.43, 1.45);
      }
      box(yellow, x*.61, height, SHORE - 19, 1.5, 2.1, 57);
      box(gold, x*.61, height - .95, SHORE - 20, .42, .18, 54, true);
      beam(yellow, [x*.61, height, SHORE - 8], [x*.47, height+13, SHORE - 10], .93, .89);
      for (const e of [-47, 9]) {
        beam(grey, [x*.47, height+13, SHORE - 10], [x*.61, height, SHORE + e], .19, .19);
        box(0xff432a, x*.61, height+1.3, SHORE + e, .78, .55, .78, true);
      }
      box(asphalt, 30*side, -2.4, SHORE-15, 2.3, 8, 2.3);
      box(gold, 30*side, 1.68, SHORE-15, 2.4, .3, 2.4, true);
      beam(steel,[27*side,-2,SHORE-15],[31*side,-2,y],.28,.28);
      box(steel, x*.52, height*.55+3, y, .22, height-6, .22);
    }
    box(steel, 0, height+2, SHORE+4, 10, 4, 8);
    box(yellow, 0, height-2, y, 11, 2.8, 3);
    box(0xc4edff, 0, height - 3.4, y, 9, .3, 1.5, true);
    box(yellow, 0, 8, y, 10, 1.1, 2.1);
    box(yellow, 0, height+13, SHORE-10, 8.4, .82, .82);
    box(0xff2712, 0, height+13.9, SHORE-10, 1.1, .91, 1.1, true);

    // Connected deck, waterline and rubbing strakes.
    box(asphalt, 0, -5, y, 72, 4, 14);
    box(rust, 0, -5.64, y, 72.3, 1.04, 14.3);
    box(grey, 0, -3, y, 73, .56, 14.6);
    box(asphalt, 37, -4.41, y, 4, 3.7, 10.6);
    box(0xf3dfc0, -28, -.61, y, 9, 4.4, 11);
    box(steel, -28, 1.77, y, 9.5, 1.45, 12);
    box(gold, -28, 1.86, y, 9.6, .6, 12.1, true);
    box(grey, -28, 2.86, y, 10.3, .91, 12.8);
    box(steel, -30, 6.3, y, .38, 7.31, .38);
    box(aqua, -30, 9.85, y, .73, .5, .73, true);
    for (let i = 0; i < 4; i++) {
      const length = 12;
      for (const row of [-1, 0, 1]) {
        const h = 1 + ((i+index+row) % 2);
        for (let layer = 0; layer < h; layer++) {
          box([rust, 0x485468, steel, 0x777154][(i+index+row+layer)%4],
            i*13-15, -1.4+layer*2.7, y+row*3.3, length, 2.56, 3.1);
        }
      }
    }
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
    if (i % 16 === 2 && Math.abs(along - 3.5 * PITCH) > 75) terminal(i);
    const width = sector - 1.5, depth = 16 + 8 * rng(), z = SHORE + 19;
    box(steel, 0, h * 0.5, z, width, h, depth);
    box(concrete, 0, h, z, width + 0.7, 0.57, depth + 0.7);
    box(i % 5 ? gold : aqua, 0, h * 0.68, z - depth / 2, width - 2, 0.7, 0.4, true);
    for (let j = 0; j < 3; j++) {
      const x = -8 + j * 8;
      box(asphalt, x, .24 * h, z - depth / 2, 6.7, .45 * h, .41);
      box((i+j)%3 === 0 ? aqua : gold, x, .49 * h, z - depth/2 - .12, 5.1, .33, .36, true);
    }
    for (const offset of [-6, 0, 6]) {
      box(asphalt, offset, h + 0.61, z, 4, 1.14, depth * .73);
      box(i % 3 ? 0x315764 : 0x926f46, offset, h + 1.21, z, 2.85, .22, depth * .6, true);
      if (i%2) for (const rib of [-.17,0,.17]) box(steel, offset, h+1.36, z+depth*rib, 3,.21,.6);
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
        vec2 local = texture2D(grain, surface / vec2(105., 61.) + vec2(t*1.2, -t*2.3)).rg - .5;
        float capillary = local.r * .23 + local.g * .11;
        float wave = low.x * .47 + high.y * .4 + capillary;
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
        vec2 displaced = surface + (low + high) * 3.2 + local * 1.7;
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
        // A little capillary breakup takes the regularity out of the
        // reflected skyline and gives the sun a long shimmering path.
        float height = 20. + 105. * skyline + 22. * capillary;
        float sheen = pow(max(0., dot(look, vec2(.751,.66))), 60.);
        float angleSun = (eye.y - .232 + wave * .46) * 9.;
        float reflection = exp(-angleSun * angleSun);
        float bank = 1. - smoothstep(height - 8., height + 8., rise);
        color *= 1. - bank * .61;
        color += vec3(1.0,.55,.22) * sheen * reflection * (1. - bank*.91) * 1.15;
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
        // Gantry berths and bridges cast a deep, wind-broken contact
        // shadow. Reflections of the rail and pilings break at the edges.
        float berth = abs(mod(atan(surface.x,surface.y) * (${BAYS}.0 / 6.2831853) + 6., 16.) - 8.) * 26.;
        float offAxis = min(abs(surface.x), abs(surface.y));
        float quayLine = abs(offAxis - 3.5 * ${PITCH}.0);
        float bridge = step(0., max(surface.x+384., surface.y));
        float shadow = 1. - smoothstep(6., 15., quayLine + wave*3.);
        color *= 1. - .52 * bridge * shadow;
        color += vec3(.15,.45,.7) * bridge * exp(-abs(quayLine-10.)*.48) * (.21+.37*wave);
        if (abs(offAxis-3.5*${PITCH}.0) > 75.) {
          color *= 1. - .58*(1.-smoothstep(30.,46.,berth))*(1.-smoothstep(34.,44.,outer+wave*3.));
        }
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
