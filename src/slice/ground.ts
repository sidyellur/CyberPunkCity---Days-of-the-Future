import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Block, Shared, BLOCK, BLOCKS, MID, PITCH, blockCenter, lampSpots, mulberry } from './city';
import { createHarbor, QUAY } from './harbor';
import { createStreets } from './streets';

function surface(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { g, texture };
}

// One 82 m block. The road occupies the outside seven metres on each side.
// Draw in metres so that islands, traffic, lights and paint agree at street level.
function paving(small: boolean) {
  const { g, texture } = surface(small ? 1024 : 2048);
  const rng = mulberry(965);
  const rect = (color: string, x: number, z: number, w: number, d: number) => {
    g.fillStyle = color;
    g.fillRect(x, z, w, d);
  };
  const center = PITCH / 2;
  const scale = g.canvas.width / PITCH;
  g.setTransform(scale, 0, 0, scale, center * scale, center * scale);
  rect('#30333c', -center, -center, PITCH, PITCH);
  rect('#222834', -34, -34, 68, 68);

  // Precast slab modules with expansion seams and recessed tie-down points.
  for (let z = -32; z < 32; z += 4) {
    for (let x = -32; x < 32; x += 4) {
      const edge = Math.max(Math.abs(x + 2), Math.abs(z + 2)) === 30;
      const shade = Math.floor(39 + (edge ? 24 : 0) + rng() * 12);
      rect('rgb(' + shade + ' ' + (shade + 8) + ' ' + (shade + 16) + ')', x, z, 3.92, 3.92);
      rect('#96a6af55', x, z, 3.92, 0.055);
      rect('#161921a0', x + 0.26, z + 0.26, 0.14, 0.14);
    }
  }
  // Poured inserts, polished edges and patches over buried services.
  for (let i = 0; i < 160; i++) {
    const x = Math.floor(rng() * 24) * 2 - 24, z = Math.floor(rng() * 24) * 2 - 24;
    rect(i % 3 ? '#8996a008' : '#111b2220', x + .05, z + .05, 1.8, 1.9);
    rect('#1b212990', x + .16, z + .16, .25, .09);
  }
  // Expansion joints between the four foundation rafts. Cable trunks and
  // recessed connection bays align with the planned tower footprints.
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    rect('#161d29', -0.58, 0, 1.16, 27.5);
    rect('#454c5b', -0.32, 0, 0.64, 27.5);
    for (let j = 1; j < 28; j += 4) rect('#1b2129', -0.42, j, 0.84, 0.29);
    rect('#242b36', 15.9, 1, 0.32, 26);
    rect('#20252f', 19.6, 19.6, 4.8, 4.8);
    rect('#44505c', 20.1, 20.1, 3.8, 3.8);
    for (let j = 0; j < 8; j++) rect('#232835', 20.45, 20.5 + 0.4 * j, 3.1, 0.22);
    rect('#171e2b', 1.3, 23.8, 9, 0.32);
    rect('#454f60', 1.3, 24.2, 9, 0.1);
  }
  for (let side = 0; side < 4; side++) {
    g.rotate(Math.PI / 2);
    // Tactile pedestrian route and the lamp column footings.
    rect('#a6874f', -31, 31, 62, .31);
    rect('#423b2a', -31, 31.1, 62, .045);
    rect('#423b2a', -31, 31.21, 62, .045);
    for (const x of [-20, 0, 20]) {
      const contact = g.createRadialGradient(x, 30.8, .15, x, 30.8, 1.45);
      contact.addColorStop(0, '#080a10ef');
      contact.addColorStop(1, '#04070b00');
      g.fillStyle = contact;
      g.fillRect(x - 1.45, 29.35, 2.9, 2.9);
    }
    // Raised curb, linear drainage and maintenance hatches.
    for (let i = -34; i < 34; i += 2) {
      rect('#535967', i, 32, 1.92, 1.86);
      rect('#899198', i, 33.62, 1.92, 0.34);
    }
    rect('#131f27', -32, 31.42, 64, 0.42);
    for (let i = -32; i < 32; i += 0.25) rect('#48565c', i, 31.42, 0.12, 0.42);
    for (const x of [-20, 0, 20]) {
      rect('#24333d', x - 0.9, 28.3, 1.8, 2.2);
      rect('#4b5661', x - 0.8, 28.4, 1.6, 2);
      for (let i = -5; i <= 5; i++) rect('#25343e', x - 0.6, 29.4 + i * 0.14, 1.2, 0.07);
    }
    // Locator chevrons and an inset conduit outlining the district foundation.
    rect('#19272d', -28, 27.45, 56, 0.62);
    rect('#788797', -28, 27.5, 56, 0.09);
    for (const x of [-25.5, 18.6]) {
      for (let i = 0; i < 7; i++) {
        g.save();
        g.translate(x + i, 26.5);
        g.rotate(-0.58);
        rect('#81919e', 0, -0.45, 0.34, 0.94);
        g.restore();
      }
    }
    for (const x of [-31.8, 29.2]) {
      rect('#c79347', x, 32.4, 2.6, 1.22);
      for (let i = 0; i < 16; i++) for (let j = 0; j < 7; j++) {
        rect('#64462e', x + .12 + i * .15, 32.5 + j * .16, .076, .089);
      }
    }
    // Aggregate, lane wear, fresh tar repairs.
    rect('#151a23', -32, 34, 64, 0.38);
    for (const z of [34.9, 36.5, 38.4, 40]) {
      const wear = g.createLinearGradient(0, z - 0.72, 0, z + 0.72);
      wear.addColorStop(0, '#0c142000');
      wear.addColorStop(0.5, '#0c1420aa');
      wear.addColorStop(1, '#0c142000');
      g.fillStyle = wear;
      g.fillRect(-41, z - 0.72, 82, 1.44);
    }
    for (let i = 0; i < 25; i++) rect('#181d273e', rng() * 52 - 26, 34.5 + rng() * 5, 0.25 + rng() * 3, 0.15 + rng() * 1.3);
    // Worn asphalt and irregular tar snakes along previous repair cuts.
    for (let i = 0; i < 19; i++) {
      g.beginPath();
      let x = rng() * 52 - 26, z = 35.35 + rng() * 5;
      g.moveTo(x, z);
      const length = 5 + rng() * 18;
      for (let j = 0; j < length; j++) {
        x += .08 + rng() * .24;
        z += rng() * .36 - .18;
        g.lineTo(x, z);
      }
      g.lineWidth = .04 + rng() * .08;
      g.strokeStyle = i % 2 ? '#101821ad' : '#6f768044';
      g.stroke();
    }
    // Cast iron covers, treads and recessed storm drains.
    for (const x of [-12, 14]) {
      const z = x < 0 ? 36.27 : 39.14;
      for (const [radius, color] of [[.58, '#181d22'], [.5, '#5a6069'], [.44, '#242b30']] as const) {
        g.beginPath(); g.arc(x, z, radius, 0, 2 * Math.PI);
        g.fillStyle = color; g.fill();
      }
      for (let j = -2; j <= 2; j++) rect('#515c62', x - .3, z + j * .12, .6, .055);
      rect('#0e171d', x - .8, 34, 1.6, .48);
      for (let j = -6; j <= 6; j++) rect('#464e53', x + j * .12, 34, .055, .49);
    }
    // Zebra crossings wrap into the neighboring tile.
    for (const x of [-31.8, 29.2]) {
      for (let i = 0; i < 7; i++) rect('#abb1b4', x, 34.55 + i * 0.95, 2.6, 0.48);
      rect('#bccbd0', x + (x < 0 ? 3.8 : -1.3), 34.4, 0.27, 6.35);
    }
    rect('#c18950', -28, 40.72, 56, 0.15);
    rect('#b6bbb9', -28, 34.5, 56, 0.12);
    for (let i = -26; i < 27; i += 6.25) rect('#b2bdc6', i, 37.32, 2.35, 0.16);
    for (const z of [36, 39.2]) {
      g.beginPath();
      g.moveTo(-22, z); g.lineTo(-19, z);
      g.moveTo(-21, z - 0.45); g.lineTo(-22.35, z); g.lineTo(-21, z + 0.45);
      g.lineWidth = 0.21;
      g.strokeStyle = '#bdc3c6';
      g.stroke();
    }
    // Scuffs and water streaks break up the paint and road aggregate.
    for (let i = 0; i < 1800; i++) {
      rect(i % 3 ? '#11151e7d' : '#565c6449', rng() * 68 - 34, 32 + rng() * 9, rng() * .24, rng() * .094);
    }
  }
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = small ? 4 : 8;
  return texture;
}

// Streetlights live on a common plane, so one small repeating map can light
// every block and also serve as a reflection source. No extra scene pass.
function lamps() {
  const { g, texture } = surface(512);
  const k = g.canvas.width / PITCH;
  g.setTransform(k, 0, 0, k, g.canvas.width / 2, g.canvas.height / 2);
  g.fillStyle = '#000';
  g.fillRect(-41, -41, 82, 82);
  for (const [lx, lz] of lampSpots()) {
    // The bracket in stage.ts projects the lamp 86 cm toward the road.
    const x = lx + (Math.abs(lx) > Math.abs(lz) ? Math.sign(lx) * .86 : 0);
    const z = lz + (Math.abs(lz) > Math.abs(lx) ? Math.sign(lz) * .86 : 0);
    const glow = g.createRadialGradient(x, z, 0, x, z, 10);
    glow.addColorStop(0, '#fff0cc');
    glow.addColorStop(0.09, '#ffd5a5');
    glow.addColorStop(0.23, '#bf8051');
    glow.addColorStop(0.6, '#67321a');
    glow.addColorStop(1, '#000000');
    g.fillStyle = glow;
    g.fillRect(x - 10, z - 10, 20, 20);
  }
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    g.fillStyle = '#79dfee';
    for (const x of [-29, 25]) g.fillRect(x, 33.6, 4, 0.28);
    g.fillStyle = '#ffaf69';
    for (const x of [-22.5, -2.5, 17.5]) g.fillRect(x, 33.6, 5, 0.22);
  }
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// A low-resolution environmental occlusion field replaces an additional
// shadow render on mobile. Red is direct sun occlusion and green is the
// loss of skylight near street walls. Blue marks occupied ground.
function streetShade() {
  const { g, texture } = surface(384);
  texture.colorSpace = THREE.NoColorSpace;
  const scale = g.canvas.width / (2 * QUAY);
  g.setTransform(scale, 0, 0, scale, g.canvas.width / 2, g.canvas.height / 2);
  let sites: Block[] = [];
  let revisions: number[] = [];
  function shade(x: number, z: number, w: number, d: number, h: number) {
    if (h < 2) return;
    // Project the silhouette along the late sun's azimuth. Taper towards
    // the roof so the spire and stepped towers cast thinner shadows.
    const u = x + h * 3.12, v = z + h * 2.74;
    g.fillStyle = '#d80000';
    g.beginPath();
    g.moveTo(x-w, z-d); g.lineTo(x+w, z-d);
    g.lineTo(u+w*.54, v-d*.54); g.lineTo(u+w*.54, v+d*.54);
    g.lineTo(u-w*.54, v+d*.54); g.lineTo(x-w, z+d);
    g.fill();
    g.fillStyle = '#003000';
    for (const margin of [4, 10, 16]) {
      g.fillRect(x - w - margin, z - d - margin, 2 * (w + margin), 2 * (d + margin));
    }
    g.fillStyle = '#0000ff';
    g.fillRect(x - w, z - d, 2*w, 2*d);
  }
  function quantized(i: number) {
    let sum = 0;
    for (const s of sites[i].structures) sum += Math.floor(s.p * 4);
    return sum;
  }
  function repaint() {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(-QUAY, -QUAY, QUAY * 2, QUAY * 2);
    g.globalCompositeOperation = 'lighter';
    shade(0, 0, 24, 24, 270);
    sites.forEach((block, index) => {
      revisions[index] = quantized(index);
      const c = blockCenter(block.bx, block.bz);
      for (const s of block.structures) {
        if (!s.group) continue;
        shade(s.x, s.z, Math.min(s.radius, 28 - Math.abs(c.x - s.x)),
          Math.min(s.radius, 28 - Math.abs(c.z - s.z)), s.height * s.p);
      }
    });
    texture.needsUpdate = true;
  }
  return {
    texture,
    update(blocks: Block[]) {
      sites = blocks;
      revisions = [];
      repaint();
    },
    frame() {
      for (let i = 0; i < sites.length; i++) {
        if (revisions[i] !== quantized(i)) { repaint(); break; }
      }
    },
  };
}

const lightMaps = new WeakMap<Shared, ReturnType<typeof surface> & {
  streets: ReturnType<typeof createStreets>;
  shade: ReturnType<typeof streetShade>;
}>();

/** Repaint the overhead lighting atlas only when a district changes. */
export function districtLights(shared: Shared, blocks: Block[], showPads = true) {
  const map = lightMaps.get(shared);
  if (!map) return;
  const { g, texture } = map;
  const width = g.canvas.width, k = width / (2 * QUAY);
  g.setTransform(k, 0, 0, k, width / 2, width / 2);
  g.clearRect(-QUAY, -QUAY, QUAY * 2, QUAY * 2);
  function facade(x: number, z: number, w: number, d: number, color: string) {
    // Alpha holds a contact shadow around the foundation. The illuminated
    // frontage is reflected from an assumed first-storey height of 5 m.
    // Nested low-opacity footprints approximate penumbra without a
    // separate full-canvas blur for each structure.
    g.fillStyle = '#0003';
    for (const pad of [6, 4, 2, 1]) {
      g.fillRect(x - w - pad, z - d - pad, 2 * (w + pad), 2 * (d + pad));
    }
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.setLineDash([Math.min(w, d) * 0.68, 1.2]);
    g.strokeRect(x - w, z - d, 2 * w, 2 * d);
  }
  // A painted locator at each available building pad. Populate these on
  // the same atlas as the foundations so clearing a district restores it.
  const occupied = new Set(blocks.map(b => b.bz * BLOCKS + b.bx));
  occupied.add(MID * BLOCKS + MID);
  map.streets.paint(occupied, g);
  map.shade.update(blocks);
  if (showPads) {
    g.fillStyle = '#83bcd3';
    for (let z = 0; z < BLOCKS; z++) for (let x = 0; x < BLOCKS; x++) {
      if (occupied.has(z * BLOCKS + x)) continue;
      const c = blockCenter(x, z);
      g.fillRect(c.x - 4, c.z - 0.85, 8, 1.7);
      g.fillRect(c.x - 0.85, c.z - 4, 1.7, 8);
    }
  }
  facade(0, 0, 23, 23, '#60e8ff');
  for (const block of blocks) {
    const c = blockCenter(block.bx, block.bz);
    const extent = (BLOCK - 8) / 2;
    for (const s of block.structures) {
      if (!s.group) continue;
      const w = Math.min(s.radius, extent - Math.abs(c.x - s.x));
      const d = Math.min(s.radius, extent - Math.abs(c.z - s.z));
      facade(s.x, s.z, w, d, '#' + s.color.getHexString());
    }
  }
  texture.needsUpdate = true;
}

function grainTexture() {
  const rng = mulberry(27);
  const grain = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < grain.length; i++) grain[i] = rng() * 256;
  const texture = new THREE.DataTexture(grain, 256, 256);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createGround(scene: THREE.Scene, shared: Shared, small: boolean, reducedMotion: boolean) {
  const span = 2 * QUAY;
  const roads: THREE.BufferGeometry[] = [new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2)];
  for (let x = 0; x < BLOCKS; x++) for (let z = 0; z < BLOCKS; z++) {
    const c = blockCenter(x, z);
    roads.push(new THREE.BoxGeometry(68, 0.1, 68).translate(c.x, 0.03, c.z));
  }
  const geometry = mergeGeometries(roads);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / PITCH + 0.5, -position.getZ(i) / PITCH + 0.5);

  const atlas = surface(small ? 512 : 1024);
  const streets = createStreets(scene, shared);
  const shade = streetShade();
  lightMaps.set(shared, { ...atlas, streets, shade });
  districtLights(shared, []);
  const grain = grainTexture();
  const light = lamps();
  const mat = shared.ground;
  mat.map = paving(small);
  mat.metalness = 0.07;
  mat.roughness = 0.47;
  mat.emissiveMap = null;
  mat.emissive.set(0);
  const time = { value: 0 };
  const rain = { value: 0 };
  mat.onBeforeCompile = shader => {
    shader.uniforms.shadowField = { value: shade.texture };
    shader.uniforms.wetTime = time;
    shader.uniforms.raining = rain;
    shader.uniforms.lampAtlas = { value: light };
    shader.uniforms.blockAtlas = { value: atlas.texture };
    shader.uniforms.grain = { value: grain };
    shader.fragmentShader = `
      uniform sampler2D shadowField;
      uniform float wetTime;
      uniform float raining;
      uniform sampler2D lampAtlas;
      uniform sampler2D blockAtlas;
      uniform sampler2D grain;
    ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      vec2 groundPos = (vMapUv - 0.5) * ${PITCH}.0;
      vec3 noise = texture2D(grain, groundPos / 10.2).rgb - 0.5;
      vec3 wear = texture2D(grain, groundPos / 61.4).rgb - 0.5;
      vec2 film = texture2D(grain, groundPos / 302. + wear.xy * .00088).rg - 0.5;
      float pool = texture2D(grain, groundPos / 1031. + film * .002).r;
      vec2 pavingUV = abs(fract(vMapUv) - 0.5);
      float edge = max(pavingUV.x, pavingUV.y) * ${PITCH}.0;
      float paving = smoothstep(27., 28.5, edge);
      float road = smoothstep(33.89, 34.1, edge);
      float overview = smoothstep(14.0, 133.0, cameraPosition.y);
      float range = length(vViewPosition);
      float closeUp = 1. - smoothstep(10., 65., range);
      float gutter = smoothstep(33.5, 34., edge) * (1. - smoothstep(34.25, 35., edge));
      float water = pool + film.r * .4 + wear.g * .16 + noise.y * .074 + gutter * .28;
      float wet = smoothstep(.28, .85, water) * (.85 + raining * .15);
      float puddle = smoothstep(.61, .695, water) * (.48 + .52 * raining) * closeUp;
      wet = mix(wet, 0.47, overview * 0.81) * (.29 + .35 * paving + .36 * road);
      // The raised curb traps a very thin sheet of rainwater. A shallow
      // Fresnel reflection reveals the grey-blue sky between passing lights.
      vec2 variation = (noise.xy * .54 + wear.yz * .32 + film * .19) * (1. - .88 * puddle);
      if (raining > .5 && range < 28.) {
        vec2 cell = groundPos * 1.4;
        vec4 drip = texture2D(grain, (floor(cell) + .5) / 256.);
        float age = fract(wetTime * 1.31 + drip.z);
        vec2 radial = fract(cell) - .5 + (drip.xy - .5) * .34;
        float ring = length(radial) - age * .31;
        float crest = sin(ring * 135.) * exp(-abs(ring) * 24.) * (1. - age);
        variation += radial * crest * (1. - smoothstep(8., 28., range)) * puddle;
      }
      roughnessFactor = mix(.79, .35, wet) + variation.x * .23 - puddle * .16;
      diffuseColor.rgb *= 1. + noise.y * .77 + wear.x * .35 + film.g * .14 - wet * .33;
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      normal = normalize(normal + mat3(viewMatrix) * vec3(variation.x, 0., -variation.y) * closeUp * .17);
    `).replace('#include <opaque_fragment>', `
      vec3 groundView = normalize(vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y) - vec3(groundPos, 0.0));
      float grazing = 1.0 - clamp(groundView.z, 0., 1.);
      vec2 slope = groundView.xy / max(0.12, groundView.z + variation.y * .094);
      vec2 reflected = groundPos - 6.91 * slope + variation * 2.5;
      vec3 glint = texture2D(lampAtlas, reflected / ${PITCH}.0 + 0.5).rgb;
      vec3 spill = texture2D(lampAtlas, vMapUv).rgb;
      vec4 contact = texture2D(blockAtlas, groundPos / ${span}.0 + 0.5);
      vec2 signPos = reflected + 1.91 * slope;
      vec3 signs = texture2D(blockAtlas, signPos / ${span}.0 + 0.5).rgb;
      // Survey paint remains diffuse. Higher illuminated floors reflect
      // beneath the lobby lights where the asphalt has pooled.
      signs *= smoothstep(.06, .09, length(fract(signPos / ${PITCH}.0 + .5) - .5));
      vec2 upper = groundPos - 10.4 * slope + variation * 4.2;
      signs += texture2D(blockAtlas, upper / ${span}.0 + .5).rgb * (.17 + puddle * .33) * closeUp;
      float fresnel = grazing * grazing;
      vec3 cover = texture2D(shadowField, groundPos / ${span}.0 + .5, 1.).rgb;
      vec3 sunScale = vec3(1.) - cover.r * vec3(.36, .26, .18);
      #ifdef USE_SHADOWMAP
        sunScale = mix(vec3(1.), sunScale, .35);
      #endif
      outgoingLight = totalDiffuse * sunScale * (1. - cover.g * .21);
      outgoingLight += totalSpecular * (.16 + road * (.56 - .43 * overview)) * (1. - cover.r * .80);
      float openSky = 1. - texture2D(shadowField, upper / ${span}.0 + .5).b;
      outgoingLight += vec3(.049, .078, .12) * (.16 + puddle * .91 + wet * .34) * fresnel * (.3 + .7 * openSky);
      outgoingLight += spill * (.07 + .11 * diffuseColor.r) + contact.rgb * .145;
      outgoingLight += (glint * .56 + signs * .48) * (.16 + wet + puddle * .57) * (.13 + fresnel);
      outgoingLight *= 1. - .79 * contact.a;
      // The survey marks double as visible beacons at high altitude.
      outgoingLight += contact.rgb * (1. - smoothstep(.05, .12, max(pavingUV.x, pavingUV.y))) * .31 * overview;
      // Give the traffic pole, bench and service cabinet contact where
      // the small fixtures sit across the reflective sidewalk.
      vec2 tile = (fract(vMapUv) - .5) * ${PITCH}.0;
      vec2 local = abs(tile.x) > abs(tile.y) ? vec2(tile.y, tile.x) * sign(tile.x) : vec2(-tile.x, tile.y) * sign(tile.y);
      vec2 nearSteel = vec2(min(abs(abs(local.x)-33.46), abs(abs(local.x)-28.)), local.y-33.46);
      vec2 nearBox = vec2(min(max(0., abs(local.x+8.4)-1.1), max(0., abs(local.x-5.)-.53)), local.y-33.46);
      outgoingLight *= 1. - .69 * closeUp * (1. - smoothstep(.07, .93, min(length(nearSteel), length(nearBox))));
      #include <opaque_fragment>
    `);
  };
  const ground = new THREE.Mesh(geometry, mat);
  ground.receiveShadow = true;
  scene.add(ground);
  const harbor = createHarbor(scene, grain, reducedMotion);
  return {
    frame(t: number, camera: THREE.Camera, raining: boolean) {
      harbor.frame(t);
      shade.frame();
      time.value = reducedMotion ? 0 : t;
      rain.value = raining ? 1 : 0;
      streets.frame(camera);
    },
  };
}
