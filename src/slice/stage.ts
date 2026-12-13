// The shared 3D stage: sky, haze, streets, traffic, rain, the Architect, cameras and glow.
// The visual slice and the game both put their districts on this.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  BLOCKS, BLOCK, PITCH, ORIGIN, EXTENT, MID, Shared, Structure, createShared, lampSpots, mulberry,
} from './city';

import { HAZE, createSky, createFarBank } from './blueHour';
import { createGround } from './ground';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  shared: Shared;
  canvas: HTMLCanvasElement;
  readonly walking: boolean;
  touch: boolean;
  glow: boolean;
  /** Refresh the static sun map after adding or clearing buildings. */
  invalidateShadows(): void;
  rain: THREE.Object3D;
  /** Held down by an on-screen button to walk forward on touch devices. */
  walkHold: boolean;
  setView(street: boolean, destination?: { x: number; z: number }): void;
  onView: (street: boolean) => void;
  /** Ground point under a screen position, or null when the ray misses the ground. */
  pick(clientX: number, clientY: number): { x: number; z: number } | null;
  /** Draw one frame. `rising` is what the drones should swarm; `busy` keeps the survey pulse going. */
  frame(dt: number, t: number, rising: Structure[], spire: Structure, spireTop: number, busy: boolean): void;
}

export function createStage(canvas: HTMLCanvasElement, reducedMotion: boolean): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    const el = document.createElement('div');
    el.className = 'fallback';
    el.textContent = 'This view needs WebGL, which this browser or device has switched off.';
    document.body.appendChild(el);
    return null;
  }
  const gl = renderer.getContext();
  const gpu = gl.getExtension('WEBGL_debug_renderer_info');
  const software = !!gpu && /swiftshader|llvmpipe|software/i.test(gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL));
  const small = software || Math.min(innerWidth, innerHeight) < 600;
  renderer.setPixelRatio(software ? .72 : Math.min(devicePixelRatio || 1, small ? 1.35 : 1.65));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const haze = new THREE.FogExp2(HAZE, .00072);
  scene.fog = haze;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 9000);
  camera.position.set(560, 250, 640);
  createSky(scene, renderer, software);

  const key = new THREE.DirectionalLight(0xffb182, 2.2);
  key.position.set(-810, 335, -690);
  key.castShadow = !small;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -530, right: 530, top: 610, bottom: -225, near: 100, far: 1800 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00018;
  key.shadow.normalBias = .23;
  key.shadow.autoUpdate = false;
  key.shadow.needsUpdate = true;
  const fill = new THREE.DirectionalLight(0x7bdcff, 1.1);
  fill.position.set(0.8, 0.6, -1);
  scene.add(key, fill, new THREE.HemisphereLight(0x8ecaff, 0x20283d, 1.28), createFarBank(small));

  const shared = createShared();
  if (software) {
    for (const m of [...shared.windows, shared.spire]) {
      m.map!.anisotropy = m.emissiveMap!.anisotropy = 1;
      m.metalness = 0.15;
    }
  }
  const rng = mulberry(4242);
  const ground = createGround(scene, shared, small, reducedMotion);

  // Above the roofs only the lamp halos read. At street level, add the
  // luminaire, steel bracket, reflector stripes and a reinforced foot.
  const lampDetail = streetFixtures();
  const lampLocations: THREE.Matrix4[] = [];
  const lampFocus = new THREE.Vector3(0, -1000, 0);
  scene.add(lampDetail);
  {
    const spots = lampSpots();
    const n = (BLOCKS * BLOCKS - 1) * spots.length;
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 7, 0.18).translate(0, 3.5, 0), new THREE.MeshStandardMaterial({ color: 0x1a1d2a, roughness: 0.6 }), n);
    const heads = new Float32Array(n * 3);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let bz = 0; bz < BLOCKS; bz++) for (let bx = 0; bx < BLOCKS; bx++) {
      if (bx === MID && bz === MID) continue;
      const cx = ORIGIN + (bx + 0.5) * PITCH, cz = ORIGIN + (bz + 0.5) * PITCH;
      for (const [lx, lz] of spots) {
        posts.setMatrixAt(i, m.makeTranslation(cx + lx, 0, cz + lz));
        const yaw = Math.abs(lx) > Math.abs(lz) ? Math.sign(lx) * Math.PI / 2 : lz < 0 ? Math.PI : 0;
        lampLocations.push(new THREE.Matrix4().makeRotationY(yaw).setPosition(cx + lx, 0, cz + lz));
        heads.set([cx + lx + .86 * Math.sin(yaw), 6.91, cz + lz + .86 * Math.cos(yaw)], i * 3);
        i++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(heads, 3));
    scene.add(posts, new THREE.Points(geo, new THREE.PointsMaterial({
      map: shared.sprite, color: new THREE.Color(0xffb070).multiplyScalar(2), size: 2.4, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    })));
  }

  // Rain: streaks in a box that follows the camera.
  const RAIN = small ? 360 : 760, RBOX = new THREE.Vector3(160, 110, 160);
  const rainPos = new Float32Array(RAIN * 6), rainSeed = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN * 3; i++) rainSeed[i] = rng();
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbde8ff, transparent: true, opacity: 0.13, depthWrite: false }));
  rain.frustumCulled = false;
  scene.add(rain);
  rain.visible = !reducedMotion;

  // Construction drones.
  const DRONES = small ? 55 : 120;
  const dronePos = new Float32Array(DRONES * 3);
  const droneGeo = new THREE.BufferGeometry();
  droneGeo.setAttribute('position', new THREE.BufferAttribute(dronePos, 3));
  const drones = new THREE.Points(droneGeo, new THREE.PointsMaterial({
    map: shared.sprite, color: new THREE.Color(0xffd28a).multiplyScalar(2), size: 4.5, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  drones.frustumCulled = false;
  scene.add(drones);

  // The Architect: beam, core and rings on the spire.
  const architect = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(.16, 1.2, 1350, 10, 1, true).translate(0, 675, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7df2ff).multiplyScalar(1.6), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }),
  );
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(3.5, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd8feff).multiplyScalar(2.4), toneMapped: false }));
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(12 + i * 6, 0.28, 6, 64),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(i === 1 ? 0x67bbff : 0x56ffff).multiplyScalar(1.8), toneMapped: false }),
    );
    rings.push(ring);
    architect.add(ring);
  }
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: shared.sprite, color: 0x57ddff, blending: THREE.AdditiveBlending, transparent: true,
    opacity: .58, depthWrite: false, toneMapped: false,
  }));
  beacon.scale.set(42, 42, 1);
  core.add(beacon);
  core.position.y = -9;
  beam.position.y = -20;
  architect.add(beam, core);
  scene.add(architect);
  // A survey pulse sweeping out across the ground.
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(0.988, 1, 128).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2ee6ff).multiplyScalar(1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  );
  pulse.position.y = 0.4;
  scene.add(pulse);

  // Glow.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.135, 0.29, 1.04));
  composer.addPass(new OutputPass());
  // The offscreen bloom buffers bypass the canvas's native antialiasing.
  // Resolve high-contrast edges after tone mapping on desktop.
  if (!small) composer.addPass(new FXAAPass());

  // Cameras.
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 130, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 90;
  controls.maxDistance = 2600;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 0.35;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  let walking = false;
  const walk = { yaw: 0, pitch: 0.28, x: 0, z: 0 };
  const keys = new Set<string>();
  const saved = { pos: new THREE.Vector3(), target: new THREE.Vector3() };

  /** True where a person cannot stand: inside a block's lots, or inside the spire. */
  function blocked(x: number, z: number): boolean {
    if (Math.abs(x) > EXTENT / 2 + 12 || Math.abs(z) > EXTENT / 2 + 12) return true;
    const fx = (((x - ORIGIN) % PITCH) + PITCH) % PITCH - PITCH / 2, fz = (((z - ORIGIN) % PITCH) + PITCH) % PITCH - PITCH / 2;
    const bx = Math.floor((x - ORIGIN) / PITCH), bz = Math.floor((z - ORIGIN) / PITCH);
    if (bx === MID && bz === MID) return Math.abs(x) < 26 && Math.abs(z) < 26;
    if (bx < 0 || bz < 0 || bx >= BLOCKS || bz >= BLOCKS) return false;
    return Math.abs(fx) < BLOCK / 2 - 3.2 && Math.abs(fz) < BLOCK / 2 - 3.2;
  }

  let drag: { id: number; x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') stage.touch = true;
    if (!walking) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!walking || !drag || drag.id !== e.pointerId) return;
    walk.yaw -= (e.clientX - drag.x) * 0.0042;
    walk.pitch = Math.max(-0.6, Math.min(1.35, walk.pitch - (e.clientY - drag.y) * 0.0042));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const endDrag = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  function stepWalk(dt: number): void {
    let f = 0, s = 0;
    if (keys.has('w') || keys.has('arrowup') || stage.walkHold) f += 1;
    if (keys.has('s') || keys.has('arrowdown')) f -= 1;
    if (keys.has('d') || keys.has('arrowright')) s += 1;
    if (keys.has('a') || keys.has('arrowleft')) s -= 1;
    const speed = (keys.has('shift') ? 22 : 8) * dt;
    const sin = Math.sin(walk.yaw), cos = Math.cos(walk.yaw);
    const dx = (-sin * f + cos * s) * speed, dz = (-cos * f - sin * s) * speed;
    if (!blocked(walk.x + dx, walk.z)) walk.x += dx;
    if (!blocked(walk.x, walk.z + dz)) walk.z += dz;
    const bob = !reducedMotion && (f || s) ? Math.sin(performance.now() * 0.011) * 0.05 : 0;
    camera.position.set(walk.x, 1.75 + bob, walk.z);
    camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
  }

  function resize(): void {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  let shadowDirty = true, lastShadow = -1;
  // Don't let software WebGL queue multiple expensive frames. The simulation
  // and DOM remain interactive while the previous draw is still in flight.
  const context = gl as WebGL2RenderingContext;
  let fence: WebGLSync | null = null;
  const stage: Stage = {
    renderer, scene, camera, controls, shared, canvas, rain,
    get walking() { return walking; },
    touch: matchMedia('(pointer: coarse)').matches,
    glow: !small,
    invalidateShadows() { shadowDirty = true; },
    walkHold: false,
    onView: () => {},
    setView(street, destination) {
      if (street === walking) return;
      walking = street;
      controls.enabled = !street;
      if (street) {
        saved.pos.copy(camera.position); saved.target.copy(controls.target);
        controls.autoRotate = false;
        // An avenue beside the plaza, looking up at the spire.
        if (destination) {
          // Stand on the near corner, looking diagonally at the selected frontage.
          walk.x = destination.x - PITCH / 2;
          walk.z = destination.z + PITCH / 2;
          walk.yaw = -Math.PI / 4;
          walk.pitch = 0.33;
        } else {
          walk.x = ORIGIN + 4 * PITCH; walk.z = ORIGIN + 6 * PITCH - 13;
          walk.yaw = -0.15; walk.pitch = 0.27;
        }
        // World detail and vehicle lights are culled before the next frame.
        // Publish the new pose now so the first street view uses close models.
        stepWalk(0);
        camera.fov = 72;
      } else {
        camera.position.copy(saved.pos); controls.target.copy(saved.target);
        camera.fov = 50;
        controls.update();
      }
      camera.updateProjectionMatrix();
      stage.onView(street);
    },
    pick(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
    },
    frame(dt, t, rising, spire, spireTop, busy) {
      if (canvas.width !== Math.floor(canvas.clientWidth * renderer.getPixelRatio()) || canvas.height !== Math.floor(canvas.clientHeight * renderer.getPixelRatio())) resize();

      if (fence) {
        if (context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED) return;
        context.deleteSync(fence);
        fence = null;
      }
      // A single cached sun map is enough for a static city. Throttle updates
      // during construction and render a final map once the last roof settles.
      const casting = !small && stage.glow;
      if (casting && !key.castShadow) shadowDirty = true;
      key.castShadow = casting;
      if (casting && shadowDirty && (!rising.length || t-lastShadow >= .32)) {
        key.shadow.needsUpdate = true;
        shadowDirty = false;
        lastShadow = t;
      }
      if (rising.length) shadowDirty = true;
      ground.frame(t);
      const rainTime = t;
      if (reducedMotion) t = 0;
      // Drones swarm whatever is going up; with nothing to build they circle the spire.
      for (let i = 0; i < DRONES; i++) {
        const target = rising.length ? rising[i % rising.length] : spire;
        const a = t * (0.6 + (i % 7) * 0.13) + i * 2.4;
        const r = target.radius * (1.1 + (i % 5) * 0.12);
        const y = rising.length ? target.height * target.p + 4 + Math.sin(a * 2.3 + i) * 6 : spireTop * 0.55 + Math.sin(a + i) * 120;
        tmp.set(target.x + Math.cos(a) * r, Math.max(2, y), target.z + Math.sin(a) * r);
        const k = reducedMotion ? 1 : Math.min(1, dt * 2.2);
        dronePos[i * 3] += (tmp.x - dronePos[i * 3]) * k;
        dronePos[i * 3 + 1] += (tmp.y - dronePos[i * 3 + 1]) * k;
        dronePos[i * 3 + 2] += (tmp.z - dronePos[i * 3 + 2]) * k;
      }
      droneGeo.setDrawRange(0, rising.length ? DRONES : 16);
      droneGeo.attributes.position.needsUpdate = true;

      // The Architect rides the top of its spire.
      architect.visible = spire.p > 0.02;
      architect.position.y = (spire.group?.position.y ?? 0) + spireTop;
      rings.forEach((ring, i) => {
        ring.position.y = -11 + i * 6 + Math.sin(t * 0.8 + i * 2) * 2;
        ring.rotation.y = t * (0.4 + i * 0.25) * (i % 2 ? -1 : 1);
        ring.rotation.x = Math.PI / 2 + Math.sin(t * 0.5 + i) * 0.25;
      });
      core.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.24 + Math.sin(t * 2.1) * 0.05;
      const pulseT = (t % 5) / 5;
      pulse.visible = busy && !reducedMotion;
      pulse.scale.setScalar(20 + pulseT * 700);
      (pulse.material as THREE.MeshBasicMaterial).opacity = 0.36 * (1 - pulseT);
      if (walking) stepWalk(canvas.inert ? 0 : dt); else controls.update();

      if (lampFocus.distanceToSquared(camera.position) > 16) {
        lampFocus.copy(camera.position);
        lampDetail.count = 0;
        if (lampFocus.y < 112) {
          for (const location of lampLocations) {
            tmp.setFromMatrixPosition(location);
            if (lampFocus.distanceToSquared(tmp) < 112 * 112) {
              lampDetail.setMatrixAt(lampDetail.count++, location);
            }
          }
        }
        lampDetail.instanceMatrix.needsUpdate = true;
      }

      if (rain.visible) {
        const c = camera.position;
        for (let i = 0; i < RAIN; i++) {
          const sx = rainSeed[i * 3], sy = rainSeed[i * 3 + 1], sz = rainSeed[i * 3 + 2];
          const x = c.x + ((((sx * RBOX.x - c.x) % RBOX.x) + RBOX.x) % RBOX.x) - RBOX.x / 2;
          const z = c.z + ((((sz * RBOX.z - c.z) % RBOX.z) + RBOX.z) % RBOX.z) - RBOX.z / 2;
          const fall = sy * RBOX.y - rainTime * (95 + sx * 40) - c.y;
          const y = c.y + (((fall % RBOX.y) + RBOX.y) % RBOX.y) - RBOX.y / 2;
          const k = i * 6;
          const streak = Math.min(1, Math.hypot(x - c.x, z - c.z) / 18);
          rainPos[k] = x; rainPos[k + 1] = y; rainPos[k + 2] = z;
          rainPos[k + 3] = x + .17 * streak; rainPos[k + 4] = y - 2.5 * streak; rainPos[k + 5] = z + .08 * streak;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      // Keep the whole island readable as the camera leaves the shoreline.
      haze.density = walking ? .00185 : .00072 * Math.min(1, 680 / Math.max(1, controls.getDistance()));

      if (stage.glow) composer.render(); else renderer.render(scene, camera);
      if (software) fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
  };
  resize();
  return stage;
}

function streetFixtures() {
  function part(w: number, h: number, d: number, y: number, z: number, color: number, intensity = 1, tilt = 0) {
    const box = new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(0, y, z);
    const tint = new THREE.Color(color).multiplyScalar(intensity);
    const colors = new THREE.BufferAttribute(new Float32Array(box.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    box.setAttribute('color', colors);
    return box;
  }
  const fixture = mergeGeometries([
    part(.38, .98, .38, .57, 0, 0x131c29),
    part(.42, .1, .42, 1.07, 0, 0x516379),
    part(.4, .05, .4, .89, 0, 0xff9f55),
    part(.13, .13, 1.35, 6.59, .49, 0x223348, 1, -.66),
    part(.34, .18, 1.86, 7.08, .76, 0x132435),
    part(.35, .04, 1.87, 7.18, .76, 0x627185),
    part(.26, .06, 1.4, 6.98, .96, 0xffc877, 4),
    part(.21, .04, .22, 6.13, 0, 0x9be7ff),
  ]);
  // A 112 m radius fits inside four blocks per axis, including partial blocks.
  const lamps = new THREE.InstancedMesh(fixture, new THREE.MeshBasicMaterial({ vertexColors: true }), 16 * lampSpots().length);
  lamps.frustumCulled = false;
  return lamps;
}
