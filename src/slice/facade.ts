// Glazing, steel panels and illuminated trim share one indexed mesh and draw call.
// The two atlases hold independent layers: the curtain wall, and the rooms behind it.
import * as THREE from 'three';

const COLS = 8, ROWS = 16;
const px = 64, width = COLS * px, height = ROWS * px;

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
}
function texture(g: CanvasRenderingContext2D, color = true) {
  const t = new THREE.CanvasTexture(g.canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Backdrops for glazed displays. Only ten illustrated bays are needed for
// the whole island. External frames, mullions and awnings are real geometry.
const DISPLAYS = 10;
function displays(rng: () => number) {
  const g = canvas(384, 160*DISPLAYS);
  const paint = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x,y,w,h);
  };
  const palette = ['#feaf7f','#bcfcff','#ffcf8a','#ec89aa','#ce9bff','#ff8c64'];
  for (let i=0; i<DISPLAYS; ++i) {
    g.save();
    g.translate(0,i*160);
    const colour = palette[i % palette.length];
    const dark = '#120f1d', rack = '#191828';
    paint(0,0,384,160,dark);
    const wall = g.createLinearGradient(0,0,0,160);
    wall.addColorStop(0,'#071122');
    wall.addColorStop(.2,'#394653');
    wall.addColorStop(.5,colour);
    wall.addColorStop(.82,'#482832');
    wall.addColorStop(1,'#141627');
    g.fillStyle = wall;
    g.fillRect(0,0,384,160);
    for (let j=0;j<6;j++) paint(0,j*6,384,2,dark);
    for (let j=0;j<11;j++) paint(j*38,30,1,90,'#4231458a');
    // A luminous menu over the counter. All writing is an abstract script.
    const menu = (x: number, y: number, w: number, h: number) => {
      paint(x,y,w,h,dark);
      paint(x+2,y+2,w-4,1,colour);
      for (let j=5;j<h-4;j+=4) {
        for (let k=3;k<w-9;k+=4) if(rng() < .7) paint(x+k,y+j,2+rng()*2,1+rng(), j<11 ? colour : '#bbc2ca');
        paint(x+w-6,y+j,3,1.5,colour);
      }
    };
    if (i===2 || i===3) {
      // Hydroponic cabinets with violet grow lamps and overlapping foliage.
      for (let row=0;row<3;row++) {
        const y = 35+row*34;
        paint(0,y,384,33,'#1a2834');
        paint(0,y+1,384,3,'#f1bcff');
        paint(0,y+27,384,4,'#567870');
        for(let j=0;j<175;j++) {
          const x = 384*rng();
          g.fillStyle = rng() < .5 ? '#3d9c69' : '#76c67a';
          g.beginPath();
          g.ellipse(x,y+22-rng()*6,1.7,3+rng()*5,rng()*2-1,0,2*Math.PI);
          g.fill();
        }
      }
      for (const x of [68,292]) menu(x,68,29,22);
    } else if (i===4 || i===5) {
      // Screens recessed into a dark showroom with an abstract instrument readout.
      for (let k=0;k<4;k++) {
        const x = k*96;
        const tone = palette[(i+k)%palette.length];
        paint(x+6,32,84,87,dark);
        paint(x+8,34,80,1,tone);
        for (const r of [4,10,19,26]) {
          g.beginPath();
          g.strokeStyle = tone;
          g.lineWidth = rng()*2+.75;
          g.arc(x+48,66,r,rng()*2,4+rng()*2);
          g.stroke();
        }
        for (let j=0;j<19;j++) {
          const h = 2+rng()*11;
          paint(x+10+j*4,113-h,3,h,tone);
        }
        paint(x,120,96,12,rack);
      }
    } else if (i>=8) {
      // Parcel lockers and pick-up terminals, alternating occupied cells.
      for(let j=0;j<12;j++) for(let r=0;r<4;r++) {
        const x = j*32, y = 34+r*24;
        paint(x,y,32,24,dark);
        paint(x+1,y+1,30,22,rng()<.48 ? '#993b33' : '#2f4653');
        paint(x+2,y+2,28,1,'#d4ddeb');
        paint(x+4,y+8,5,3,rng()<.56 ? '#7ffaff' : '#ffdcb5');
        paint(x+4,y+13,12,1,dark);
      }
      menu(158,47,68,40);
    } else if (i>1) {
      for (let j=0;j<3;j++) menu(80+j*80,30,76,27);
      for (const edge of [0,315]) {
        paint(edge,32,69,93,dark);
        for (let k=0;k<4;k++) {
          const y = 36+k*20;
          paint(edge+5,y,59,16,colour);
          paint(edge+5,y,59,2,'#fffde6');
          for(let j=0;j<8;j++) {
            const h = 5+rng()*10;
            paint(edge+j*7+7,y+16-h,6,h,rng()<.45 ? rack : '#6c3e44');
            paint(edge+j*7+7,y+19-h,6,3,palette[Math.floor(rng()*palette.length)]);
          }
        }
      }
      // Counter and stools, with a patron in some of the windows.
      for (let j=0;j<5;j++) {
        const x = 93+j*43;
        paint(x,69+rng()*5,19,11,dark);
        paint(x+2,72,16,6,'#65a5c0');
        paint(x+8,80,2,7,dark);
      }
      paint(0,86,384,40,rack);
      paint(0,89,384,2,colour);
      for(let j=0;j<5;j++) {
        const x = 105+j*42;
        paint(x-11,97,23,5,dark);
        paint(x-2,101,4,29,dark);
        paint(x-8,129,16,2,dark);
        if (rng() < .56) {
          g.fillStyle = dark;
          g.beginPath(); g.arc(x,59,7,0,2*Math.PI); g.fill();
          paint(x-4,64,8,7,dark);
          g.beginPath(); g.roundRect(x-11,68,22,30,6); g.fill();
        }
      }
    } else {
      // A lobby with a recessed lift, call panel, benches and downlights.
      for (const x of [69,241]) {
        paint(x,38,76,89,dark);
        paint(x+5,44,66,83,'#514a53');
        paint(x+38,44,1,83,dark);
        paint(x+34,40,9,2,colour);
        paint(x+81,74,4,15,dark);
        paint(x+82,75,2,3,colour);
      }
      menu(166,57,51,39);
    }
    for (let j=0;j<5;++j) {
      const x = j*82 + 28;
      paint(x-1,0,2,24,dark);
      paint(x-9,22,19,5,dark);
      paint(x-9,27,19,2,'#fffde8');
      const neon = g.createRadialGradient(x,27,0,x,27,24);
      neon.addColorStop(0,'#fffedbe0');
      neon.addColorStop(1,'#ffba4800');
      g.fillStyle = neon;
      g.fillRect(x-24,3,48,48);
    }
    for (let j=0;j<5;++j) {
      const shimmer = g.createLinearGradient(0,127,0,159);
      shimmer.addColorStop(0,'#fffedb00');
      shimmer.addColorStop(1,'#ffba4877');
      g.fillStyle = shimmer;
      g.fillRect(j*82+19,127,14,32);
    }
    for (const y of [50,89,133]) paint(0,y,384,1,'#badfff52');
    g.restore();
  }
  return texture(g);
}

// Each quadrant of each block stores the exterior light colour and current
// height of the building there. This is a tiny, live proxy for reflections,
// including on hardware where we can't afford a full environment capture.
export function districtGlass(rng: () => number, blocks: number, pitch: number) {
  const n = 2 * blocks;
  const data = new Uint8Array(n * n * 4);
  const district = new THREE.DataTexture(data, n, n);
  district.needsUpdate = true;
  const center = Math.floor(blocks / 2);
  const update = (bx: number, bz: number, q: number, color: THREE.Color, height: number) => {
    const i = (2 * bx + q % 2 + (2 * bz + (q >> 1)) * n) * 4;
    data[i] = color.r * 255;
    data[i+1] = color.g * 255;
    data[i+2] = color.b * 255;
    data[i+3] = Math.min(255, Math.round(height * .5));
    district.needsUpdate = true;
  };
  for (let q = 0; q < 4; ++q) update(center, center, q, new THREE.Color(0x72eaff), 268);

  // A shared brushed cladding tile, with standing seams, rain wash and rivets.
  const g = canvas(512, 512);
  g.fillStyle = '#bababa';
  g.fillRect(0,0,512,512);
  for (let x = 0; x < 512; x += 128) for (let y = 0; y < 512; y += 64) {
    const wash = g.createLinearGradient(x,y,x,y+64);
    wash.addColorStop(0, '#626262');
    wash.addColorStop(.12, '#dddddd');
    wash.addColorStop(.88, '#eeeeee');
    wash.addColorStop(1, '#bbbbbb');
    g.fillStyle = wash;
    g.globalAlpha = .57 + rng() * .43;
    g.fillRect(x,y,128,64);
    g.fillStyle = '#222222';
    g.fillRect(x,y,128,2);
    g.fillRect(x,y,1,64);
    g.fillStyle = '#ffffff';
    g.fillRect(x,y+2,128,1);
    g.fillRect(x+1,y,1,64);
    for (const a of [5,122]) for (const b of [7,58]) {
      g.fillStyle = '#eeeeee'; g.fillRect(x+a,y+b,2.5,2.5);
      g.fillStyle = '#4a4a4a'; g.fillRect(x+a,y+b,2,2);
    }
    for (let j=0; j<20; ++j) {
      g.fillStyle = '#18232b16';
      g.fillRect(x+128*rng(),y+2,rng()*4,rng()*42);
    }
  }
  g.globalAlpha = 1;
  for (let i=0; i<6000; ++i) {
    g.fillStyle = rng() < .5 ? '#33333324' : '#ffffff35';
    g.fillRect(rng()*512,rng()*512,1,1+rng()*10);
  }
  // A replacement block begins rising before its predecessor is disposed.
  // Guard each proxy slot so the old block cannot erase the new reflection.
  const owners: symbol[] = [];
  function claim(bx: number, bz: number) {
    const site = bx + blocks * bz;
    const owner = owners[site] = Symbol();
    return (q: number, color: THREE.Color, height: number) => {
      if (owners[site] === owner) update(bx,bz,q,color,height);
    };
  }
  return { district, pitch, panels: texture(g,false), display: displays(rng), skin: curtain(rng), claim };
}

// The mullions, weathering and glass mask are identical for every interior
// palette, so one atlas can serve the entire city.
function curtain(rng: () => number) {
  const g = canvas(width, height);
  // Packed curtain-wall map: red for material response, green for clear
  // glass, blue for variations in the reflected ray across different panes.
  g.fillStyle = '#190080';
  g.fillRect(0, 0, width, height);
  for (let r = 0; r < ROWS; ++r) {
    const office = rng() < .45;
    for (let c = 0; c < COLS; ++c) {
      const x = px * c, y = px * r;
      const pane = office ? 52 : 45;
      const bend = Math.floor(245*rng());
      g.fillStyle = '#680080'; g.fillRect(x, y + 56, px, 3);
      g.fillStyle = '#340080'; g.fillRect(x, y + 60, px, 3);
      const glass = g.createLinearGradient(x, y+3, x, y+3+pane);
      glass.addColorStop(0, 'rgb(25,190,'+bend+')');
      glass.addColorStop(.12, 'rgb(71,255,'+bend+')');
      glass.addColorStop(1, 'rgb(47,220,'+bend+')');
      g.fillStyle = glass; g.fillRect(x, y+3, px, pane);
      g.fillStyle = '#120080'; g.fillRect(x, y, 2, px);
      g.fillStyle = '#820080'; g.fillRect(x+2, y, 1, px);
      g.fillStyle = '#a80080'; g.fillRect(x, y+55, px, 1);
      g.fillStyle = '#340080'; g.fillRect(x+32,y+3,1,pane);
      g.fillRect(x+2,y+12,62,1);
      if (rng() < .18) {
        const n = 1 + Math.floor(5*rng());
        g.fillStyle = '#640880';
        for (let i=0;i<n;++i) g.fillRect(x+3,y+4+3*i,61,2);
      }
    }
  }
  return texture(g, false);
}

export function glazing(rng: () => number, hues: string[], lit: number, grid: ReturnType<typeof districtGlass>): THREE.MeshStandardMaterial {
  const rooms = canvas(width, height);
  rooms.fillStyle = '#050810';
  rooms.fillRect(0, 0, width, height);
  for (let r = 0; r < ROWS; ++r) {
    const suite = rng() < .07;
    const hue = hues[Math.floor(rng() * hues.length)];
    for (let c = 0; c < COLS; ++c) {
      const x = px * c, y = px * r;
      if (!suite && rng() >= lit) continue;

      const color = suite ? hue : hues[rng() < .55 ? 0 : Math.floor(rng() * hues.length)];
      const light = rooms.createLinearGradient(x, y, x, y + px);
      light.addColorStop(0, '#483849');
      light.addColorStop(.14, '#ffe9c8');
      light.addColorStop(.21, color);
      light.addColorStop(.56, color);
      light.addColorStop(.8, '#493848');
      light.addColorStop(1, '#091020');
      rooms.globalAlpha = (suite ? .62 : .32) + rng() * (suite ? .38 : .68);
      rooms.fillStyle = light;
      rooms.fillRect(x, y, px, px);
      rooms.fillStyle = '#ffffff';
      rooms.fillRect(x+12, y+6, 40, 2);
      // Cabinets against the back wall, a worktop, screens and chair backs.
      rooms.fillStyle = '#171526bf';
      rooms.fillRect(x + (rng()<.5 ? 0 : 52), y+14, 12, 43);
      rooms.fillRect(x, y+43, px, 4);
      for (let i=0;i<2;i++) {
        const a = x + 4 + i*27 + rng()*10, h = rng()*17;
        rooms.fillRect(a,y+42-h,13,h);
        rooms.fillRect(a+4,y+40,3,17);
        rooms.fillRect(a+9,y+40,11,17);
        if (rng()<.45) {
          rooms.fillStyle = '#a6ebffb0';
          rooms.fillRect(a+1,y+43-h,11,h*.7);
          rooms.fillStyle = '#171526bf';
        }
      }
      if (rng() < .35) {
        rooms.fillStyle = '#0e1122d5';
        rooms.fillRect(x,y,px,12+rng()*22);
      }
      rooms.globalAlpha = 1;
    }
  }
  const mat = new THREE.MeshStandardMaterial({
    map: grid.skin, emissiveMap: texture(rooms), emissive: 0xffffff, emissiveIntensity: 1.9,
    metalness: .46, roughness: .36, vertexColors: true,
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.district = { value: grid.district };
    shader.uniforms.display = { value: grid.display };
    shader.uniforms.pitch = { value: grid.pitch };
    shader.uniforms.panels = { value: grid.panels };
    shader.vertexShader = 'varying vec3 cladding;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      cladding = position;
    `);
    shader.fragmentShader = `
      varying vec3 cladding;
      uniform sampler2D district, panels, display;
      uniform float pitch;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      // UVs above 2 tile the glass. Solid polys have a single finish id.
      bool glass = vMapUv.x > 1.5;
      bool strip = vMapUv.x < -.5;
      bool lobby = vMapUv.x > .001 && vMapUv.x <= 1.;
      vec3 skin = texture2D(map, vMapUv, -.45).rgb;
      float glazing = glass ? skin.g : (lobby ? .82 : 0.);
      vec3 n = inverseTransformDirection(normalize(vNormal),viewMatrix);
      vec2 proj = abs(n.y) > .69 ? cladding.xz : vec2(dot(cladding.xz, vec2(n.z,-n.x)), cladding.y);
      float metal = texture2D(panels,proj/vec2(9.,10.)).r;
      diffuseColor.rgb *= glass ? vec3(.34,.47,.56)*skin.r :
        vec3(strip ? .5 : lobby ? .055 : metal*metal*1.44);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(.48+.25*(1.-metal),.25,glazing);
    `).replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance *= vColor.rgb;
      if (glass || lobby) {
        vec3 eye = inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        float angle = max(.01,dot(eye,n));
        float dist = length(vViewPosition);
        vec2 tile = vec2(${COLS}.,${ROWS}.);
        vec2 local = fract(vMapUv*tile);
        vec2 slope = vec2(dot(eye.xz,vec2(n.z,-n.x)),eye.y)/angle;
        // Stop the ray where it reaches the room walls. Fade parallax at
        // distance and keep the texture footprint independent of room edges.
        vec2 reach = mix(1.-local,local,step(vec2(0.),slope))/max(abs(slope),vec2(.001));
        float depth = min(.61,min(reach.x,reach.y));
        vec2 back = clamp(local-depth*slope, .024, .976);
        vec2 offset = (back-local)/tile*(1.-smoothstep(45.,135.,dist));
        float lod = clamp(log2(max(.1,max(length(dFdx(vMapUv)),length(dFdy(vMapUv)))*372.)),0.,6.);
        vec3 room = lobby ? texture2D(display,vMapUv,-.35).rgb*.80 : textureLod(emissiveMap,vMapUv+offset,lod).rgb;
        totalEmissiveRadiance *= room * glazing * (lobby ? 1. : mix(.62,1.,depth/.61)) * smoothstep(.01,.43,angle);

        // Trace to the opposite street front. The reflected window pattern
        // is a proxy, but it follows the actual district heights and colours.
        vec3 ray = reflect(-eye,n);
        ray.y += (skin.b-.5)*.028;
        vec2 axis = abs(n.x)>abs(n.z) ? vec2(sign(n.x),0.) : vec2(0.,sign(n.z));
        vec3 origin = cameraPosition - eye*dist;
        vec2 block = floor(origin.xz/pitch+.5)*pitch;
        float t = (pitch-28.-dot(axis,origin.xz-block))/max(.02,dot(axis,ray.xz));
        vec3 hit = origin + ray*t;
        vec2 place = hit.xz/pitch;
        vec4 opposite = texture2D(district, place/float(textureSize(district,0).x/2)+.5);
        vec2 extent = abs(fract(place+.5)-.5)*pitch;
        float edge = float(textureSize(district,0).x)*.25;
        float ceiling = opposite.a*510.;
        float side = max(max(extent.x,extent.y)-28.,max(-hit.y,hit.y-ceiling));
        float wall = (1.-smoothstep(-.6,.6,side))*step(.5,ceiling)*step(max(abs(place.x),abs(place.y)),edge);
        vec2 image = vec2(hit.x+hit.z,hit.y)/vec2(26.,56.);
        vec3 lit = textureLod(emissiveMap,image,clamp(lod+1.25,1.5,6.)).rgb;
        vec3 city = vec3(.009,.017,.033) + lit * (.53+.52*opposite.rgb);
        city += opposite.rgb*(1.-smoothstep(.2,.85,abs(hit.y-5.)))*.52;
        float grazing = 1.-angle;
        vec3 sky = vec3(.085,.152,.235)*smoothstep(-.09,.045,ray.y)*(1.-.77*smoothstep(.12,.62,ray.y));
        sky += vec3(.6,.24,.105)*pow(max(0.,dot(ray,normalize(vec3(-1.,.19,-.88)))),18.);
        totalEmissiveRadiance += mix(sky,city,wall) * glazing * (.35+.97*grazing*grazing);
      } else if (!strip) {
        totalEmissiveRadiance = vec3(0.);
      }
    `).replace('#include <opaque_fragment>', `
      // Street canyons rarely see direct sunlight, even when shadows are
      // disabled. Protect local light sources and give roofs the full sun.
      float opening = smoothstep(1.,92.,cladding.y);
      outgoingLight -= (1.-opening)*(.92*reflectedLight.directSpecular+.79*reflectedLight.directDiffuse);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

export type Plan = [x: number, z: number][];
export function footprint(x: number, z: number, w: number, d: number, bevel = 0): Plan {
  const a = w / 2, b = d / 2, c = Math.min(a, b) * bevel;
  if (!c) return [[x-a,z+b], [x+a,z+b], [x+a,z-b], [x-a,z-b]];
  return [[x-a+c,z+b], [x+a-c,z+b], [x+a,z+b-c], [x+a,z-b+c],
    [x+a-c,z-b], [x-a+c,z-b], [x-a,z-b+c], [x-a,z+b-c]];
}
export function disc(x: number, z: number, r: number, n = 16): Plan {
  return Array.from({ length: n }, (_, i) => {
    const a = i * Math.PI * 2 / n;
    return [x + r * Math.sin(a), z + r * Math.cos(a)];
  });
}

export const shadow = new THREE.Color(0x182230);
export const steel = new THREE.Color(0x586879);
export const plate = new THREE.Color(0x9aabb4);
export const copper = new THREE.Color(0xd87944);
export const beacon = new THREE.Color(0xff251a).multiplyScalar(3);
const white = new THREE.Color(0xffffff);
export type Finish = THREE.Color | 'glass';

export class Facade {
  private position: number[] = [];
  private color: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  private u: number;
  private v: number;
  constructor(rng: () => number) {
    this.u = 2 + Math.floor(rng() * COLS) / COLS;
    this.v = Math.floor(rng() * ROWS) / ROWS;
  }

  // Constant UVs select either the illuminated trim or the cladding finish.
  private vertex([x, z]: number[], y: number, tint: THREE.Color, brightness: number, u: number, v: number) {
    this.position.push(x, y, z);
    this.color.push(tint.r * brightness, tint.g * brightness, tint.b * brightness);
    this.uv.push(u, v);
  }

  prism(base: Plan, y: number, h: number, finish: Finish, light = false, roof = base) {
    const n = base.length, glass = finish === 'glass';
    const tint = glass ? white : finish;
    const u = light ? -1 : 0, v = 0;
    // Use whole panes, varying the atlas origin between setbacks and storeys.
    const start = this.v + (Math.round(y / 3.5) % ROWS) / ROWS;
    const v2 = start + Math.max(1, Math.round(h / 3.5)) / ROWS;
    let along = this.u;
    for (let i = 0; i < n; ++i) {
      const j = (i + 1) % n;
      const size = Math.hypot(base[i][0] - base[j][0], base[i][1] - base[j][1]);
      const end = along + Math.max(1, Math.round(size / 3.25)) / COLS;
      const k = this.position.length / 3;
      const low = light ? 1 : glass ? .48 : .53;
      this.vertex(base[i], y, tint, low, glass ? along : u, glass ? start : v);
      this.vertex(base[j], y, tint, low, glass ? end : u, glass ? start : v);
      this.vertex(roof[j], y+h, tint, 1, glass ? end : u, glass ? v2 : v);
      this.vertex(roof[i], y+h, tint, 1, glass ? along : u, glass ? v2 : v);
      this.index.push(k,k+1,k+2, k,k+2,k+3);
      along = end;
    }
    const cap = glass ? steel : finish;
    const k = this.position.length / 3;
    for (let i = 0; i < n; ++i) this.vertex(roof[i], y+h, cap, 1, u, v);
    for (let i = 0; i < n; ++i) this.vertex(base[i], y, cap, light ? 1 : .36, u, v);
    for (let i = 1; i < n-1; ++i) this.index.push(k,k+i,k+i+1, k+n,k+n+i+1,k+n+i);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish, light = false) {
    this.prism(footprint(x, z, w, d), y, h, finish, light);
  }

  display(from: Plan[number], to: Plan[number], y: number, h: number, id: number) {
    const k = this.position.length / 3;
    const v = 1 - id / DISPLAYS;
    this.vertex(from, y, white, .8, .01, v-.98/DISPLAYS);
    this.vertex(to, y, white, .8, .99, v-.98/DISPLAYS);
    this.vertex(to, y+h, white, 1, .99, v-.02/DISPLAYS);
    this.vertex(from, y+h, white, 1, .01, v-.02/DISPLAYS);
    this.index.push(k,k+1,k+2, k,k+2,k+3);
  }

  mesh(mat: THREE.Material): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, mat);
    body.castShadow = body.receiveShadow = true;
    return body;
  }
}
