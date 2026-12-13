// Citizen life is cosmetic. Geometry is instanced, and only street cameras pay
// for detailing the wayfinding posts or articulating individual commuters.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { trafficClock } from './streets';
import { BLOCKS, EXTENT, ORIGIN, PITCH, Shared, mulberry } from './city';

const ink = 0x131a26, glass = 0x263b52, metal = 0x74818c, ice = 0xa5ecff, red = 0xff2315;
const paint = -1;
const tau = Math.PI * 2;
const walkerCap = 192;

// Each model has a single material. Paint picks up the instance colour, while
// emissive lenses and exposed metal retain their own colours.
class Model {
  pieces: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, x: number, y: number, z: number, tint: number, emit = 0) {
    const c = new THREE.Color(tint === paint ? 0xffffff : tint);
    const size = g.attributes.position.count;
    const colors = new Float32Array(size * 3);
    const surfaces = new Float32Array(size * 3);
    for (let i = 0; i < size; i++) {
      colors.set([c.r, c.g, c.b], i * 3);
      surfaces.set([tint === paint ? 1 : 0, emit, tint === glass ? 1 : 0], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('surface', new THREE.BufferAttribute(surfaces, 3));
    this.pieces.push(g.translate(x, y, z));
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, emit = 0) {
    this.add(new THREE.BoxGeometry(w, h, d), x, y, z, tint, emit);
  }
  // Taper and sweep a box at the roof to form sloping windows and bodywork.
  shell(y: number, z: number, w: number, h: number, d: number, taper: number, sweep: number, tint: number) {
    const g = new THREE.BoxGeometry(w, h, d);
    const v = g.attributes.position;
    for (let i = 0; i < v.count; i++) {
      if (v.getY(i) > 0) v.setXYZ(i, v.getX(i) * 0.88, v.getY(i), v.getZ(i) * taper + sweep);
    }
    g.computeVertexNormals();
    this.add(g, 0, y, z, tint);
  }
  finish() {
    return mergeGeometries(this.pieces);
  }
}

function paintMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.28 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 surface; varying vec4 vLamp;\n' + shader.vertexShader.replace(
      '#include <color_vertex>', `
        #include <color_vertex>
        vColor.rgb = mix(color, vColor.rgb, surface.x);
        vLamp = vec4(surface.y * vColor.rgb, surface.z);
      `,
    );
    shader.fragmentShader = 'varying vec4 vLamp;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vLamp.rgb;
        // Cool reflected shop fronts and warm sky between the high rises.
        // Approximate in reflection space so the lights sweep over the
        // windscreen as it turns, without a per-vehicle environment probe.
        vec3 viewDir = normalize(vViewPosition);
        float grazing = 1. - clamp(dot(viewDir,normal),0.,1.);
        if (vLamp.w > 0.) {
          vec3 r = inverseTransformDirection(reflect(-viewDir,normal), viewMatrix);
          float u = atan(r.x,r.z) * 6.;
          float tower = fract(sin(floor(u)*39.83)*7948.47);
          float sky = smoothstep(tower*.46+.13,tower*.46+.14,r.y);
          float floors = smoothstep(.74,.83,fract(r.y*31.));
          float glass = smoothstep(.2,.3,fract(u*6.));
          vec3 skyline = vec3(.018,.033,.052)+floors*glass*vec3(.05,.083,.107);
          vec3 tint = mix(vec3(.36,.201,.116),vec3(.054,.096,.14),smoothstep(.19,.94,r.y));
          totalEmissiveRadiance += mix(skyline,tint,sky) * (.54+.65*grazing);
        } else if (roughness > .6) {
          // Diffuse light spilling from street displays onto wet fabric.
          totalEmissiveRadiance += diffuseColor.rgb * vec3(.072,.108,.16)
            + vec3(.056,.083,.102)*grazing*grazing;
        }
      `,
    );
  };
  return mat;
}

// Elliptical stations (height, half width, half depth, optional displacement)
// give windscreens a continuous curvature and coats a softer, tailored outline.
type Station = [number, number, number, number?];
function loft(shape: Station[], sides = 10, exponent = 1) {
  const g = new THREE.CylinderGeometry(1, 1, 1, sides, shape.length - 1);
  const v = g.attributes.position;
  const curve = (n: number) => Math.sign(n) * Math.abs(n) ** exponent;
  for (let i = 0; i < v.count; i++) {
    const [y, w, d, z = 0] = shape[Math.round((v.getY(i) + .5) * (shape.length - 1))];
    v.setXYZ(i, curve(v.getX(i)) * w, y, curve(v.getZ(i)) * d + z);
  }
  g.computeVertexNormals();
  return g;
}

// A simplified body and two light bars suffice above the rooftops.
function distantCar() {
  const m = new Model();
  m.shell(.51, 0, 1.92, .66, 4.48, 1.02, 0, paint);
  m.shell(1.07, -.18, 1.74, .51, 3.42, .49, -.16, glass);
  m.box(0, 1.33, -.34, 1.54, .05, 1.74, paint);
  m.box(0, .69, -2.29, 1.72, .082, .045, red, 4);
  for (const side of [-1, 1]) m.box(side * .64, .65, 2.31, .41, .085, .03, ice, 5);
  return m.finish();
}

// Three different roof lines share the same floorpan. Model forward is +Z.
function automobile(kind: 'express' | 'cab' | 'courier') {
  const m = new Model();
  const cab = kind === 'cab', van = kind === 'courier';
  const roof = van ? 2.03 : cab ? 1.62 : 1.31;
  const cowl = van ? .97 : cab ? .88 : .81;
  const front = van ? 1.45 : cab ? .88 : .47;
  const rear = van ? -2.05 : cab ? -1.61 : -1.08;
  const rubber = 0x090c13, trim = 0x3e4956;
  // Beltline, shoulder and hood. Asymmetric corner radii avoid square ends.
  m.add(loft([
    [.19,.88,2.13], [.28,.955,2.26], [.45,.98,2.31],
    [cowl - .16,.995,2.3], [cowl - .045,.964,2.24,-.03],
    [cowl,.887,1.96,-.15], [cowl+.013,.75,1.51,-.2],
  ], 24, .36), 0, 0, 0, paint);
  const roofZ = (front + rear) / 2, roofD = (front - rear) / 2;
  m.add(loft([
    [cowl-.05,.919,van ? 2.09 : 1.79,-.17],
    [roof-.09,.816,roofD+.11,roofZ], [roof,.763,roofD,roofZ],
  ], 20, .34), 0, 0, 0, glass);
  m.add(loft([[roof-.044,.811,roofD+.064],[roof+.01,.75,roofD],[roof+.028,.54,roofD*.85]],16,.42),0,0,roofZ,paint);
  // Glazing gasket and a pair of wipers resting at the base of the screen.
  const screen = (van ? 2.09 : 1.79) - .17;
  const slope = (screen-front-.11)/(roof-cowl-.04);
  const bottom = screen-.055*slope;
  m.box(0,cowl+.013,bottom,1.32,.034,.073,ink);
  for (const side of [-1,1]) {
    m.add(new THREE.BoxGeometry(.571,.016,.022).rotateZ(.039).rotateX(-Math.atan(slope)),side*.315,cowl+.045,bottom-.032*slope,ink);
    m.add(new THREE.BoxGeometry(.265,.019,.022).rotateZ(-.095).rotateX(-Math.atan(slope)),side*.315-.096,cowl+.03,bottom-.014*slope,trim);
  }
  if (cab) {
    m.box(0, roof+.054, 0, .68, .082, .18, ink);
    m.box(0, roof+.13, 0, .54, .112, .148, 0xffb721, 1.8);
    for (let i = -2; i <= 2; i++) m.box(i*.072, roof+.13, 0, .038, .06, .15, ink);
  }
  if (van) {
    m.add(loft([[.91,.937,1.176],[roof-.05,.838,1.15],[roof,.772,1.01]],16,.28),0,0,-1.0,paint);
    m.box(0, roof+.076, -.83, .92, .16, 1.41, trim);
    for (let i=0; i<6; i++) m.box(0,roof+.17,-1.18+i*.15,.78,.035,.09,ink);
  }
  // Air dam, number plates, lower valance and the layered optical elements.
  m.add(loft([[.147,.902,2.23], [.24,.953,2.29], [.29,.957,2.291]], 16, .37), 0, 0, 0, rubber);
  m.box(0,.331,2.267,1.45,.206,.082,ink);
  for (let j = 0; j < 4; j++) m.box(0,.275+j*.041,2.316,1.19,.011,.014,trim);
  m.box(0,.348,-2.26,1.52,.18,.133,ink);
  m.box(0,.36,-2.336,.46,.11,.018,0xe5b876,.23);
  m.box(0,.623,2.301,1.25,.142,.055,ink);
  m.box(0,.626,2.331,1.13,.015,.009,ice,.85);
  m.box(0,.66,-2.302,1.43,.14,.04,rubber);
  m.box(0,.69,-2.33,1.43,.024,.021,red,2.1);
  for (const side of [-1, 1]) {
    const lamp = (x:number, y:number, z:number, w:number, h:number, tint:number, light=0) =>
      m.add(new THREE.BoxGeometry(w,h,.043).rotateY(.36 * side * Math.sign(z)),side*x,y,z,tint,light);
    lamp(.705,.623,2.229,.486,.159,rubber);
    lamp(.705,.674,2.268,.408,.017,ice,2.4);
    for(let j=0; j<4; j++) lamp(.561+j*.072,.608,2.325-j*.026,.043,.044,ice,4.1);
    lamp(.91,.613,2.165,.033,.119,0xff8215,2);
    lamp(.72,.668,-2.23,.356,.143,ink);
    lamp(.718,.69,-2.25,.351,.04,red,3);
    lamp(.792,.644,-2.23,.195,.023,red,2);
    m.box(side*.966,.331,0,.04,.046,2.48,trim);
    m.box(side*.982,.407,0,.026,.011,2.42,ice,.37);
    m.box(side*.966,cowl-.081,-.12,.048,.039,.192,trim);
    m.box(side*.979,cowl-.079,-.12,.039,.026,.168,metal);
    m.box(side*.915,cowl,-.09,.034,.02,van ? 3.41 : 2.675,trim);
    m.box(side*.809,roof-.055,roofZ,.032,.027,2*roofD,trim);
    m.box(side*.993,.515,-.23,.008,.318,.012,trim);
    const tilt = .109 / (roof-cowl);
    m.add(new THREE.BoxGeometry(.047,roof-cowl,.092).rotateZ(tilt*side),side*.866,(roof+cowl)*.5,-.23,ink);
    m.add(new THREE.BoxGeometry(.026,roof-cowl+.012,.045).rotateZ(tilt*side),side*.893,(roof+cowl)*.5,-.188,metal);
    m.box(side*.982,cowl+.051,1.014,.225,.049,.102,ink);
    m.add(new THREE.SphereGeometry(.148,8,5).scale(1,.36,.62),side*1.052,cowl+.105,1.005,paint);
    m.box(side*1.056,cowl+.105,.937,.194,.055,.021,trim);
    if (van) {
      m.add(new THREE.BoxGeometry(.04,.53,1.43).rotateZ(tilt*side),side*.909,1.337,-1.12,trim);
      for (let j=0; j<3; j++) {
        m.add(new THREE.BoxGeometry(.04,.28,.09).rotateX(.61).rotateZ(tilt*side),side*.932,1.338,-1.04+.185*j,ice,1.1);
      }
    }
    // Deep recessed rims with a tyre shoulder, bright trim and a centre cap.
    for (const z of [-1.45, 1.45]) {
      const wheel = (x:number, radius:number, width:number, tint:number, detail=16) =>
        m.add(new THREE.CylinderGeometry(radius,radius,width,detail).rotateZ(Math.PI/2),side*x,.361,z,tint);
      wheel(.949,.409,.111,ink);
      wheel(.952,.36,.172,rubber,24);
      wheel(1.04,.254,.014,metal);
      wheel(1.05,.229,.017,ink);
      wheel(1.063,.077,.022,metal,8);
      wheel(1.077,.036,.011,rubber,8);
      m.add(new THREE.TorusGeometry(.395,.023,5,15,Math.PI).rotateY(Math.PI/2),side*1.01,.36,z,trim);
      for (let k=0; k<6; k++) {
        const a = tau * k / 6;
        m.add(new THREE.BoxGeometry(.017,.186,.052).translate(0,.148,0).rotateX(a),side*1.062,.361,z,trim);
      }
    }
  }
  return m.finish();
}

// The commuter service rides the same open corridors as road traffic, with a
// separate flight level for each direction of travel.
function skyBus() {
  const m = new Model();
  m.shell(-0.65, 0, 3.55, 1.35, 18.9, 1.03, 0.19, paint);
  m.shell(0.72, -0.33, 3.15, 1.43, 18, 0.76, -1.24, glass);
  m.box(0, 1.48, -1.57, 2.86, 0.17, 13.72, paint);
  m.box(0, 1.72, -2, 1.78, 0.34, 7, ink);
  for (let i = 0; i < 12; i++) m.box(0, 1.91, -5 + i * 0.55, 1.6, 0.08, 0.15, metal);
  m.box(0, 1.61, 3.53, 1.84, 0.1, 0.78, metal);
  m.box(0, -0.9, 9.7, 2.96, 0.34, 0.19, ink);
  m.box(0, -0.31, -9.56, 3, 0.13, 0.12, red, 3);
  m.box(0, -1.46, 0, 2.67, 0.3, 16, ink);
  m.box(0, -0.36, 9.88, 2.58, 0.12, 0.18, ice, 3);
  for (const side of [-1, 1]) {
    m.box(side * 1.73, -0.66, 0, 0.18, 0.14, 16.6, ice, 2.3);
    for (let j = 0; j < 10; j++) {
      m.box(side * 1.51, 0.64, -7.74 + 1.27 * j, 0.15, 0.93, 1.13, j % 4 ? 0xffcf8f : 0xf2e3bc, j % 3 ? 1 : 0.32);
    }
    m.box(side * 1.5, 1.36, -1.56, 0.16, 0.13, 13.67, ink);
    m.box(side * 1.71, -0.17, -1.55, 0.12, 0.075, 13.64, metal);
    for (let i = 0; i < 8; i++) m.box(side * 1.73, -0.96, -3 + i * 0.72, 0.18, 0.34, 0.18, ink);
    for (const z of [-7, 5.5]) {
      m.box(side * 2, -0.73, z, 0.92, 0.96, 4.54, ink);
      m.box(side * 2, -0.12, z, 1, 0.29, 4.35, metal);
      m.box(side * 2, -0.68, z - 2.3, 0.78, 0.36, 0.14, ice, 4.5);
      m.box(side * 2.47, -0.53, z, 0.11, 0.15, 1.84, red, 2);
      for (const d of [-1.68, 1.68]) m.box(side * 2, -0.66, z + d, 1.07, 1.12, 0.31, metal);
      m.box(side * 2, -0.7, z + 2.24, 0.67, 0.21, 0.12, glass);
    }
  }
  return m.finish();
}

function observer() {
  const m = new Model();
  m.box(0, 0, 0, 1.05, 0.58, 1.5, ink);
  m.box(0, 0.33, 0, 1.2, 0.14, 1.39, metal);
  m.box(0, 0.04, 0.78, 0.86, 0.13, 0.1, red, 3);
  for (const side of [-1, 1]) {
    m.box(side * 0.97, 0.05, 0, 0.94, 0.16, 0.43, metal);
    m.add(new THREE.CylinderGeometry(0.6, 0.46, 0.38, 12), side * 1.37, 0.16, 0, ink);
    m.add(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 12), side * 1.37, -0.05, 0, red, 2);
  }
  return m.finish();
}

// Clothing, hair and luggage are merged into one mesh per outfit. All share
// the same skeleton, with instanced limbs posed independently on each step.
function commuter(style: number) {
  const m = new Model();
  const hood = style === 0, scarf = style === 1, pack = style === 2;
  const skin = [0xbc7555, 0x955842, 0xeab994, 0xbc8465][style];
  const hair = [ink, 0x251920, 0x573232, 0x504749][style];
  const trim = [metal, 0xc57345, 0xffb52f, 0xbab5a6][style];
  const waist = scarf ? .157 : .189;
  // The overlapping folds sit above the waist band and the hip joint.
  m.add(loft([
    [hood ? .726 : pack ? .891 : .817,.228,.157,-.021],
    [.935,.203,.144,-.007], [1.025,.198,.14], [1.049,.211,.147],
    [1.07,.199,.141],[1.09,.205,.147], [1.175,waist,.13],
    [1.326,.216,.153], [1.417,.223,.122], [1.48,.143,.1], [1.51,.095,.074],
  ],12),0,0,0,paint);
  m.add(loft([[.826,.139,.104],[.914,.162,.117],[.988,.154,.113]]),0,0,0,ink);
  m.box(0,1.229,.144,.016,.458,.014,ink);
  m.box(.006,1.343,.157,.009,.128,.01,metal);
  m.box(.103,1.336,.138,.077,.041,.014,ink);
  m.box(.111,1.346,.147,.045,.009,.009,ice,.85);
  // Neck, jaw, cheeks, nose ridge, eyes, ears and brows. With a high collar
  // the features remain readable even in the rain and in passing reflections.
  m.add(new THREE.CylinderGeometry(.061,.074,.16,8),0,1.51,.007,skin);
  m.add(loft([
    [1.51,.045,.05,.057], [1.534,.073,.087,.031], [1.598,.093,.102,.019],
    [1.646,.101,.109,.019], [1.714,.092,.094,.014], [1.749,.065,.062,.009],
  ],12),0,0,0,skin);
  m.add(new THREE.SphereGeometry(.016,7,5).scale(.8,1.73,1).rotateX(-.27),0,1.607,.12,skin);
  m.add(new THREE.SphereGeometry(.023,8,5).scale(1,.143,.244),0,1.558,.12,0x814332);
  m.add(new THREE.SphereGeometry(.018,8,4).scale(1,.186,.227),0,1.553,.119,0x9f5c51);
  for (const side of [-1,1]) {
    m.add(new THREE.SphereGeometry(.022,6,4).scale(.51,1.33,.82),side*.093,1.602,.008,skin);
    m.add(new THREE.SphereGeometry(.016,8,4).scale(.99,.313,.371).rotateY(side*.41),side*.038,1.621,.119,0xbcaf9e);
    m.add(new THREE.SphereGeometry(.0055,6,4),side*.037,1.62,.124,0x251b1e);
    m.add(new THREE.SphereGeometry(.017,6,4).scale(1.02,.097,.161).rotateY(side*.41),side*.038,1.624,.125,0x301c18);
    m.add(new THREE.SphereGeometry(.021,8,4).scale(1,.135,.178).rotateY(side*.41).rotateZ(side*.12),side*.041,1.641,.12,hair);
    m.add(new THREE.BoxGeometry(.02,.144,.023).rotateZ(-side*.55),side*.139,1.01,.109,ink);
    m.add(new THREE.SphereGeometry(.077,8,5).scale(1,1.1,1.02),side*.202,1.369,0,paint);
    if (pack || scarf) {
      m.add(new THREE.BoxGeometry(.054,.37,.044).rotateX(.11),side*.149,1.305,.106,ink);
      m.add(new THREE.BoxGeometry(.025,.182,.024).rotateX(.11),side*.148,1.355,.131,trim,.22);
    }
  }
  if (hood) {
    m.add(loft([[1.384,.188,.158],[1.467,.174,.201],[1.587,.137,.18],[1.717,.134,.163],[1.788,.082,.087],[1.802,.032,.049]]),0,0,-.047,paint);
    m.add(new THREE.SphereGeometry(.147,10,7).scale(.845,1.062,.53),0,1.61,.06,ink);
    m.add(new THREE.CylinderGeometry(.142,.138,.063,12,1,true,-1.25,2.5),0,1.621,.018,glass);
    m.add(new THREE.CylinderGeometry(.144,.145,.008,12,1,true,-1.12,2.24),0,1.625,.022,ice,1);
    m.add(loft([[1.402,.195,.186],[1.537,.14,.151]]),0,0,.012,ink);
    m.add(loft([[1.53,.146,.157],[1.548,.144,.153]]),0,0,.012,trim);
    m.box(0,1.155,-.143,.177,.033,.017,trim,.15);
  } else {
    m.add(new THREE.SphereGeometry(.129,14,9,0,tau,0,1.994).scale(.937,1.285,1.163).rotateX(-.631),0,1.628,.003,hair);
    if (scarf) {
      m.add(new THREE.SphereGeometry(.086,10,6),0,1.752,-.116,hair);
      m.add(new THREE.CylinderGeometry(.058,.061,.035,8).rotateX(-.53),0,1.72,-.093,trim);
      m.add(new THREE.SphereGeometry(.138,10,6).scale(.794,1,.703),0,1.593,-.069,hair);
      for (let j=0; j<3; j++) {
        m.add(new THREE.TorusGeometry(.132,.037,6,12).rotateX(Math.PI/2-.117*j).rotateZ(.08),0,1.431+j*.041,.017,trim);
      }
      m.add(new THREE.BoxGeometry(.101,.309,.043).rotateZ(.25),.067,1.325,.148,trim);
    } else if (pack) {
      // A courier's filter and headset are part of the same wearable.
      m.add(loft([[1.492,.045,.058,.043], [1.563,.097,.113,.032], [1.598,.097,.101,.041]],12),0,0,0,ink);
      for (const side of [-1,1]) {
        m.add(new THREE.BoxGeometry(.031,.009,.013).rotateY(side*.41),side*.042,1.568,.136,metal);
        m.add(new THREE.BoxGeometry(.028,.006,.013).rotateY(side*.41),side*.042,1.555,.132,metal);
      }
      m.add(new THREE.SphereGeometry(.086,8,5).scale(1,.54,.823).rotateZ(-.43),-.039,1.71,.078,hair);
      m.add(new THREE.TorusGeometry(.1,.014,6,12,Math.PI).scale(1.13,1.45,1),0,1.64,.006,ink);
      for (const side of [-1,1]) {
        m.add(new THREE.CylinderGeometry(.055,.055,.043,10).rotateZ(Math.PI/2),.112*side,1.61,.006,ink);
        m.add(new THREE.CylinderGeometry(.033,.033,.045,10).rotateZ(Math.PI/2),.113*side,1.61,.006,trim,.59);
      }
    } else {
      m.add(new THREE.SphereGeometry(.109,10,6).scale(.94,.48,.827).rotateZ(.36),-.006,1.718,.061,hair);
      m.add(loft([[1.42,.175,.133],[1.495,.128,.102],[1.535,.129,.109]]),0,0,0,ink);
      m.add(new THREE.BoxGeometry(.059,.54,.031).rotateZ(-.69),0,1.223,.132,ink);
      m.add(loft([[-.117,.125,.061],[.092,.131,.064],[.121,.119,.055]],10,.47),-.103,.961,.168,0x603e32);
      m.box(-.1,.981,.231,.182,.02,.007,ink);
    }
    if (pack || scarf) {
      m.add(loft([[.938,.131,.079],[.977,.172,.105],[1.292,.178,.104],[1.387,.141,.076]],12,.53),0,0,-.183,ink);
      m.add(loft([[1,.129,.042],[1.199,.143,.052],[1.215,.139,.041]],12,.54),0,0,-.279,paint);
      m.box(0,1.304,-.284,.22,.016,.012,trim,.28);
      m.box(.079,1.119,-.331,.054,.021,.009,ice,.67);
    }
  }
  return m.finish();
}

function limbs() {
  const shoulder = new Model(), wrist = new Model(), leg = new Model(), boot = new Model();
  shoulder.add(loft([[-.324,.052,.053],[-.289,.066,.071],[-.203,.068,.073],[-.163,.062,.07],[-.07,.08,.085],[.019,.079,.081],[.068,.046,.045]],8),0,0,0,paint);
  shoulder.add(new THREE.CylinderGeometry(.075,.074,.035,8),0,-.129,0,ink);
  shoulder.add(new THREE.CylinderGeometry(.075,.075,.009,8),0,-.117,0,ice,.28);
  wrist.add(loft([[-.263,.048,.046],[-.217,.055,.059],[-.191,.052,.057],[-.169,.063,.064],[-.156,.058,.061],[-.079,.064,.062],[-.026,.064,.064],[.026,.055,.054]],8),0,0,0,paint);
  wrist.add(new THREE.CylinderGeometry(.057,.05,.053,8),0,-.257,0,ink);
  wrist.add(new THREE.SphereGeometry(.054,7,5).scale(.79,1.373,.95),0,-.32,.006,ink);
  leg.add(loft([[-.452,.057,.062],[-.41,.073,.073],[-.331,.067,.082],[-.134,.096,.114],[.038,.084,.115]],8),0,0,0,paint);
  boot.add(loft([[-.427,.053,.076],[-.352,.064,.067],[-.313,.059,.06],[-.279,.067,.064],[-.133,.072,.079,-.018],[-.045,.066,.074],[.016,.076,.076]],8),0,0,0,paint);
  boot.add(new THREE.CylinderGeometry(.079,.071,.163,8),0,-.335,0,ink);
  boot.add(new THREE.CylinderGeometry(.078,.078,.014,8),0,-.279,0,metal);
  boot.add(loft([[-.485,.072,.139],[-.452,.078,.146],[-.412,.07,.126,-.009],[-.384,.06,.081,-.041]],10,.69),0,0,.052,ink);
  boot.add(loft([[-.492,.074,.142],[-.474,.076,.145]],10,.68),0,0,.052,0x4e505b);
  return { shoulder: shoulder.finish(), wrist: wrist.finish(), leg: leg.finish(), boot: boot.finish() };
}

function parasol() {
  const m = new Model();
  // The pole runs through the gripping hand, tilted slightly back over the face.
  m.add(new THREE.CylinderGeometry(.009,.009,1.236,6).rotateX(-.211).rotateZ(.121),.163,1.671,.193,metal);
  m.add(new THREE.CylinderGeometry(.022,.019,.182,6).rotateX(-.211).rotateZ(.121),.222,1.167,.303,ink);
  m.add(new THREE.CylinderGeometry(.018,.018,.117,6),.091,2.25,.076,ink);
  // Scalloped fabric with stitched seams between the ribs. The underside
  // has its own dark lining so the canopy reads from below and from above.
  const domed = (lining: boolean) => {
    const g = new THREE.SphereGeometry(.712,40,5,0,tau,0,Math.PI/2);
    const v = g.attributes.position;
    for (let i=0; i<v.count; i++) {
      const spread = (i % 41) % 4;
      const edge = Math.sin(spread * Math.PI/4);
      const ring = Math.floor(i/41) / 5;
      const scallop = (lining ? .99 : 1) - .062 * edge * ring * ring;
      const depth = .3 * (1-(v.getY(i)/.712)**1.32);
      v.setXYZ(i,v.getX(i)*scallop, -depth+edge*.035*ring - (lining ? .011 : 0), v.getZ(i)*scallop);
    }
    if (lining) g.scale(-1,1,1);
    g.computeVertexNormals();
    return g;
  };
  m.add(domed(false),.091,2.244,.076,paint,.097);
  m.add(domed(true),.091,2.244,.076,0x1f2631);
  for (let i=0; i<10; i++) {
    const a = i*tau/10;
    const rib = new THREE.CylinderGeometry(.006,.006,.756,5).rotateX(-1.126).translate(0,-.15,.348).rotateY(a);
    m.add(rib,.091,2.22,.076,metal);
    m.add(new THREE.SphereGeometry(.014,5,3),.091+.712*Math.sin(a),1.944,.076+.712*Math.cos(a),ice,.56);
  }
  return m.finish();
}

function placard() {
  const m = new Model();
  m.box(0.22, 1.58, 0.32, 0.034, 1.48, 0.035, metal);
  m.box(0.22, 2.32, 0.32, 1.13, 0.66, 0.046, ink);
  m.box(0.22, 2.32, 0.32, 1.06, 0.59, 0.056, red, 0.98);
  for (const side of [-1, 1]) {
    m.add(new THREE.BoxGeometry(0.1, 0.56, 0.072).rotateZ(0.76 * side), 0.22, 2.32, 0.32, 0xffffff, 1);
  }
  return m.finish();
}

function wayfinder() {
  const m = new Model();
  m.box(0, 0.085, 0, 1.45, 0.17, 0.49, ink);
  m.box(0, 1.4, 0, 1.14, 2.72, 0.27, metal);
  m.box(0, 1.74, 0, 1.21, 2.18, 0.36, ink);
  m.box(0, 2.87, 0, 1.37, 0.06, 0.54, paint, 2);
  // A backlit schematic of the local rail line, readable from either side.
  m.box(0, 1.78, 0, 1.07, 1.85, 0.37, glass, 0.6);
  m.box(0, 2.47, 0, 0.93, 0.19, 0.39, paint, 1.2);
  m.box(-0.28, 1.64, 0, 0.034, 1.11, 0.39, paint, 1.4);
  for (let i = 0; i < 5; i++) {
    m.box(-0.28, 1.11 + i * 0.26, 0, 0.095, 0.095, 0.4, 0xf1f7ff, 1.4);
    m.box(0.11, 1.11 + i * 0.26, 0, i % 2 ? 0.45 : 0.33, 0.038, 0.39, 0xd1dcf0, 1);
  }
  return m.finish();
}

// A single ground decal for the tyre contact shadow and both pairs of lights.
function lightPools() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 384;
  const g = canvas.getContext('2d')!;
  g.translate(64, 140);
  g.scale(20, 20);
  function pool(x: number, z: number, w: number, d: number, color: string) {
    g.save();
    g.translate(x, z);
    g.scale(w, d);
    const p = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    p.addColorStop(0, color);
    p.addColorStop(1, 'transparent');
    g.fillStyle = p;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  pool(0, 0, 1.63, 3.6, '#000000');
  for (const x of [-0.73, 0.73]) {
    pool(x, -2.52, 0.76, 2.85, '#ff2218ab');
    pool(x, 4.02, 1.25, 6.8, '#bfe7ff8f');
    pool(x, 2.76, 0.6, 2.55, '#ffffffb0');
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

const colors = (values: number[]) => values.map(c => new THREE.Color(c));
const enamel = colors([0xaac6d1, 0xe6e6df, 0xc9d9dd, 0x334357, 0xfe9c28, 0xaf4333, 0x355c6f, 0x4a434f]);
const fabric = colors([0x6c7184, 0xbe5535, 0x333b57, 0x145975, 0xe3ac22, 0x344153, 0x975789, 0x607f7f]);
const denim = colors([0x222537,0x393944,0x453f43,0x27394c,0x4a534f]);
const canopy = colors([0x8c294d,0xe6a133,0x1e4a50,0xb0c6cd,0x282f49,0xb0232b,0x145a80]);
const routes = colors([ice, 0xffb455, 0x76d6bd]);
const striker = new THREE.Color(0xff5125);
const white = new THREE.Color(0xffffff);

// All travel times are integer multiples of the time to cover one block.
// Cars cross the island, returning via the far bank where there are bridges,
// or braking and making a semicircular U-turn before the quay elsewhere.
function route(line: number, lane: number, eastWest: boolean) {
  const positiveBridge = Math.abs(line) === 3.5 * PITCH;
  const negativeBridge = positiveBridge && !(eastWest && line < 0);
  const plus = (BLOCKS + (negativeBridge ? 3 : 0) + (positiveBridge ? 3 : 1)) * PITCH;
  const minus = (BLOCKS + (positiveBridge ? 3 : 0) + (negativeBridge ? 3 : 1)) * PITCH;
  const travel = plus + minus;
  return { line, lane, eastWest, positiveBridge, negativeBridge, plus, travel };
}

function follow(r: ReturnType<typeof route>, distance: number, pos: THREE.Vector2, forward: THREE.Vector2) {
  const d = distance % r.travel;
  const outward = d < r.plus;
  const dir = outward ? 1 : -1;
  const startBridge = outward ? r.negativeBridge : r.positiveBridge;
  const endBridge = outward ? r.positiveBridge : r.negativeBridge;
  let along = d - (outward ? 0 : r.plus) - (startBridge ? 3 * PITCH : 0) + ORIGIN;
  let angle = 0;
  if (!endBridge && along > EXTENT / 2) {
    const straight = 8;
    const length = 2 * straight + Math.PI * r.lane;
    const t = (along - EXTENT / 2) / PITCH;
    // Smoothly brake to the apex, accelerating back to cruise speed on exit.
    const slow = (PITCH - length) / 4;
    const arc = (length - slow) * t + slow * (1 + (2 * t - 1) ** 5) / 2;
    angle = THREE.MathUtils.clamp((arc - straight) / r.lane, 0, Math.PI);
    along = EXTENT / 2 + Math.min(arc, straight, length - arc) + r.lane * Math.sin(angle);
  }
  const side = r.eastWest ? dir : -dir;
  const cross = r.line + side * Math.cos(angle) * r.lane;
  pos.set(dir * along, cross);
  forward.set(dir * Math.cos(angle), -side * Math.sin(angle));
  if (!r.eastWest) {
    pos.set(pos.y, pos.x);
    forward.set(forward.y, forward.x);
  }
}

export function createLife(scene: THREE.Scene, shared: Shared, reduced: boolean) {
  const rng = mulberry(0x740a);
  const root = new THREE.Group();
  root.name = 'Street life';
  scene.add(root);

  const painted = paintMaterial();
  const cloth = paintMaterial();
  cloth.roughness = .74;
  cloth.metalness = .023;
  const batches: THREE.InstancedMesh[] = [];
  function batch(name: string, g: THREE.BufferGeometry, count: number, mat: THREE.Material = painted) {
    const mesh = new THREE.InstancedMesh(g, mat, count);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    batches.push(mesh);
    root.add(mesh);
    return mesh;
  }
  function put(mesh: THREE.InstancedMesh, transform: THREE.Matrix4, tint = white) {
    if (mesh.material === painted || mesh.material === cloth) mesh.setColorAt(mesh.count, tint);
    mesh.setMatrixAt(mesh.count++, transform);
  }

  const vehicle = new THREE.Vector2(), heading = new THREE.Vector2();
  const traffic: {
    route: ReturnType<typeof route>; offset: number; threshold: number; color: THREE.Color; scale: number; model: number;
  }[] = [];
  for (let road = 0; road <= BLOCKS; road++) {
    for (const lane of [2, 5.5]) {
      for (const eastWest of [false, true]) {
        const path = route(ORIGIN + road * PITCH, lane, eastWest);
        for (let j = 0; j < path.travel / PITCH; j++) {
          traffic.push({
            route: path, model: (road + j + (eastWest ? 3 : 0)) % 7,
            // Both axes run a green wave. Half a block of separation and
            // bounded jitter let the two flows cross without collisions.
            offset: (j + (eastWest ? 0.62 : 0.12)) * PITCH + (rng() - 0.5) * 15,
            threshold: rng() * (Math.abs(path.line) < 64 ? 0.4 : path.positiveBridge ? 0.7 : 1),
            color: enamel[Math.floor(rng() * enamel.length)], scale: 0.91 + rng() * 0.18,
          });
        }
      }
    }
  }
  const cars = [
    batch('Express', automobile('express'), traffic.length),
    batch('Taxi', automobile('cab'), traffic.length),
    batch('Parcel carrier', automobile('courier'), traffic.length),
  ];
  const distant = batch('Distant traffic', distantCar(), traffic.length);
  const pools = batch('Reflected headlights', new THREE.PlaneGeometry(6.4, 19.2).rotateX(-Math.PI / 2).translate(0, 0.038, 2.6), traffic.length, lightPools());
  const bus = batch('Aerial commuter service', skyBus(), 16);
  const drone = batch('Civic observers', observer(), 24);
  const cone = batch('Survey lights', new THREE.CylinderGeometry(0.18, 4, 11, 16, 1, true).translate(0, -5.5, 0), 24,
    new THREE.MeshBasicMaterial({ color: 0xff4121, transparent: true, opacity: 0.115, depthWrite: false, blending: THREE.AdditiveBlending }));
  const g = limbs();
  const torsos = [0,1,2,3].map(i => batch('Coat ' + i, commuter(i), walkerCap, cloth));
  const arms = batch('Sleeves', g.shoulder, walkerCap * 2, cloth);
  const wrists = batch('Gloves', g.wrist, walkerCap * 2, cloth);
  const legs = batch('Trousers', g.leg, walkerCap * 2, cloth);
  const boots = batch('Boots', g.boot, walkerCap * 2, cloth);
  const umbrellas = batch('Umbrellas', parasol(), walkerCap);
  const silhouettes = new Model(), canopies = new Model();
  silhouettes.add(new THREE.CylinderGeometry(.223,.167,.65,6),0,1.174,0,paint);
  silhouettes.add(new THREE.SphereGeometry(.131,6,4).scale(1,1.23,1),0,1.609,0,ink);
  for (const side of [-1,1]) {
    silhouettes.add(new THREE.CylinderGeometry(.082,.058,.89,5),side*.098,.457,0,ink);
  }
  const crowd = batch('Distant pedestrians',silhouettes.finish(),walkerCap,cloth);
  canopies.add(new THREE.CylinderGeometry(.333,.685,.234,10),.091,2.067,.076,paint);
  const farRain = batch('Distant umbrellas',canopies.finish(),walkerCap);
  const shadows = batch('Contact shadows', new THREE.PlaneGeometry(1.1, 1.6).rotateX(-Math.PI / 2), walkerCap,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.78, depthWrite: false, map: shared.sprite }));
  const pickets = batch('Walkout', placard(), 20);
  const stops = batch('Wayfinding', wayfinder(), BLOCKS * BLOCKS * 2);

  const lightsGeo = new THREE.BufferGeometry();
  const points = new THREE.BufferAttribute(new Float32Array((traffic.length * 4 + 100) * 3), 3);
  const hues = new THREE.BufferAttribute(new Float32Array(points.array.length), 3);
  lightsGeo.setAttribute('position', points);
  lightsGeo.setAttribute('color', hues);
  const lights = new THREE.Points(lightsGeo, new THREE.PointsMaterial({
    vertexColors: true, size: 6, blending: THREE.AdditiveBlending, depthWrite: false,
    transparent: true, map: shared.sprite, toneMapped: false,
  }));
  lights.frustumCulled = false;
  root.add(lights);
  let n = 0;
  function halo(x: number, y: number, z: number, warm: boolean, intensity: number) {
    points.setXYZ(n, x, y, z);
    if (warm) hues.setXYZ(n, 1.55 * intensity, 0.045 * intensity, 0.009 * intensity);
    else hues.setXYZ(n, 0.59 * intensity, 0.94 * intensity, 1.15 * intensity);
    n++;
  }

  const pose = new THREE.Object3D();
  function place(x: number, y: number, z: number, angle: number, size = 1) {
    pose.position.set(x, y, z);
    pose.rotation.set(0, angle, 0);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    return pose.matrix;
  }
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), bounds = new THREE.Sphere();
  const seen = (x: number, y: number, z: number, r: number) => {
    bounds.center.set(x, y, z);
    bounds.radius = r;
    return frustum.intersectsSphere(bounds);
  };
  const world = new THREE.Matrix4(), joint = new THREE.Matrix4();
  // Screen-space camera clipping is particularly conspicuous when an
  // umbrella crosses between a third-person camera and its subject.
  const cameraGround = new THREE.Vector2();
  function walker(x: number, z: number, heading: number, phase: number, index: number, rain: boolean, rally: boolean, near: boolean, idle = false) {
    if (shadows.count >= walkerCap || !seen(x, 1, z, 2.5)) return;
    // Leave a little personal space on the sidewalk. Avoid the camera as well
    // when an umbrella could otherwise sweep through the follow view.
    const player = scene.userData.walkPosition;
    if (player) {
      const sideX = Math.cos(heading), sideZ = -Math.sin(heading);
      const dx = x-player.x, dz = z-player.z;
      const side = dx*sideX + dz*sideZ;
      const shift = (1 - THREE.MathUtils.smoothstep(Math.abs(dx*sideZ-dz*sideX), .6, 3.9))
        * Math.max(0, (rain ? 1.17 : .9) - Math.abs(side)) * Math.sign(side || 1);
      x += shift * sideX;
      z += shift * sideZ;
      const boomX = cameraGround.x - player.x, boomZ = cameraGround.y - player.z;
      const k = THREE.MathUtils.clamp((dx*boomX + dz*boomZ) / Math.max(.01,boomX*boomX + boomZ*boomZ), 0, 1);
      if (k > .05 && (x-player.x-k*boomX)**2 + (z-player.z-k*boomZ)**2 < (rain ? .55 : .2)) return;
    }
    const id = Math.imul(index + 13, 0x9e3779b1) >>> 0;
    const coat = rally && index % 3 !== 1 ? striker : fabric[(id >>> 11) % fabric.length];
    const pants = denim[(id >>> 7) % denim.length];
    const open = rain && !rally && id % 5 < 2;
    const sign = rally && index % 3 === 0;
    const height = .916 + (id % 13) * .012;
    const still = idle || rally;
    world.copy(place(x, .092, z, heading, height));
    put(shadows, world);
    if (!near) {
      put(crowd, world, coat);
      if (open) put(farRain,world,canopy[(id >>> 3) % canopy.length]);
      if (sign) put(pickets,world);
      return;
    }
    const cycle = still ? 0 : Math.cos(phase);
    const dip = still ? .009 : .059 * cycle * cycle;
    world.elements[13] -= dip * height;
    put(torsos[id >>> 30],world,coat);
    if (open) put(umbrellas, world, canopy[(id >>> 3) % canopy.length]);
    if (sign) put(pickets, world);
    for (const side of [-1, 1]) {
      // Solve a two-link leg from hip to ankle. The supporting shoe stays
      // on the pavement while its partner lifts and swings through.
      const dz = (still ? .063 : cycle * .32) * side;
      const lift = still ? 0 : Math.max(0, -Math.sin(phase)*side) ** 2 * .13;
      const drop = .839 - dip - lift;
      const bend = Math.acos(Math.min(1,Math.hypot(drop,dz)/.84));
      const angle = Math.atan2(-dz,drop);
      const thigh = angle-bend;
      joint.makeRotationX(thigh).setPosition(side*.093,.911,0).premultiply(world);
      put(legs, joint, pants);
      joint.makeRotationX(angle+bend).setPosition(side*.093,.911-.42*Math.cos(thigh),-.42*Math.sin(thigh)).premultiply(world);
      put(boots,joint,pants);
      const grip = (open || sign) && side === 1;
      const shoulder = grip ? .072 : (idle ? -.09 : .14+cycle*side*.34);
      const elbow = grip ? -1.768 : shoulder - (idle ? 1.187 : .32);
      joint.makeRotationX(shoulder).setPosition(side*.216,1.365,0).premultiply(world);
      put(arms,joint,coat);
      joint.makeRotationX(elbow).setPosition(side*.216,1.365-.29*Math.cos(shoulder),-.29*Math.sin(shoulder)).premultiply(world);
      put(wrists,joint,coat);
    }
  }

  function footTraffic(t: number, camera: THREE.Camera, density: number, strike: boolean, rain: boolean, glow: boolean) {
    const { x, y, z } = camera.position;
    if (y > 140) return;
    cameraGround.set(x,z);
    const radius = glow ? 112 : 78;
    const close = glow ? 40 : 30;
    for (let i = 0; i < BLOCKS * BLOCKS; i++) {
      const cx = ORIGIN + (i % BLOCKS + 0.5) * PITCH;
      const cz = ORIGIN + (Math.floor(i / BLOCKS) + 0.5) * PITCH;
      if (Math.abs(cx - x) > radius + 34 || Math.abs(cz - z) > radius + 34) continue;
      for (const side of [-1, 1]) {
        if (seen(cx + side * 33.36, 1.5, cz + side * 14, 2)) {
          put(stops, place(cx + side * 33.36, 0.08, cz + side * 14, side * Math.PI / 2), routes[i % routes.length]);
        }
      }
      const hub = Math.max(Math.abs(cx),Math.abs(cz)) <= PITCH;
      const pace = Math.ceil((hub ? 12 : 3) + density * 22);
      // Passengers compare the service board while others walk around them.
      if (hub && !strike) {
        for (const side of [-1,1]) {
          const px = cx + side * 32.13, pz = cz + side * 14.21;
          const d2 = (px - x)**2 + (pz - z)**2 + y*y;
          if (d2 < radius*radius) {
            walker(px, pz, side*Math.PI/2 + .18 + .14*Math.sin(t*.7+i),0,4208 + i*11 + side,rain,false,d2 < close*close,true);
          }
        }
      }
      for (let j = 0; j < pace; j++) {
        // Pedestrians circulate on the sidewalk of their own block. The two
        // directions have separate tracks and slightly different strides.
        const index = i * 37 + j;
        const dir = index % 2 ? 1 : -1;
        // Keep the same stride within each file, so walkers never overtake
        // through one another. Different blocks keep independent rhythms.
        const half = 32.077 + dir * .604;
        const distance = t * (1.19 + ((i + dir*3 + 5) % 5) * .078);
        const progress = (4 + ((distance * dir / (half * 2) + index * 1.52786) % 4)) % 4;
        const edge = Math.floor(progress);
        const u = (progress - edge - 0.5) * half * 2;
        const detour = hub && !strike && edge % 2 === 1 ? 1-THREE.MathUtils.smoothstep(Math.abs(u-14.21),.6,3.7) : 0;
        const path = half + .071*Math.sin(distance*.532 + index) + dir*detour*.43;
        const px = cx + (edge === 0 ? u : edge === 1 ? path : edge === 2 ? -u : -path);
        const pz = cz + (edge === 0 ? -path : edge === 1 ? u : edge === 2 ? path : -u);
        const d2 = (px - x) ** 2 + (pz - z) ** 2 + y * y;
        if (d2 > radius * radius) continue;
        const corner = THREE.MathUtils.smoothstep(Math.abs(u), half-1.6, half);
        const turn = (dir-edge)*Math.PI/2 - Math.sign(u)*corner*Math.PI/4;
        walker(px, pz, turn, distance * 4.9 + index, index, rain, false, d2 < close*close);
      }
    }
    if (strike) {
      // A walkout leaves the streets quieter and the central plaza crowded.
      for (let i = 0; i < 52; i++) {
        const a = Math.floor(i / 13) * tau / 4 + ((i % 13) - 6) * 0.045;
        const r = 28.75 + Math.sin(i * 1.83) * 1.6;
        const turn = Math.sin(i * 8.47 + t * 0.93) * 0.28;
        walker(Math.sin(a) * r, Math.cos(a) * r, a + Math.PI + turn, 0, i, rain, true, x*x + z*z < 75*75);
      }
    }
  }

  return {
    update(clock: number, camera: THREE.Camera, citizens: number, oversight: number, strike: boolean, glow: boolean, rain: boolean) {
      const t = reduced ? 0 : clock;
      trafficClock.set(shared, t);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const mesh of batches) mesh.count = 0;
      n = 0;
      const density = Math.min(1, 0.065 + Math.sqrt(citizens / 2600) * 0.81) * (strike ? 0.46 : 1);
      const headway = density * (glow ? 0.58 : 0.35);
      const eye = camera.position;
      for (const car of traffic) {
        const downtown = Math.abs(car.route.line) < PITCH;
        if (car.threshold > headway + (downtown ? .094 : 0)) continue;
        follow(car.route, car.offset + t * 13, vehicle, heading);
        const player = scene.userData.walkPosition;
        if (player) {
          // Bend the driving line and wheel heading around a pedestrian.
          // Keep the timing of the synchronized intersections intact.
          const px = player.x - vehicle.x, pz = player.z - vehicle.y;
          const side = px*heading.y - pz*heading.x;
          const ahead = px*heading.x + pz*heading.y;
          if (Math.abs(side) < 1.94 && Math.abs(ahead) < 22) {
            const sway = side - Math.sign(side || 1) * 1.94;
            const u = THREE.MathUtils.clamp((Math.abs(ahead)-3) / 19, 0, 1);
            const bend = sway*(1-u*u*(3-2*u));
            vehicle.x += heading.y*bend;
            vehicle.y -= heading.x*bend;
            const turn = sway*Math.sign(ahead)*6*u*(1-u) / 19;
            heading.set(heading.x + heading.y*turn, heading.y - heading.x*turn).normalize();
          }
        }
        const x = vehicle.x, z = vehicle.y, dx = heading.x, dz = heading.y;
        if (!seen(x, 1, z, 14)) continue;
        if (player && (eye.x-x)**2+(eye.z-z)**2 < 2.9**2 && eye.y < 2.2) continue;
        const d2 = (x - eye.x) ** 2 + eye.y ** 2 + (z - eye.z) ** 2;
        const angle = Math.atan2(dx, dz);
        const matrix = place(x, 0, z, angle, car.scale);
        const model = car.model < 4 ? 0 : car.model < 6 ? 1 : 2;
        const detail = d2 < (glow ? 81 : 56) ** 2;
        if (glow || d2 < 420 ** 2) put(detail ? cars[model] : distant, matrix, car.color);
        if (glow || d2 < 140 ** 2) put(pools, matrix);
        const brightness = Math.min(1.6, d2 / 21000 + 0.16);
        const tip = 2.4 * car.scale;
        if (detail) {
          for (const side of [-1,1]) {
            const h = side * .68 * car.scale;
            halo(x + dx*tip + dz*h, .641*car.scale, z + dz*tip - dx*h, false, .114);
            halo(x - dx*tip + dz*h, .677*car.scale, z - dz*tip - dx*h, true, .107);
          }
        } else {
          halo(x + dx * tip, 0.75, z + dz * tip, false, brightness);
          halo(x - dx * tip, 0.75, z - dz * tip, true, brightness);
        }
      }
      // The express crosses the downtown roofline. Other services weave
      // between towers, above the open road corridors.
      const service = Math.floor((glow ? 5 : 4) + density * (glow ? 11 : 5));
      for (let i = 0; i < service; i++) {
        const axis = i % 2;
        const dir = i % 4 < 2 ? 1 : -1;
        const line = ORIGIN + PITCH * ((i * 3 + 4) % (BLOCKS + 1));
        const s = i === 1 ? (t * 26 + 654) % 1420 - 710 : (((t * 36 + 1160 + i * 613) % 2200) - 1100) * dir;
        const altitude = i === 1 ? 133 : 48 + (i % 4) * 24;
        const x = axis ? s : line, z = axis ? line : s;
        const dx = axis ? dir : 0, dz = axis ? 0 : dir;
        if (!seen(x, altitude, z, 14)) continue;
        const size = i === 1 ? 1.35 : 1;
        put(bus, place(x, altitude, z, Math.atan2(dx, dz), size), enamel[i % enamel.length]);
        halo(x + size * 10 * dx, altitude, z + size * 10 * dz, false, 2);
        halo(x - size * 10 * dx, altitude, z - size * 10 * dz, false, 2);
      }
      // Policy choices are also visible on the street. A private city has no
      // observers. Total oversight patrols the avenues with lit survey cones.
      const observers = oversight === 2 ? 20 : oversight === 1 ? 2 : 0;
      for (let i = 0; i < observers; i++) {
        const line = ORIGIN + ((i * 7 + 4) % (BLOCKS + 1)) * PITCH;
        const a = t * 0.051 + i * 2.4;
        const along = Math.sin(a) * 340;
        const m = place(i % 2 ? line : along, 11.15 + 0.12 * Math.sin(a * 9), i % 2 ? along : line,
          (i % 2 ? 0 : Math.PI / 2) + (Math.cos(a) < 0 ? Math.PI : 0));
        put(drone, m);
        if (oversight === 2) put(cone, m);
      }
      footTraffic(t, camera, density, strike, rain, glow);
      for (const mesh of batches) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      lightsGeo.setDrawRange(0, n);
      points.needsUpdate = hues.needsUpdate = true;
    },
  };
}
