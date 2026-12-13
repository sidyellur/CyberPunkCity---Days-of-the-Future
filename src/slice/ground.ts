import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Block, Shared, BLOCK, BLOCKS, MID, PITCH, blockCenter, lampSpots, mulberry } from './city';
import { createHarbor, QUAY } from './harbor';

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
  const { g, texture } = surface(small ? 768 : 1536);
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
      g.strokeStyle = '#a2a6ad';
      g.stroke();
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

const lightMaps = new WeakMap<Shared, ReturnType<typeof surface>>();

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
  if (showPads) {
    const occupied = new Set(blocks.map(b => b.bz * BLOCKS + b.bx));
    occupied.add(MID * BLOCKS + MID);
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
  lightMaps.set(shared, atlas);
  districtLights(shared, []);
  const grain = grainTexture();
  const light = lamps();
  const mat = shared.ground;
  mat.map = paving(small);
  mat.metalness = 0.07;
  mat.roughness = 0.47;
  mat.emissiveMap = null;
  mat.emissive.set(0);
  mat.onBeforeCompile = shader => {
    shader.uniforms.lampAtlas = { value: light };
    shader.uniforms.blockAtlas = { value: atlas.texture };
    shader.uniforms.grain = { value: grain };
    shader.fragmentShader = `
      uniform sampler2D lampAtlas;
      uniform sampler2D blockAtlas;
      uniform sampler2D grain;
    ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      vec2 groundPos = (vMapUv - 0.5) * ${PITCH}.0;
      vec3 noise = texture2D(grain, groundPos / 11.0).rgb - 0.5;
      float pool = texture2D(grain, groundPos / 517.0).r;
      float grit = texture2D(grain, groundPos / 71.0).g;
      vec2 pavingUV = abs(fract(vMapUv) - 0.5);
      float road = smoothstep(0.35, 0.42, max(pavingUV.x, pavingUV.y));
      // The view from above integrates reflections over a broad area.
      // Filter small puddles as the user pulls away from the pavement.
      float overview = smoothstep(14.0, 133.0, cameraPosition.y);
      float wet = smoothstep(0.31, 0.79, pool * 0.72 + grit * 0.28);
      wet = mix(wet, 0.41, overview * 0.76) * (0.25 + 0.75 * road);
      roughnessFactor = mix(0.78, 0.26, wet) + noise.x * 0.13;
      diffuseColor.rgb *= 1.0 + noise.y * 0.47 + (grit - 0.5) * 0.23 - wet * 0.35;
    `).replace('#include <opaque_fragment>', `
      vec3 groundView = normalize(vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y) - vec3(groundPos, 0.0));
      float grazing = 1.0 - groundView.z;
      vec2 slope = groundView.xy / max(0.12, groundView.z + noise.z * 0.075);
      vec2 reflected = groundPos - 6.91 * slope + noise.xy * 1.3;
      vec3 glint = texture2D(lampAtlas, reflected / ${PITCH}.0 + 0.5).rgb;
      vec3 spill = texture2D(lampAtlas, vMapUv).rgb;
      vec4 contact = texture2D(blockAtlas, groundPos / ${span}.0 + 0.5);
      vec2 signPos = reflected + 1.91 * slope;
      vec3 signs = texture2D(blockAtlas, signPos / ${span}.0 + 0.5).rgb;
      // Paint near the lot centre stays matte, without a second glint.
      signs *= smoothstep(.06, .09, length(fract(signPos / ${PITCH}.0 + .5) - .5));
      // Filter the sun disc on the rougher construction pads. Retain
      // enough surface texture to read tiny lots in the strongest glare.
      outgoingLight = totalDiffuse + totalSpecular * (0.21 + road * (0.63 - 0.42 * overview));
      outgoingLight *= 1.0 - 0.83 * contact.a;
      outgoingLight += spill * 0.15 + contact.rgb * 0.13;
      outgoingLight += (glint * 0.48 + signs * 0.35) * (0.23 + wet) * (0.18 + grazing * grazing);
      #include <opaque_fragment>
    `);
  };
  const ground = new THREE.Mesh(geometry, mat);
  ground.receiveShadow = true;
  scene.add(ground);
  return createHarbor(scene, grain, reducedMotion);
}
