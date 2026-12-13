// Each building is one indexed mesh. The repeating atlas carries the glazing, two tiny
// constant swatches carry the painted steel and the luminous signs/strips.
import * as THREE from 'three';

const COLS = 8, ROWS = 16;
const px = 36, width = COLS * px, height = ROWS * px;

export function glazing(rng: () => number, hues: string[], lit: number): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#050710';
  g.fillRect(0, 0, width, height);
  for (let r = 0; r < ROWS; ++r) {
    const suite = rng() < .08;
    const office = rng() < .45;
    const hue = hues[Math.floor(rng() * hues.length)];
    const pane = office ? 24 : 19;
    for (let c = 0; c < COLS; ++c) {
      const x = px * c, y = px * r;
      const on = suite || rng() < lit;
      if (!on) continue;
      const color = suite ? hue : hues[rng() < .7 ? 0 : Math.floor(rng() * hues.length)];
      const light = g.createLinearGradient(0, y + 4, 0, y + pane + 4);
      light.addColorStop(0, '#fff5e7');
      light.addColorStop(.12, color);
      light.addColorStop(.65, color);
      light.addColorStop(1, '#241c29');
      g.globalAlpha = .41 + rng() * .59;
      g.fillStyle = light;
      g.fillRect(x + 2, y + 4, 33, pane);
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(3,7,17,.9)';
      g.fillRect(x + 12, y + 4, 1, pane);
      g.fillRect(x + 24, y + 4, 1, pane);
      // A dropped blind or a light partially obscured by a desk or room divider.
      if (rng() < .45) g.fillRect(x + 2, y + 4, 33, rng() * 12);
      for (let n = 0; n < 3; ++n) {
        const h = rng() * 10;
        g.fillRect(x + 3 + rng() * 21, y + pane + 4 - h, 2 + rng() * 8, h);
      }
    }
  }

  const texture = (source: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(source);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  const lights = canvas.cloneNode() as HTMLCanvasElement;
  const glow = lights.getContext('2d')!;
  glow.drawImage(canvas, 0, 0);
  glow.fillStyle = 'white';
  glow.fillRect(0, 0, 3, 3);
  glow.fillStyle = 'black';
  glow.fillRect(4, 0, 3, 3);

  g.globalCompositeOperation = 'lighten';
  for (let r = 0; r < ROWS; ++r) {
    const y = r * px;
    const reflection = g.createLinearGradient(0, y+3, 0, y+30);
    reflection.addColorStop(0, '#182533');
    reflection.addColorStop(.55, '#455965');
    reflection.addColorStop(1, '#303c4f');
    g.fillStyle = reflection;
    g.fillRect(0, y + 3, width, 27);
    g.fillStyle = '#485465';
    g.fillRect(0, y + 30, width, 2);
    g.fillStyle = '#748089';
    g.fillRect(0, y + 30, width, 1);
    for (let x = 0; x < width; x += px) {
      g.fillStyle = '#738091';
      g.fillRect(x, y, 1, px);
      g.fillStyle = '#4f6575';
      g.fillRect(x + 12, y + 3, 1, 26);
      g.fillRect(x + 24, y + 3, 1, 26);
      g.fillStyle = '#303543';
      g.fillRect(x + 1, y + 33, 33, 2);
    }
  }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'white';
  g.fillRect(0, 0, 7, 3);
  const mat = new THREE.MeshStandardMaterial({
    map: texture(canvas), emissiveMap: texture(lights), emissive: 0xffffff, emissiveIntensity: 1.9,
    metalness: .46, roughness: .36, vertexColors: true,
  });
  // Tint the emissive swatch with vertex colors exactly as Three tints diffuse.
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;');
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
    this.u = Math.floor(rng() * COLS) / COLS;
    this.v = Math.floor(rng() * ROWS) / ROWS;
  }

  // Sample the same pixel on all four corners of a painted polygon. Avoid texture
  // bleeding at a distance because the derivatives (and mip level) are zero.
  private vertex([x, z]: number[], y: number, tint: THREE.Color, brightness: number, u: number, v: number) {
    this.position.push(x, y, z);
    this.color.push(tint.r * brightness, tint.g * brightness, tint.b * brightness);
    this.uv.push(u, v);
  }

  prism(base: Plan, y: number, h: number, finish: Finish, light = false, roof = base) {
    const n = base.length, glass = finish === 'glass';
    const tint = glass ? white : finish;
    const u = (light ? 1.5 : 5.5) / width, v = 1 - 1.5 / height;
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
