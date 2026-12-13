// The last light over the harbour. Roofs, sea mist and glazing see the same
// anisotropic sunset as the camera, without fetching an environment map.
import * as THREE from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mulberry } from './city';

export const HAZE = 0x405e77;
const sun = new THREE.Vector3(-1, .19, -.88).normalize();

// Tileable, band-limited fBm. Bake the octaves once so that the horizon
// can be minified without shimmer and the clouds can cast shadows cheaply.
function weatherMap() {
  const n = 512, random = mulberry(701);
  const field = new Float32Array(n*n);
  for (let size = 4; size <= n; size *= 2) {
    const mask = size - 1, amplitude = 108 * (size / 4) ** -.76;
    const lattice = Float32Array.from({length: size * size}, () => (random() * 2 - 1) * amplitude);
    for (let y = 0; y < n; y++) {
      const row = y * size / n;
      const r = Math.floor(row), a = r * size, b = ((r + 1) & mask) * size;
      const dy = row - r, v = dy*dy*(3-2*dy);
      for (let x = 0; x < n; x++) {
        const col = x * size / n;
        const i = Math.floor(col), j = (i + 1) & mask;
        const dx = col - i, u = dx*dx*(3-2*dx);
        const top = lattice[a + i] * (1-u) + lattice[a + j] * u;
        const below = lattice[b + i] * (1-u) + lattice[b + j] * u;
        field[y*n+x] += top + (below - top)*v;
      }
    }
  }
  const bytes = Uint8Array.from(field, x => Math.max(0, Math.min(255, 128 + x * .77)));
  const map = new THREE.DataTexture(bytes, n, n, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer, software: boolean) {
  const noise = weatherMap();
  const clock = {value: 0};
  const sky = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { clock, sun: { value: sun }, noiseMap: { value: noise }, fog: { value: new THREE.Color(HAZE) } },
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
        uniform float clock;
        varying vec3 ray;
        float cloud(vec2 p) {
          return texture2D(noiseMap,p).r;
        }
        void main() {
          vec3 d = normalize(ray);
          float y = max(d.y, 0.);
          float r = length(d-sun);
          float dusk = pow(max(dot(d,sun), 0.), 5.);
          float opening = exp(-7.8*abs(y-.103));
          vec3 amber = vec3(1.,.274,.045);

          // A blue upper sky, then a band of aerosol lit by the setting sun.
          vec3 col = mix(vec3(.165,.264,.435), vec3(.005,.022,.068), smoothstep(.025,.46,y));
          col *= 1.-vec3(.14,.61,.82)*dusk*opening;
          col += (vec3(1.13,.146,.011)*dusk + vec3(.027,.009,.021)) * opening;
          vec2 right = vec2(sun.z, -sun.x);
          vec2 horiz = vec2(dot(d.xz,right), dot(d.xz,sun.xz));
          vec2 p = horiz * vec2(.27,.225) / (y+.055) + vec2(.00052,.00023)*clock;
          vec2 wind = vec2(.2,.6);
          vec2 warped = p + .085*vec2(cloud(p+.81), cloud(p-.27));
          // Distant thin streaks of ice contrast with a low rain ceiling.
          float ice = cloud(warped * vec2(.64,1.8) + .11);
          float detail = cloud(warped * 6.84);
          col += vec3(.34,.19,.13) * smoothstep(.43,.75,ice) * opening * (.17 + dusk);
          float n = cloud(warped+wind)*.64 + .24*cloud(warped*3.7) + .12*detail;
          float cover = smoothstep(.355,.549,n) * smoothstep(.075,.19,y);
          // Sample along the sunlight, approximating optical depth through
          // the dense part of each cloud behind the underside we can see.
          float back = .64*cloud(warped + wind + vec2(0.,.032))
                     + .36*cloud(warped + wind + vec2(0.,.097));
          float edge = exp(-4.4*max(0., n + back - .79));
          float ridge = smoothstep(.015,.18,n-back);
          vec3 shade = mix(vec3(.037,.047,.085), vec3(.005,.014,.036), smoothstep(.07,.46,y));
          shade += vec3(.026,.036,.059)*ridge;
          shade += amber * (edge*1.8+.21*ridge+.06)*opening*dusk;
          shade += vec3(.09,.07,.09)*opening*edge;
          shade *= .68 + .61*detail;
          col = mix(col,shade,cover);
          // The thinner horizon layer remains translucent over the low sun.
          float flare = (1.-.87*cover)*(2.1*exp(-18.*r) + .22*exp(-6.*r));
          float disk = 1.-smoothstep(.0205,.022,r);
          col += vec3(1.,.408,.105)*flare + vec3(8.,4.,1.)*disk*(1.-cover);

          col = mix(fog, col, smoothstep(-.095,.058,d.y));
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 100;
  scene.add(sky);
  if (!software) {
    const probe = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
    new THREE.CubeCamera(.1, 10, probe).update(renderer, scene);
    scene.environment = probe.texture;
    scene.environmentIntensity = 1.1;
  }
  return {weather: noise, clock};
}

export function createFarBank(small: boolean, weather: THREE.DataTexture) {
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
    const cap = raw >= .24 && h > 90 && random() < .82 ? h*(.14+random()*.44) : 0;
    block(w, h-cap, d, 0, 0);
    if (radius < 1840 && raw > .35) {
      block(w*.55, h*.8, d*.75, 0, 0, w*.32, -d*.26);
      block(w*.17, h*.74, d*.38, 0, 2, w*.41, d*.33);
    }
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
    uniforms: { sun: { value: sun }, fog: { value: new THREE.Color(HAZE) }, weather: {value: weather} },
    vertexShader: `
      attribute vec4 site;
      varying vec3 world, side;
      varying vec3 localPos;
      varying vec2 spec;
      void main() {
        vec3 local = position;
        // Raked roofs and vertical cuts alternate with flat residential slabs.
        if (site.z == 0. && site.w < .24 && instanceMatrix[1].y > 65. && local.y > 0.) {
          local.x *= .65;
          local.y -= (.55+local.x)*.24;
        }
        localPos = position;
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
      uniform sampler2D weather;
      varying vec3 world, side;
      varying vec3 localPos;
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
        vec3 trim = spec.y < .48 ? vec3(.28,.74,1.) : vec3(1.,.45,.14);
        vec3 col = vec3(.003,.009,.015) + vec3(.012,.022,.031)*abs(side.z);
        float above = smoothstep(0.,290.,world.y);
        col += max(dot(sun,side),0.)*vec3(.156,.071,.038)*(.19+above);
        col *= (.68 + .74*spec.y) * (.44+.95*above);
        if (side.y > .5 && spec.x < .5) {
          // Mechanical enclosures and service lanes break up the roofscape
          // when the player looks down at the city from the orbit camera.
          vec2 panel = abs(fract(world.xz/12. + spec.y) - .5);
          float vents = 1.-smoothstep(.19,.3,max(panel.x,panel.y));
          col *= .65 + .3*hash(floor(world.xz/12.)) + .53*vents;
        } else if (spec.x < .5 && side.y == 0.) {
          vec2 uv = vec2(world.x + world.z, world.y)/vec2(3.55,4.7);
          vec2 pane = floor(uv);
          float on = smoothstep(.79,.98,hash(pane)) + .42*step(.88,hash(pane.yy+spec.y));
          vec2 edge = abs(fract(uv) - .5);
          float frame = (1.-smoothstep(.29,.48,edge.x))*(1.-smoothstep(.21,.42,edge.y));
          float end = max(abs(dot(localPos.xz,abs(side.zx))),localPos.y);
          float glass = 1.-smoothstep(.44,.48,end);
          if (spec.y>.65) glass *= smoothstep(.04,.18,abs(dot(localPos.xz,abs(side.zx))));
          float fine = smoothstep(.48,1.15,max(fwidth(uv.x),fwidth(uv.y)));
          col *= .53 + .45*glass + (.24-.24*fine)*(frame-.56);
          col += (.42*trim+.05)*mix(frame*on,.063,fine)*glass*(1.-smoothstep(660.,1770.,dist));
          col += above*vec3(.15,.047,.018)*(1.-smoothstep(.0,.019,.5-localPos.y))*glow;
        } else if (spec.x > .5 && spec.x < 1.5) {
          col += trim*.9;
        } else if (spec.x > 2.5) {
          col += vec3(3.,.065,.008);
        }

        // Heavy marine haze near the waterline. Only the upper floors of the
        // outer districts show through the warm layer above it.
        vec2 uv = world.xz * .0007 + vec2(.021,.13) * world.y * .003;
        float m = texture2D(weather,uv).r;
        float shelf = exp(-abs(world.y-(18.+55.*m))*.021)*smoothstep(.17,.8,m);
        shelf *= smoothstep(-.72,-.23,d.y);
        float falloff = max(0.,dist-290.) * mix(.00084,.00055,above);
        vec3 mist = fog + vec3(.024,.044,.076)*above;
        mist += vec3(.83,.201,.04)*glow*smoothstep(.0,.175,d.y+.065);
        mist += vec3(.045,.099,.128)*shelf;
        col = mix(col,mist,1.-.98*exp(-falloff*falloff - shelf*.38));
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

// High quality only. Use the existing opaque depth, including the skyline,
// to shade corners and the humid air between the viewer and each rooftop.
// This avoids a geometry prepass, extra shadow maps and per-light volumes.
export function addAtmosphere(composer: EffectComposer, camera: THREE.PerspectiveCamera, weather: THREE.DataTexture) {
  for (const target of [composer.readBuffer, composer.writeBuffer]) {
    target.depthTexture = new THREE.DepthTexture(target.width, target.height);
  }
  const pass = new ShaderPass(new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: {
      tDiffuse: {value: null}, depthMap: {value: null}, weather: {value: weather},
      eye: {value: camera.matrixWorld}, unproject: {value: camera.projectionMatrixInverse},
      sun: {value: sun}, sunUV: {value: new THREE.Vector3()},
    },
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse, depthMap, weather;
      uniform mat4 eye, unproject;
      uniform vec3 sun, sunUV;
      varying vec2 coord;
      // Positive depths measured along the camera's forward axis.
      float depthAt(vec2 uv) {
        float z = texture2D(depthMap, uv).x;
        return 1./(unproject[2][3]*(z*2.-1.)+unproject[3][3]);
      }
      float noise(vec2 p) {
        return fract(52.982 * fract(dot(p, vec2(.06711,.0058388))));
      }

      // Four pairs of opposite depth taps. A flat but sloping wall has
      // cancelling slopes. A concave corner has more near than far taps.
      float contact(vec2 uv, float z, float jitter) {
        float angle = jitter*1.57;
        vec2 axis = vec2(cos(angle),sin(angle));
        vec2 pixel = 1./vec2(textureSize(depthMap,0));
        float shadow = 0.;
        float scale = 2.*unproject[1][1]*pixel.y*z;
        for (int i=0;i<4;i++) {
          float radius = 1.3 + float(i)*1.86 + jitter;
          vec2 offset = pixel*axis*radius;
          vec2 delta = z-vec2(depthAt(uv-offset),depthAt(uv+offset));
          vec2 slope = delta / (radius*scale);
          vec2 horizon = slope*inversesqrt(1.+slope*slope);
          float corner = max(0., horizon.x+horizon.y-.11);
          shadow += corner*(1.-smoothstep(2.,6.,max(abs(slope.x),abs(slope.y))));
          axis = mat2(.707,.707,-.707,.707)*axis;
        }
        return 1.-min(.48,.15*shadow);
      }
      // Dust shafts near the solar disc. Integrate only while looking toward
      // the sun with its projection on screen. Sample spacing follows depth,
      // so the haze ends at a nearby facade and light breaks around roofs.
      float shafts(float dist, float alignment, float jitter) {
        if (alignment < .8 || any(lessThan(sunUV.xy,vec2(0.))) || any(greaterThan(sunUV.xy,vec2(1.)))) return 0.;
        float visibility = 0.;
        for (int i=0;i<9;i++) {
          float t = (float(i)+jitter)/9.;
          float z = depthAt(mix(coord,sunUV.xy,t));
          visibility += smoothstep(450.,1800.,z);
        }
        float edge = min(min(sunUV.x,1.-sunUV.x),min(sunUV.y,1.-sunUV.y));
        return smoothstep(0.,.08,edge) * smoothstep(80.,1700.,dist) * pow(alignment,24.) * visibility/9.;
      }
      void main() {
        float z = depthAt(coord);
        vec3 view = (unproject * vec4(coord*2.-1.,0.,1.)).xyz * z;
        vec3 ray = mat3(eye)*view;
        float dist = length(ray);
        float jitter = noise(gl_FragCoord.xy);
        float alignment = max(dot(ray,sun)/dist,0.);
        vec3 col = texture2D(tDiffuse,coord).rgb;
        if (dist < 1700.) {
          float ao = contact(coord,z,jitter);
          float lit = smoothstep(.2,1.,max(max(col.r,col.g),col.b));
          col *= mix(ao,1.,lit);
          // Shallow sea mist gathers in the streets. View-dependent forward
          // scattering gives it a gold tint toward the sun.
          vec3 point = eye[3].xyz + ray;
          float m = texture2D(weather,point.xz*.001 + point.y*.00038).r;
          float low = exp(-abs(point.y - m*53.)*.021) * m;
          float attenuation = smoothstep(20.,555.,dist)*(1.-smoothstep(690.,1480.,dist));
          vec3 mist = vec3(.06,.139,.194) + vec3(.28,.075,.016)*pow(alignment,7.);
          col = mix(col,mist,attenuation*low*.21*(1.-lit));
        }
        col += vec3(.21,.067,.014)*shafts(dist, alignment, jitter);
        gl_FragColor = vec4(col,1.);
      }`,
  }));
  composer.addPass(pass);
  return () => {
    // EffectComposer swaps read and write targets as passes complete.
    pass.uniforms.depthMap.value = composer.readBuffer.depthTexture;
    const screen: THREE.Vector3 = pass.uniforms.sunUV.value;
    camera.updateMatrixWorld();
    screen.copy(sun).transformDirection(camera.matrixWorldInverse);
    if (screen.z >= 0) screen.set(-1,-1,-1);
    else screen.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
  };
}
