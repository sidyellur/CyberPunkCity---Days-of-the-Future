// The Architect's vocabulary. Plans are in metres, y measures height above pavement.
import * as THREE from 'three';
import { Facade, Plan, footprint, disc, shadow, steel, plate, copper, beacon } from './facade';
import type { BlockStyle } from './city';

export interface Section { w: number; d: number; cx: number; cz: number; y0: number; h: number }
const amber = new THREE.Color(0xffb570).multiplyScalar(1.8);
const ice = new THREE.Color(0x88efff).multiplyScalar(1.8);
const shale = new THREE.Color(0x354153);
const leaf = new THREE.Color(0x307758);

function utilityRoof(f: Facade, s: Section, rng: () => number, district: BlockStyle['district']) {
  const { w, d, cx: x, cz: z } = s;
  let top = s.y0 + s.h;
  const r = Math.min(w, d) / 2;
  // Raised parapet around a darker roof membrane, with photovoltaic skirts
  // on either side of the mechanical plant.
  f.prism(footprint(x,z,w*.95,d*.95,.28), top, .12, shale);
  top += .12;
  if (r > 7) {
    for (const side of [-1, 1]) {
      f.box(x, top, z+side*d*.37, w*.51, .24, d*.17, shadow);
      for (let j = -1; j <= 1; ++j) {
        f.box(x+j*w*.16, top+.24, z+side*d*.37, w*.14, .11, d*.14, steel);
      }
    }
  }
  if (district === 'industry') {
    // Paired insulated flues with a service gallery below the rim.
    for (const side of [-1, 1]) {
      const a = x + side * w * .21;
      const h = r * 1.8 + 7;
      const column = (radius: number) => disc(a, z, radius, 10);
      f.prism(column(r * .37), top, h, steel, false, column(r * .26));
      f.prism(column(r * .31), top + h * .83, h * .12, copper);
      f.prism(column(r * .43), top + h * .79, .5, shadow);
      f.prism(column(r * .34), top + h, .45, plate);
      f.prism(column(r * .26), top + h + .45, .09, shadow);
      f.box(a, top + h + .5, z + r * .28, .5, .5, .5, beacon, true);
    }
    return top + r * 1.8 + 8;
  }
  if (district === 'farms' || district === 'defence') {
    // Raised greenhouse skylights and sensor bubbles share a segmented dome.
    const R = r * .74;
    f.prism(disc(x, z, R), top, 1.25, steel);
    top += 1.25;
    const green = district === 'farms';
    const glass = new THREE.Color(0x205d44);
    const pearl = new THREE.Color(0xb2c6c7);
    for (let j = 0; j < 4; ++j) {
      const a = j * Math.PI / 8, b = a + Math.PI / 8;
      const dome = (t: number) => disc(x, z, R * Math.max(.002, Math.cos(t)), 12);
      const y = top + R * Math.sin(a), h = R * (Math.sin(b) - Math.sin(a));
      f.prism(dome(a), y, h, green ? glass : pearl, green, dome(b));
      if (green) {
        // The uppermost sash carries a narrow skylight. Steel meridians run
        // across each segment so the profile reads as a glass greenhouse.
        const arch = (t: number, phi: number) => footprint(x+R*Math.cos(t)*Math.sin(phi),
          z+R*Math.cos(t)*Math.cos(phi), .31,.31);
        for (let i = 0; i < 6; ++i) {
          const phi = i * Math.PI/3;
          f.prism(arch(a,phi),y,h,steel,false,arch(b,phi));
        }
      }
    }
    if (green) {
      f.prism(disc(x,z,.16*R,8),top+.98*R,.37,steel);
      f.prism(disc(x,z,.11*R,8),top+.98*R+.37,.28,ice,true);
    }
    return top + R + (green ? .65 : 0);
  }
  // Mechanical plant, recessed stair access, ventilation fins, navigation lights.
  const h = 1 + Math.min(3.5, r * .35);
  f.box(x, top, z, w * .51, h, d * .4, shale);
  f.box(x, top+h, z, w * .53, .4, d * .42, steel);
  for (let i = -1; i <= 1; ++i) {
    f.box(x + w * .16 * i, top+h+.4, z, w * .11, 1, d * .29, plate);
    f.box(x + w * .16 * i, top+h+1.4, z, w * .09, .09, d * .24, shadow);
  }
  top += h + 1.5;
  if (district === 'research' || rng() < .46) {
    const mast = (district === 'research' ? 14 : 4) + rng() * 15;
    f.box(x, top, z, 1.2, mast * .34, 1.2, steel);
    f.box(x, top, z, .42, mast, .42, plate);
    f.box(x, top + mast, z, .85, .85, .85, beacon, true);
    top += mast + .85;
  }
  return top;
}

export function tower(f: Facade, sections: Section[], rng: () => number, accent: THREE.Color, district: BlockStyle['district']) {
  const base = sections[0], last = sections[sections.length - 1];
  const light = accent.clone().multiplyScalar(1.9);
  const farm = district === 'farms', housing = district === 'housing';
  const defence = district === 'defence', factory = district === 'industry';
  const research = district === 'research', shop = district === 'commerce';
  const bevel = research ? .58 : defence ? .4 : shop ? .29 : factory ? 0 : .09;
  const trim = defence ? shale : factory ? copper : rng() < .35 ? plate : steel;
  for (const s of sections) {
    const { w, d, cx: x, cz: z, y0: y, h } = s;
    const plan = (extra: number) => footprint(x, z, w + extra, d + extra, bevel);
    const eave = Math.min(1.35, h * .14);
    f.prism(plan(0), y, h - eave, 'glass');
    f.prism(plan(1.3), y + h - eave, eave, trim);
    if (s !== last) f.prism(plan(.15), y + h, .11, shale);
    if (s === last || farm || shop) {
      f.prism(plan(1.55), y + h - eave, eave * .31, light, true);
    }
    // Split long elevations with fins angled towards the sunset.
    if (Math.max(w,d) > 38 && !factory) {
      for (const k of [-.33,-.11,.11,.33]) {
        for (const side of [-1,1]) {
          if (w > 38) f.box(x + w*k, y, z + side*d/2, .41, h-eave, 1.3, steel);
          if (d > 38) f.box(x + side*w/2, y, z + d*k, 1.3, h-eave, .41, steel);
        }
      }
    }
    // Solid service cores and projecting mullions break up glass on long elevations.
    for (const side of [-1, 1]) {
      const off = (research ? .14 : .27) * side;
      const coreWidth = Math.min(5, w * .17);
      f.box(x + off*w, y, z + side*d*.48, coreWidth, h, d*.07 + .8, trim);
      f.box(x + side*w*.48, y, z - off*d, w*.07 + .8, h, Math.min(4, d*.14), shale);
      if (research || shop || defence) {
        f.box(x+off*w, y+h*.12, z + side*(d*.515+.45), .56, h*.8, .32, light, true);
        f.box(x+side*(w*.515+.45), y+h*.08, z - off*d, .32, h*.6, .59, light, true);
      }
      if (factory || defence) {
        // Flared piers and loading gates, with orange safety paint.
        for (const k of [-.26, .26]) {
          const foot = footprint(x+side*w*.48, z+k*d, w*.12, d*.07);
          const head = footprint(x+side*w*.42, z+k*d, w*.14, d*.07);
          f.prism(foot, y, h*.94, steel, false, head);
        }
      }
    }
    if (farm || housing) {
      const tiers = Math.min(10, Math.floor(h / (farm ? 5 : 8)));
      for (let k = 1; k < tiers; ++k) {
        const t = y + h * k/tiers;
        if (t < 7) continue;
        f.prism(plan(1.8), t, .45, steel);
        if (farm || rng() < .42) {
          f.prism(plan(1.6), t+.45, .85, leaf);
          f.prism(plan(1.9), t-.21, .21, farm ? light : amber, true);
        }
      }
    } else if (research && h > 25) {
      // Cantilevered observatory.
      f.prism(plan(4), y+h*.62, 1.2, plate);
      f.prism(plan(3.3), y+h*.62+1.2, 3.5, 'glass');
      f.prism(plan(4), y+h*.62+4.7, .6, light, true);
    }
  }
  const { cx: x, cz: z, w, d } = base;
  // Recessed doors, luminous awnings and the broad pedestrian podium.
  const low = Math.min(5.8, base.h*.8);
  f.prism(footprint(x,z,w+2,d+2,bevel), .05, .48, steel);
  f.prism(footprint(x,z,w+2.8,d+2.8,bevel), low, .67, shale);
  f.prism(footprint(x,z,w+2.95,d+2.95,bevel), low-.3, .3, factory ? amber : light, true);
  for (const side of [-1, 1]) {
    f.box(x,.53,z+side*d/2, 5,low*.82,1, shadow);
    // Twin supports carry each canopy. The landings project towards the
    // sidewalk so a person at ground level can pick out the entrances.
    for (const k of [-1,1]) {
      f.box(x+k*2.65,.48,z+side*(d/2+.87), .45,low-.48,.55, plate);
      f.box(x+side*(w/2+.87),.48,z+k*2.65, .55,low-.48,.45, plate);
    }
    f.box(x,.05,z+side*(d/2+.8), 6.5,.24,2.18, plate);
    f.box(x+side*(w/2+.8),.05,z, 2.18,.24,6.5, plate);
    f.box(x,.54,z+side*(d/2+.51), 3.8,low*.72,.05, 'glass');
    f.box(x,low*.73,z+side*(d/2+.52), 4,.18,.12, amber, true);
    f.box(x+side*w/2,.53,z, 1,low*.82,5, shadow);
    f.box(x+side*(w/2+.51),.54,z, .05,low*.72,3.8, 'glass');
    f.box(x+side*(w/2+.52),low*.73,z, .12,.18,4, amber, true);
  }
  return utilityRoof(f, last, rng, district);
}

export function reactor(f: Facade, h: number) {
  const base = footprint(0, 0, 55, 55, .35);
  f.prism(base, 0, 5, 'glass');
  f.prism(footprint(0,0,56,56,.35), 5, .6, amber, true);
  f.prism(base, 5.6, 2.4, steel);
  const drum = (r: number) => disc(0,0,r,24);
  f.prism(drum(20), 8, h-8, 'glass', false, drum(16));
  for (let i = 0; i < 12; ++i) {
    const a = i * Math.PI / 6;
    const pillar = (r: number) => footprint(Math.sin(a)*r, Math.cos(a)*r, 4, 4, .23);
    f.prism(pillar(22), 8, h-8, plate, false, pillar(16.5));
    f.prism(pillar(22), h*.5, 1.1, ice, true);
    f.prism(pillar(22), 8, h*.5-8, steel);
    f.prism(pillar(22), h*.5+1.1, 2.5, copper);
  }
  f.prism(drum(21), h, 1.3, steel);
  f.prism(drum(19.5), h+1.3, 1.8, ice, true);
  f.prism(drum(21), h+3.1, 2.4, plate);
  f.prism(drum(18.5), h+5.5, .2, shadow);
  f.prism(drum(13.5), h+5.7, .45, ice, true);
  f.prism(drum(12), h+6.15, .4, shale);
  f.prism(drum(6), h+6.55, 1, 'glass');
  f.prism(drum(4.5), h+7.55, .1, ice, true);
  return h + 7.65;
}

// The Nexus. Two opposing ribs peel apart above the observation deck. Every exposed
// level spans both ribs so that the central light well reads even in silhouette.
export function nexus(f: Facade) {
  const core = (r: number) => footprint(0,0,r,r,.54);
  const bone = new THREE.Color(0xd5d8d5);
  const signal = new THREE.Color(0x10dfff).multiplyScalar(2.3);
  f.prism(core(52), 0, 1, steel);
  f.prism(core(49), 1, 11, 'glass');
  f.prism(core(52), 12, .7, amber, true);
  f.prism(core(53), 12.7, 3.3, plate, false, core(49));
  f.prism(core(42), 16, 45, 'glass', false, core(31));
  f.prism(core(31), 61, 80, 'glass', false, core(29));
  f.prism(core(29), 141, 63, 'glass', false, core(20));
  for (const [y, w] of [[33,41],[61,33],[64,33],[96,31],[139,30],[143,30],[182,26]]) {
    f.prism(core(w+2), y, 2, shale);
    f.prism(core(w+2.1), y + 1.6, .51, y === 61 || y === 139 ? signal : amber, true);
  }
  for (const side of [-1,1]) {
    for (const k of [-1,1]) {
      f.box(side*20.1, 1, k*11.7, 4.4, 20, 4, steel);
      f.box(k*11.7, 1, side*20.1, 4, 20, 4.4, steel);
    }
    const corner = (r: number, w: number, d: number): Plan => footprint(
      r * side, r * side, w,d,.38);
    f.prism(corner(16,15,15), 1, 65, plate, false, corner(10,10,10));
    f.prism(corner(10,10,10), 66, 78, steel, false, corner(9,9,9));
    f.prism(corner(9,9,9), 144, 60, plate, false, corner(6,8,8));
    // A luminous service spine behind staggered armour plates. Derive the
    // outside edge from each rib so that strips don't sink inside the steel.
    const spine = [[4,21.45],[66,14.05],[144,12.65],[204,9.25]];
    for (let k = 1; k < spine.length; ++k) {
      const [y,r] = spine[k-1], [t,v] = spine[k];
      f.prism(corner(r,3,3),y,t-y,shale,false,corner(v,3,3));
      f.prism(corner(r+1,1.21,1.21),y,t-y,signal,true,corner(v+1,1.21,1.21));
      for (let h = 0; h < t-y-1.2; h += 3.6) {
        const radius = r + (v-r)*h/(t-y);
        f.prism(corner(radius,3.94,3.94),y+h,1.14,steel);
        if (h % 18 < 1) f.prism(corner(radius,4.02,4.02),y+h,.24,amber,true);
      }
    }
  }
  for (let i = 0; i < 20; ++i) {
    const a = i*Math.PI/10;
    const brace = (r: number) => footprint(r*Math.sin(a), r*Math.cos(a), .92, .92);
    f.prism(brace(12.2), 204, 8, steel, false, brace(20));
    f.prism(brace(19), 213, 5.4, plate);
  }
  f.prism(disc(0,0,12), 204, 8, shale, false, disc(0,0,20));
  f.prism(disc(0,0,20), 212, 1.4, signal, true);
  f.prism(disc(0,0,19), 213.4, 5, 'glass');
  f.prism(disc(0,0,20), 218.4, 1.5, plate);
  f.prism(disc(0,0,18), 219.9, .6, amber, true);
  f.prism(disc(0,0,15), 220.5, 2.5, steel);
  f.prism(disc(0,0,10), 223, 1, ice, true);

  // Upper crown and exoskeleton, expressed in a 45-degree local frame.
  for (const side of [-1,1]) {
    const rib = (r: number, w: number, d: number, t = 0): Plan =>
      footprint(r,t,w,d,.28).map(([x,z]) => [(x+z)*side*Math.SQRT1_2, (z-x)*side*Math.SQRT1_2]);
    // y, radius, thickness, depth
    const levels = [[1,21,15,20], [40,21,12,16], [101,17,9,17], [163,19,11,19],
      [204,17,10,13], [232,17,7,10], [250,14,5,6], [268,11,2,3]];
    for (let i = 1; i < levels.length; ++i) {
      const [y,r,w,d] = levels[i-1], [y2,r2,w2,d2] = levels[i];
      const h = y2-y;
      f.prism(rib(r,w,d), y, h, i < 6 ? steel : plate, false, rib(r2,w2,d2));
      for (const edge of [-1,1]) {
        const panel = (a: number, b: number, c: number) => rib(a,b*.59,c*.22,edge*c*.46);
        const seam = (a: number, b: number, c: number) => rib(a-b*.16,b*.13,1,edge*c*.56);
        f.prism(panel(r,w,d), y, h-.5, bone, false, panel(r2,w2,d2));
        f.prism(seam(r,w,d), y, h-.5, signal, true, seam(r2,w2,d2));
      }
      f.prism(rib(r+w*.47,1,d*.53),y,h,shale,false,rib(r2+w2*.47,1,d2*.53));
      if (i >= 5) f.prism(rib(r-w*.5,1,d*.7), y,h,ice,true,rib(r2-w2*.5,1,d2*.7));
      for (let j = 0; j < h - 2; j += 5) {
        const a = r + (r2-r) * j/h, b = w + (w2-w) * j/h, c = d + (d2-d) * j/h;
        f.prism(rib(a+b*.5,1,c*.5), y+j, .43, j%15 ? steel : amber, !(j%15));
        if (j % 15 === 0) {
          f.prism(rib(a,b*.95,c*1.24),y+j,.75,shale);
          f.prism(rib(a,b*.94,c*1.23),y+j+.75,.46,copper);
        }
      }
    }
    f.prism(rib(11,1,1),268,2,beacon,true);
  }
  return 270;
}
