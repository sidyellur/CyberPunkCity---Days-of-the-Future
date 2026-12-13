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

import { HAZE, createSky, createFarBank, addAtmosphere } from './blueHour';
import { createGround } from './ground';
import { createOperator } from './operator';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  shared: Shared;
  canvas: HTMLCanvasElement;
  readonly walking: boolean;
  readonly walkPosition: Readonly<{ x: number; z: number }>;
  thirdPerson: boolean;
  /** Place the operator beside the opening transmission. */
  portrait: boolean;
  touch: boolean;
  glow: boolean;
  /** Refresh the static sun map after adding or clearing buildings. */
  invalidateShadows(): void;
  rain: THREE.Object3D;
  /** Held down by an on-screen button to walk forward on touch devices. */
  walkHold: boolean;
  /** A yaw specifies an exact pose. Otherwise approach the requested block's corner. */
  setView(street: boolean, destination?: { x: number; z: number; yaw?: number }): void;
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
  const { weather, clock: cloudClock } = createSky(scene, renderer, software);

  const key = new THREE.DirectionalLight(0xffb778, 2.48);
  key.position.set(-930, 298, -818);
  key.castShadow = !small;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -530, right: 530, top: 610, bottom: -225, near: 100, far: 1800 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00018;
  key.shadow.normalBias = .23;
  key.shadow.autoUpdate = false;
  key.shadow.needsUpdate = true;
  const fill = new THREE.DirectionalLight(0x86cdff, .82);
  fill.position.set(0.8, 0.6, -1);
  scene.add(key, fill, new THREE.HemisphereLight(0x97c4ff, 0x232338, 1.15), createFarBank(small, weather));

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
  const RAIN = small ? 520 : 1180, RBOX = new THREE.Vector3(122, 88, 122);
  const rainPos = new Float32Array(RAIN * 6), rainSeed = new Float32Array(RAIN * 3);
  for (let i = 0; i < RAIN * 3; i++) rainSeed[i] = rng();
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbde8ff, transparent: true, opacity: .096, depthWrite: false }));
  rain.frustumCulled = false;
  scene.add(rain);
  rain.visible = !reducedMotion;

  // Navigation lights remain legible above the skyline. Close to the
  // player, render the machines carrying them in one instanced draw.
  const DRONES = small ? 55 : 120;
  const dronePos = new Float32Array(DRONES * 3);
  const droneGlow = new Float32Array(DRONES * 3);
  const droneGeo = new THREE.BufferGeometry();
  droneGeo.setAttribute('position', new THREE.BufferAttribute(dronePos, 3));
  droneGeo.setAttribute('color', new THREE.BufferAttribute(droneGlow, 3));
  const drones = new THREE.Points(droneGeo, new THREE.PointsMaterial({
    map: shared.sprite, vertexColors: true, size: 3.1, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  const lifters = constructionCrew(DRONES);
  const pose = new THREE.Matrix4(), bank = new THREE.Matrix4().makeRotationX(-.095);
  let active = 0;
  drones.frustumCulled = false;
  scene.add(drones, lifters);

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
  const updateAir = small ? null : addAtmosphere(composer, camera, weather);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .118, .263, 1.07));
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
  let actor: ReturnType<typeof createOperator> | undefined;
  let vx = 0, vz = 0, clearance = 1;
  const keys = new Set<string>();
  const saved = { pos: new THREE.Vector3(), target: new THREE.Vector3() };

  // Mirror the street fittings along each of the four kerbs.
  function fixture(x: number, z: number) {
    return Math.abs(z - 33.46) < .64 && (Math.abs(x - 33.46) < .64 || Math.abs(Math.abs(x)-28) < .48
      || Math.abs(x + 8.4) < 1.48 || Math.abs(x - 5) < .95);
  }
  function nearPost(a: number, b: number) {
    return Math.abs(Math.abs(a) - (BLOCK/2 - 1.2)) < .43
      && Math.abs(Math.abs(b) - (Math.abs(b) < 10 ? 0 : 20)) < .43;
  }
  /** Keep the operator and camera on the streets and outside solid objects. */
  function blocked(x: number, z: number): boolean {
    if (Math.abs(x) > EXTENT / 2 + 12 || Math.abs(z) > EXTENT / 2 + 12) return true;
    const fx = (((x - ORIGIN) % PITCH) + PITCH) % PITCH - PITCH / 2, fz = (((z - ORIGIN) % PITCH) + PITCH) % PITCH - PITCH / 2;
    const bx = Math.floor((x - ORIGIN) / PITCH), bz = Math.floor((z - ORIGIN) / PITCH);
    if (bx < 0 || bz < 0 || bx >= BLOCKS || bz >= BLOCKS) return false;
    // Transit pylons and kerb lights are solid even on empty blocks.
    if (Math.abs(Math.abs(fx) - 33.36) < .62 && Math.abs(fz - Math.sign(fx)*14) < 1.07) return true;
    if (fixture(fx,fz) || fixture(-fx,-fz) || fixture(-fz,fx) || fixture(fz,-fx)) return true;
    if (bx === MID && bz === MID) return Math.abs(x) < 26 && Math.abs(z) < 26;
    return (Math.abs(fx) < BLOCK / 2 - 3.2 && Math.abs(fz) < BLOCK / 2 - 3.2)
      || nearPost(fx,fz) || nearPost(fz,fx);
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
    const input = Math.hypot(f,s);
    const speed = (keys.has('shift') ? 5.8 : stage.walkHold ? 3.6 : 1.95) / Math.max(1, input);
    const sin = Math.sin(walk.yaw), cos = Math.cos(walk.yaw);
    vx = THREE.MathUtils.damp(vx,(-sin * f + cos * s)*speed,15,dt);
    vz = THREE.MathUtils.damp(vz,(-cos * f - sin * s)*speed,15,dt);
    if (!input && Math.hypot(vx,vz) < .02) vx = vz = 0;
    const dx = vx * dt, dz = vz * dt;
    const oldX = walk.x, oldZ = walk.z;
    if (dx && !blocked(walk.x + dx, walk.z)) walk.x += dx;
    if (dz && !blocked(walk.x, walk.z + dz)) walk.z += dz;
    const pace = dt ? Math.hypot(walk.x - oldX,walk.z - oldZ)/dt : 0;
    const pavement = Math.max(Math.abs(walk.x - Math.round(walk.x/PITCH)*PITCH),
      Math.abs(walk.z - Math.round(walk.z/PITCH)*PITCH)) < 34 ? .08 : 0;
    const fov = stage.thirdPerson ? 60 : 72;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (actor) actor.root.visible = false;
    if (stage.thirdPerson) {
      actor ??= createOperator(scene);
      const portrait = stage.portrait;
      const narrow = camera.aspect <= .95;
      const pitch = portrait ? (narrow ? -.245 : .103) : walk.pitch;
      const distance = narrow ? (portrait ? 3.9 : 3.78) : 3.18;
      const side = portrait ? (narrow ? 0 : -Math.min(1.34,.68*camera.aspect)) : Math.min(.72,.39+.18*camera.aspect);
      const behind = distance * Math.cos(Math.min(.29,pitch));
      const offsetX = sin * behind + cos * side;
      const offsetZ = cos * behind - sin * side;
      // Sweep the camera boom from the character to the desired viewpoint.
      // Retract immediately at walls, then ease back into the open street.
      let safe = 1;
      for (let i = 1; i <= 20; i++) {
        if (blocked(walk.x + offsetX*i/20, walk.z + offsetZ*i/20)) { safe = (i-1)/20; break; }
      }
      clearance = !dt || reducedMotion ? safe : Math.min(safe, THREE.MathUtils.damp(clearance,safe,12,dt));
      const hero = actor.root;
      hero.position.set(walk.x,pavement,walk.z);
      // At rest the player can orbit their character freely.
      const facing = pace > .01 ? Math.atan2(oldX - walk.x, oldZ - walk.z) : dt ? hero.rotation.y : walk.yaw;
      const turn = facing - hero.rotation.y;
      hero.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn)) * (dt ? 1-Math.exp(-dt*17) : 1);
      actor.animate(reducedMotion && !pace ? 0 : dt,pace,portrait);
      if (clearance > .39) {
        hero.visible = true;
        const y = portrait && narrow ? .20 : 1.13;
        camera.position.set(walk.x + offsetX*clearance,
          pavement + y - distance*clearance*Math.sin(Math.min(.29,pitch)), walk.z + offsetZ*clearance);
        camera.rotation.set(pitch, walk.yaw, 0, 'YXZ');
        return;
      }
    }
    const bob = !reducedMotion && pace > 0 ? Math.sin(performance.now() * 0.011) * 0.03 : 0;
    camera.position.set(walk.x, pavement + 1.75 + bob, walk.z);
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
    get walkPosition() { return walk; },
    thirdPerson: true,
    portrait: false,
    touch: matchMedia('(pointer: coarse)').matches,
    glow: !small,
    invalidateShadows() { shadowDirty = true; },
    walkHold: false,
    onView: () => {},
    setView(street, destination) {
      if (street === walking && !(street && destination)) return;
      if (street && !walking) {
        saved.pos.copy(camera.position);
        saved.target.copy(controls.target);
      }
      walking = street;
      scene.userData.walkPosition = street ? walk : null;
      stage.walkHold = false;
      vx = vz = 0;
      keys.clear();
      drag = null;
      controls.enabled = !street;
      if (street) {
        controls.autoRotate = false;
        // An avenue beside the plaza, looking up at the spire.
        if (destination?.yaw !== undefined) {
          walk.x = destination.x;
          walk.z = destination.z;
          walk.yaw = destination.yaw;
          walk.pitch = .025;
        } else if (destination) {
          // Stand on the near corner, looking diagonally at the selected frontage.
          walk.x = destination.x - PITCH / 2;
          walk.z = destination.z + PITCH / 2;
          walk.yaw = -Math.PI / 4;
          walk.pitch = stage.thirdPerson ? .15 : .33;
        } else {
          walk.x = ORIGIN + 4 * PITCH; walk.z = ORIGIN + 6 * PITCH - 13;
          walk.yaw = -.15; walk.pitch = stage.thirdPerson ? .087 : .27;
        }
        // World detail and vehicle lights are culled before the next frame.
        // Publish the new pose now so the first street view uses close models.
        stepWalk(0);
      } else {
        if (actor) actor.root.visible = false;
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

      // Walking is simulation input. Never drop it when a previous draw is
      // still in flight, especially during a trip to a street terminal.
      if (walking) stepWalk(canvas.inert ? 0 : dt);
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
      ground.frame(t, camera, rain.visible);
      const rainTime = t;
      if (reducedMotion) t = 0;
      cloudClock.value = t;
      // Spread the fleet among active sites, with a small patrol on standby.
      const count = rising.length ? Math.min(DRONES, 10 + 6*rising.length) : 12;
      lifters.count = 0;
      for (let i = 0; i < count; i++) {
        const target = rising.length ? rising[i % rising.length] : spire;
        const r = target.radius * (1.13 + (i % 5) * .10);
        const a = t * Math.min(.94,(6+i%7)/r) + i * 2.4;
        const y = rising.length ? target.height * target.p + 4 + Math.sin(a * 2.3 + i) * 6
          : spireTop * (.17 + .064*i) + Math.sin(a + i)*12;
        tmp.set(target.x + Math.cos(a) * r, Math.max(5.2, y), target.z + Math.sin(a) * r);
        const k = reducedMotion || i >= active ? 1 : Math.min(1, dt * 2.2);
        const j = i*3;
        dronePos[j] += (tmp.x - dronePos[j]) * k;
        dronePos[j+1] += (tmp.y - dronePos[j+1]) * k;
        dronePos[j+2] += (tmp.z - dronePos[j+2]) * k;
        tmp.fromArray(dronePos, j);
        const dist = tmp.distanceTo(camera.position);
        if (dist < 142) {
          pose.makeRotationY(-a).multiply(bank).setPosition(tmp.x,tmp.y+.3,tmp.z);
          lifters.setMatrixAt(lifters.count++,pose);
        }
        const glow = .14 + 1.52*THREE.MathUtils.smoothstep(dist,45,192);
        droneGlow[j] = glow; droneGlow[j+1] = glow*.6; droneGlow[j+2] = glow*.26;
      }
      active = count;
      lifters.instanceMatrix.needsUpdate = lifters.count > 0;
      droneGeo.setDrawRange(0, count);
      droneGeo.attributes.position.needsUpdate = true;
      droneGeo.attributes.color.needsUpdate = true;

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
      if (!walking) controls.update();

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
          const x = c.x + ((((sx * RBOX.x - c.x + rainTime * 3) % RBOX.x) + RBOX.x) % RBOX.x) - RBOX.x / 2;
          const z = c.z + ((((sz * RBOX.z - c.z - rainTime * 1.1) % RBOX.z) + RBOX.z) % RBOX.z) - RBOX.z / 2;
          const speed = 12 + sx*11;
          const fall = sy * RBOX.y - rainTime * speed - c.y;
          const y = c.y + (((fall % RBOX.y) + RBOX.y) % RBOX.y) - RBOX.y / 2;
          const k = i * 6;
          // Vary exposure with speed and soften out-of-focus nearby drops.
          const streak = Math.min(1, Math.hypot(x - c.x, z - c.z) / 22) * (.035 + sz*.025);
          rainPos[k] = x; rainPos[k + 1] = y; rainPos[k + 2] = z;
          rainPos[k + 3] = x + 3 * streak; rainPos[k + 4] = y - speed * streak; rainPos[k + 5] = z - 1.1 * streak;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      // Keep the whole island readable as the camera leaves the shoreline.
      haze.density = walking ? .00185 : .00072 * Math.min(1, 680 / Math.max(1, controls.getDistance()));

      if (stage.glow) {
        updateAir?.();
        composer.render();
      } else renderer.render(scene, camera);
      if (software) fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
  };
  resize();
  return stage;
}

function constructionCrew(capacity: number) {
  // The amber work lamp hangs below the fuselage. Broad ducted rotors and
  // red/green wing lights keep the shape readable even against illuminated glass.
  const parts: THREE.BufferGeometry[] = [];
  function part(geometry: THREE.BufferGeometry, hex: number, intensity = 1) {
    const tint = new THREE.Color(hex).multiplyScalar(intensity);
    const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i,tint.r,tint.g,tint.b);
    geometry.setAttribute('color',colors);
    parts.push(geometry);
  }
  part(new THREE.BoxGeometry(.49,.31,.92),0x202936);
  part(new THREE.BoxGeometry(.53,.09,.69).translate(0,.12,0),0xee9135);
  part(new THREE.BoxGeometry(.28,.16,.31).translate(0,-.22,.12),0x414250);
  part(new THREE.BoxGeometry(.24,.075,.23).translate(0,-.3,.12),0xffbd63,3);
  for (const s of [-1,1]) {
    part(new THREE.BoxGeometry(1.64,.12,.15).translate(0,0,s*.33),0x343f4f);
    for (const end of [-1,1]) {
      part(new THREE.CylinderGeometry(.33,.27,.16,10).translate(s*.72,.02,end*.36),0x181f29);
      part(new THREE.CylinderGeometry(.28,.26,.18,10).translate(s*.72,.02,end*.36),0x465260);
      part(new THREE.BoxGeometry(.09,.067,.12).translate(s*1.02,.035,end*.36),
        s === 1 ? 0xff4530 : 0x73ffde, 2.5);
    }
  }
  const fleet = new THREE.InstancedMesh(mergeGeometries(parts),new THREE.MeshBasicMaterial({vertexColors:true}),capacity);
  fleet.frustumCulled = false;
  return fleet;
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
