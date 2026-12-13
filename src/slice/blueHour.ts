// The last light over the harbour. Both the reflective surfaces and the sky
// see this cloud field. The far bank uses one instanced draw and its own haze.
import * as THREE from 'three';
import { mulberry } from './city';

export const HAZE = 0x496680;
const sun = new THREE.Vector3(-1, 0.19, -0.88).normalize();

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer, software: boolean) {
  const random = mulberry(701);
  const cells = Uint8Array.from({ length: 256 * 256 }, () => random() * 256);
  const noise = new THREE.DataTexture(cells, 256, 256, THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;

  const sky = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { sun: { value: sun }, noiseMap: { value: noise }, fog: { value: new THREE.Color(HAZE) } },
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          // Place the sky at the far clip plane, regardless of camera motion.
          gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.)).xyww;
        }`,
      fragmentShader: `
        uniform sampler2D noiseMap;
        uniform vec3 sun, fog;
        varying vec3 ray;
        float cloud(vec2 p) {
          vec2 f = fract(p);
          return texture2D(noiseMap, (floor(p) + f*f*(3.-2.*f) + .5) / 256.).r;
        }
        float density(vec2 p) {
          mat2 wind = mat2(1.71,1.27,-1.27,1.71);
          float n = 0., weight = .42;
          for (int i=0; i<7; i++) {
            n += weight*cloud(p);
            p = wind*p + 7.;
            weight *= .58;
          }
          return n;
        }
        void main() {
          vec3 d = normalize(ray);
          float y = max(d.y, 0.);
          float r = length(d-sun);
          float dusk = pow(max(dot(d,sun), 0.), 5.);
          float opening = exp(-8.4 * abs(y-.105));
          vec3 col = mix(vec3(.14,.27,.47), vec3(.008,.027,.071), smoothstep(.016,.42,y));
          col += (vec3(.86,.185,.028) * dusk + vec3(.062,.008,.02)) * opening;

          // Perspective projection onto the underside of a cloud layer.
          vec2 p = 2.9*d.xz / (y+.083);
          float n = density(p + .75*cloud(p*.43));
          float cover = smoothstep(.34,.58,n) * smoothstep(.062,.225,y);
          float rim = smoothstep(.33,.53,n) * (1.-smoothstep(.53,.65,n));
          vec3 base = mix(vec3(.025,.055,.095), vec3(.003,.013,.036), smoothstep(.08,.51,y));
          base += vec3(.13,.022,.01)*opening*dusk;
          col = mix(col,base,cover);
          col += (vec3(.48,.105,.025)*dusk + .023)*rim*opening*smoothstep(.04,.24,y);
          float flare = (1.-.92*cover) * (2.3*exp(-15.*r) + .22*exp(-6.*r));
          float disk = 1.-smoothstep(.029,.031,r);
          col += vec3(1.,.365,.082)*flare + vec3(7.,4.,2.)*disk*(1.-cover);

          col = mix(fog, col, smoothstep(-.08,.058,d.y));
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 100;
  scene.add(sky);

  // Capture once at low resolution for glossy metals and rain-wet streets.
  // Keep this cheaper than reflecting the full city every time it changes.
  if (software) return;
  const probe = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(.1, 10, probe).update(renderer, scene);
  scene.environment = probe.texture;
  scene.environmentIntensity = 1.2;
}

export function createFarBank(small: boolean) {
  const random = mulberry(437);
  const matrices: THREE.Matrix4[] = [];
  const attributes: number[] = [];
  // Every setback, antenna and crown shares the parent building's anchor.
  // This keeps them together when clearing the foreground for a wide orbit.
  for (let iz = -36; iz <= 36; iz++) for (let ix = -36; ix <= 36; ix++) {
    const x = (ix + random()*.14) * 87;
    const z = (iz + random()*.14) * 87;
    const radius = Math.hypot(x,z);
    if (radius < 733 || radius > 3170 || random() < .25) continue;
    const raw = random();
    const block = (w: number, h: number, d: number, y: number, kind: number, ox = 0, oz = 0) => {
      if (small && (radius > 2480 || (radius > 1700 && (raw < .28 || kind > 0)))) return;
      matrices.push(new THREE.Matrix4().makeScale(w,h,d).setPosition(x+ox,y+h/2,z+oz));
      attributes.push(x,z,kind,raw);
    };
    const w = 28 + random()*43, d = 28 + random()*43;
    const cluster = 1 + Math.sin(x*.012 + z*.003)*.3 + Math.sin(z*.018)*.18;
    const h = 29 + (radius < 1000 ? 108 : 264)*cluster*Math.pow(random(), 2.35);
    const cap = raw >= .24 && h > 120 && random() < .8 ? h*(.14+random()*.44) : 0;
    block(w, h-cap, d, 0, 0);
    if (!cap) continue;
    const width = w*.71, depth = d*.71;
    block(width, cap, depth, h-cap, 0);
    if (random() < .65) block(width+1, 2.6, depth+1, h-5, 1);
    if (random() < .6) {
      const height = 12+random()*48;
      block(3, height, 3, h, 2);
      block(4, 4, 4, h+height, 3);
    } else {
      block(width*.45, 12, depth*.5, h, 2);
      block(2, cap, 2, h-cap, 1, width*.5, depth*.5);
    }
  }

  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute('site', new THREE.InstancedBufferAttribute(new Float32Array(attributes), 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { sun: { value: sun }, fog: { value: new THREE.Color(HAZE) } },
    vertexShader: `
      attribute vec4 site;
      varying vec3 world, side;
      varying vec2 spec;
      void main() {
        vec3 local = position;
        // Raked roofs and vertical cuts alternate with flat residential slabs.
        if (site.z == 0. && site.w < .24 && instanceMatrix[1].y > 65. && local.y > 0.) {
          local.x *= .65;
          local.y -= (.55+local.x)*.24;
        }
        world = (instanceMatrix * vec4(local, 1.)).xyz;
        float distanceToEye = length(cameraPosition.xz-site.xy);
        float cameraSide = dot(site.xy, normalize(cameraPosition.xz+vec2(.01)));
        // The near bank is scenery. Never let it block a view of a play lot.
        float blocking = smoothstep(390.,675.,cameraSide)
          * smoothstep(-80.,120.,length(cameraPosition.xz)-length(site.xy));
        world.y = (world.y+2.) * smoothstep(0.,240.,distanceToEye) * (1.-blocking) - 2.;
        side = normal;
        spec = site.zw;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      uniform vec3 sun, fog;
      varying vec3 world, side;
      varying vec2 spec;
      float hash(vec2 p) {
        vec3 v = fract(p.xyx * vec3(.1031,.103,.0973));
        v += dot(v, v.yzx + 33.33);
        return fract((v.x+v.y)*v.z);
      }
      void main() {
        vec3 ray = world-cameraPosition;
        float dist = length(ray);
        vec3 d = ray / max(dist,1.);
        float glow = pow(max(dot(d, sun), 0.), 6.);
        vec3 trim = spec.y < .48 ? vec3(.055,.8,1.) : vec3(1.,.32,.06);
        vec3 col = vec3(.005,.012,.022) + vec3(.017,.028,.035)*abs(side.z);
        col += max(dot(sun,side),0.)*vec3(.21,.115,.09);
        col *= .65 + .7*spec.y;
        if (spec.x < .5 && side.y == 0.) {
          vec2 uv = vec2(world.x + world.z, world.y)/vec2(4.2,5.);
          vec2 pane = floor(uv);
          float on = smoothstep(.835,.98,hash(pane)) + .4*step(.93,hash(pane.yy+spec.y));
          vec2 edge = abs(fract(uv) - .5);
          on *= step(edge.x,.36)*step(edge.y,.29);
          col += (.48*trim+.072)*on*(1.-smoothstep(670.,2350.,dist));
        } else if (spec.x > .5 && spec.x < 1.5) {
          col += trim*.9;
        } else if (spec.x > 2.5) {
          col += vec3(3.,.065,.008);
        }

        // Heavy marine haze near the waterline. Only the upper floors of the
        // outer districts show through the warm layer above it.
        float above = smoothstep(0.,350.,world.y);
        float falloff = max(0.,dist-620.) * mix(.00095,.00058,above);
        vec3 mist = fog + vec3(.035,.083,.11)*above;
        mist += vec3(.48,.136,.049)*glow*smoothstep(.03,.175,d.y+.065);
        mist += vec3(.042,.11,.15)*exp(-world.y*.02);
        col = mix(col,mist,1.-.97*exp(-falloff*falloff));
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const bank = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, i) => bank.setMatrixAt(i, matrix));
  bank.renderOrder = 90;
  return bank;
}
