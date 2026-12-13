// Elias Vale. Scale is metres, forward is -Z. Each joint carries a single
// mesh, even for multi-material pieces such as the shell and radio harness.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const shell = 0x364251, flap = 0x26313f, webbing = 0x151b24, lining = 0x0c1019;
const rubber = 0x121720, steel = 0x82949b, brass = 0xff980b, link = 0x54e8ff;
const tau = Math.PI * 2;

// Tailor with a stack of sections. Offsetting the centre of each section
// gives a bent sleeve, a shaped calf or the peak of a hood.
type Section = [y: number, halfWidth: number, depth: number, z?: number, x?: number];
function pattern(rings: Section[], crease = 0, segments = 28) {
  const vertices: number[] = [], indices: number[] = [];
  for (let i = 0; i < rings.length; i++) {
    const [y, w, d, z = 0, x = 0] = rings[i];
    for (let j = 0; j < segments; j++) {
      const a = tau * j / segments;
      const wave = 1 + crease * (.7 * Math.sin(a * 6 + y * 14) + .32 * Math.cos(a * 9 - y * 11)
        + .39 * Math.sin(y*116 + Math.cos(a*3)*2.2));
      vertices.push(x + w * Math.sin(a) * wave, y + crease * .1 * Math.cos(3 * a + y * 15), z + d * Math.cos(a) * wave);
      if (i) {
        const k = i * segments + j, n = i * segments + (j + 1) % segments;
        indices.push(k - segments, n - segments, k, n - segments, n, k);
      }
    }
  }
  const last = (rings.length - 1) * segments;
  for (let i = 1; i < segments - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function rainGear() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  // Sample grain in local space so that the cloth follows the gait. The two
  // rim colours stand in for the amber and cyan spill of nearby shopfronts.
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 finish; varying vec2 coating; varying vec3 fabric;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        coating = finish;
        fabric = position;
      `);
    shader.fragmentShader = 'varying vec2 coating; varying vec3 fabric;\n' +
      shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        vec3 p = fract(floor(fabric*360.) * vec3(.1031,.11369,.13787));
        p += dot(p,p.yzx+19.19);
        float weave = fract((p.x + p.y) * p.z);
        roughnessFactor = coating.x * (.85 + .25 * weave);
        diffuseColor.rgb *= .84 + .32 * weave;
      `).replace('#include <opaque_fragment>', `
        float edge = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.), 3.);
        vec3 street = mix(vec3(.15,.52,.94), vec3(1.,.41,.084), smoothstep(-.4,.4,normal.x));
        outgoingLight += (edge * .42 + .01) * street * (.35 + .65 * max(0., normal.y + .6));
        outgoingLight += coating.y * vColor.rgb + .3 * diffuseColor.rgb;
        #include <opaque_fragment>
      `);
  };
  return material;
}

export function createOperator(scene: THREE.Scene) {
  const material = rainGear();
  const root = new THREE.Group();
  root.name = 'Elias Vale';
  scene.add(root);
  let parts: THREE.BufferGeometry[] = [];

  function panel(g: THREE.BufferGeometry, color: number, glow = 0, roughness = .56) {
    const geometry = g.index ? g.toNonIndexed() : g;
    geometry.deleteAttribute('uv');
    const count = geometry.attributes.position.count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const finish = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
    const dye = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      colors.setXYZ(i, dye.r, dye.g, dye.b);
      finish.setXY(i, roughness, glow);
    }
    geometry.setAttribute('color', colors);
    geometry.setAttribute('finish', finish);
    parts.push(geometry);
  }
  function plate(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0, glow = 0) {
    const g = Math.min(w,h,d) < .012 ? new THREE.BoxGeometry(w,h,d) :
      new RoundedBoxGeometry(w,h,d,1, Math.min(.012, w*.18,h*.18,d*.18));
    panel(g.rotateZ(tilt).translate(x,y,z), color, glow, .41);
  }
  type Point = [number, number, number];
  function seam(points: Point[], r: number, color: number, glow = 0) {
    const spline = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    panel(new THREE.TubeGeometry(spline, Math.max(4, points.length * 2), r, 5), color, glow);
  }
  function attach(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    parts = [];
    return mesh;
  }

  // A weatherproof jacket with a double storm yoke and raised collar.
  function coat(rings: Section[], crease: number) {
    const geo = pattern(rings, crease);
    const v = geo.attributes.position;
    // A cyclist's drop tail protects the back. Cut away above the thighs
    // so that they can lift freely on the forward half of each stride.
    for (let i = 0; i < v.count; i++) {
      const y = v.getY(i);
      if (y < 0) v.setY(i, y * (.16 + .84*THREE.MathUtils.smoothstep(v.getZ(i),-.05,.154)));
    }
    geo.computeVertexNormals();
    return geo;
  }
  panel(coat([[-.212,.237,.191,.036],[-.19,.238,.193,.038],[-.136,.23,.18,.03],
    [-.082,.224,.175,.029],[-.044,.213,.17,.025],[-.01,.209,.154,.014],
    [.058,.18,.13],[.13,.193,.141],[.16,.169,.125],[.19,.181,.136,-.012],
    [.32,.206,.145,-.02],[.415,.216,.158,-.014],[.489,.225,.13,-.014],
    [.527,.178,.105,-.022],[.565,.105,.097,-.02]], .061), shell);
  panel(coat([[-.214,.242,.198,.039],[-.195,.246,.201,.038]],.047),webbing);
  panel(coat([[-.188,.243,.198,.038],[-.181,.244,.195,.038]],.043),steel);
  seam([[0,-.204,.239],[0,-.152,.228],[0,-.077,.208],[0,.05,.173]],.006,webbing);
  panel(pattern([[.352,.214,.165,-.005],[.373,.217,.164],[.47,.244,.149,-.014],
    [.515,.216,.135,-.015],[.568,.124,.1,-.02]],.022), flap);
  panel(pattern([[.359,.217,.168,-.004],[.368,.218,.166,-.001]],.02), brass,.96);
  panel(pattern([[.463,.176,.152,-.016],[.52,.144,.16,-.011],[.614,.151,.153,-.017],
    [.642,.153,.154,-.013]],.034), webbing);
  panel(pattern([[.622,.155,.155,-.014],[.636,.156,.156,-.014]],.034), brass,.52);
  // Rolled hood fastening, diagonal tool sling, and jacket zipper.
  seam([[0,-.026,-.16],[0,.06,-.137],[0,.33,-.185],[0,.5,-.156],[0,.626,-.18]],.007,steel);
  for (const s of [-1,1]) {
    seam([[s*.16,.475,.112],[s*.11,.349,.139],[s*.105,.23,.113],[s*.095,.055,.128]],.004,webbing);
    seam([[s*.12,.555,-.05],[s*.087,.439,-.165],[s*.084,.32,-.149],[s*.118,.165,-.105]],.018,webbing);
    plate(s*.086,.407,-.16,.047,.027,.021,steel);
    plate(s*.161,.28,-.098,.013,.138,.022,webbing,-.34*s);
  }
  for (let j = -2; j <= 2; j++) {
    const b = j*.009;
    seam([[-.18+b,.539,.025],[-.159+b,.455,.108],[-.118+b,.343,.146],
      [.002+b,.208,.139],[.16+b,.089,.106]],.007,j === 2 ? flap : webbing);
  }
  plate(-.061,.284,.158,.069,.062,.023,steel,.72);
  plate(-.061,.284,.173,.055,.043,.017,webbing,.72);
  // Three interrupted chevrons form the service insignia.
  for (const s of [-1,1]) {
    plate(.059+s*.024,.443,.139,.014,.078,.009,brass,s*.55,1.3);
    plate(.059+s*.011,.423,.141,.012,.026,.009,brass,s*.55,1.3);
  }
  panel(pattern([[.027,.207,.163,.009],[.093,.2,.154,.01]],.018),webbing);
  plate(.113,.025,.144,.193,.154,.084,flap,-.19);
  plate(.115,.056,.189,.202,.058,.024,webbing,-.19);
  plate(.089,.049,.204,.072,.01,.01,brass,-.19,.5);
  for (const x of [.073,.153]) {
    plate(x,.014,.189,.027,.114,.015,webbing,-.19);
    plate(x,.006,.199,.033,.023,.012,steel,-.19);
  }
  plate(-.159,.05,.125,.09,.131,.078,webbing,.04);
  plate(-.16,.057,.169,.072,.043,.011,steel);
  for (let i = 0; i < 4; i++) plate(-.186+i*.016,.06,.178,.009,.023,.008,i < 3 ? link : lining,0,1.6);
  const body = attach(root);

  // Hood around a visor. The private receiver clips to the right ear.
  panel(pattern([[-.088,.122,.134,.019],[-.03,.141,.152,.004],[.04,.132,.15,.016],
    [.143,.126,.161,-.002],[.184,.12,.157,-.011],[.231,.098,.127,-.006],
    [.26,.061,.081,-.01],[.269,.016,.028,-.022]],.037),flap);
  panel(pattern([[-.034,.066,.055,-.099],[.048,.104,.078,-.103],[.132,.11,.093,-.095],
    [.164,.114,.09,-.094]],0),lining,0,.22);
  panel(pattern([[.121,.112,.097,-.092],[.135,.113,.1,-.09]],0),link,.77);
  panel(pattern([[.155,.124,.135,-.079],[.177,.122,.124,-.074],[.208,.102,.105,-.062]]),webbing);
  for (const s of [-1,1]) {
    seam([[.059*s,.003,.149],[.077*s,.11,.13],[.069*s,.211,.106],
      [.047*s,.26,.024],[.05*s,.244,-.082],[.066*s,.19,-.147]],.004,shell);
  }
  panel(new THREE.CylinderGeometry(.057,.057,.03,24).rotateZ(Math.PI/2).translate(.128,.081,-.002),lining);
  panel(new THREE.TorusGeometry(.039,.006,6,24).rotateY(Math.PI/2).translate(.146,.081,-.002),link,2.8);
  plate(.147,.088,.001,.014,.041,.042,shell);
  seam([[.138,.065,.027],[.132,.048,.096],[.111,.032,.158],[.075,.002,.19],[.033,-.116,.169]],.009,lining);
  seam([[.138,.065,.027],[.132,.048,.101],[.111,.032,.164],[.075,.002,.196],[.033,-.115,.175]],.0034,link,1.4);
  const head = attach(body,0,.598,-.038);

  // Contact at both soles and a broader diffuse occlusion under the coat.
  const c = document.createElement('canvas');
  c.height = c.width = 64;
  const g = c.getContext('2d')!;
  const shade = g.createRadialGradient(32,32,1,32,32,32);
  shade.addColorStop(0,'#000e'); shade.addColorStop(.5,'#0006'); shade.addColorStop(1,'#0000');
  g.fillStyle = shade;
  g.fillRect(0,0,64,64);
  const contact = new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false});
  function shadow(w:number,d:number) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),contact);
    mesh.position.y = .013;
    root.add(mesh);
    return mesh;
  }
  shadow(1.65,1.44);

  const length = .458;
  const joints = [-1,1].map(s => {
    // Raglan sleeves. The left cuff carries the console.
    panel(pattern([[-.369,.052,.056],[-.308,.077,.081],[-.287,.07,.074],[-.266,.08,.084],
      [-.249,.085,.085],[-.216,.078,.083],[-.19,.083,.087],[-.17,.076,.088],[-.143,.088,.094],
      [-.066,.092,.103],[.03,.089,.086],[.058,.051,.062],[.06,.012,.025]],.071),shell);
    panel(pattern([[-.086,.097,.109],[-.034,.105,.11],[.034,.093,.096],[.063,.06,.068],[.077,.013,.025]],.02),flap);
    panel(pattern([[-.121,.094,.107],[-.093,.097,.108]],.022),brass,.79);
    panel(pattern([[-.144,.092,.101],[-.136,.094,.104]],.022),brass,.98);
    plate(s*.085,-.203,0,.028,.098,.106,webbing);
    plate(s*.094,-.224,.018,.02,.024,.057,steel);
    const shoulder = attach(body,s*.242,.432,-.02);
    panel(pattern([[-.299,.055,.049],[-.233,.059,.061],[-.216,.066,.06],[-.198,.06,.063],
      [-.135,.08,.074],[-.082,.073,.076],[-.067,.081,.083],[.013,.064,.073],[.052,.042,.051]],.053),flap);
    panel(pattern([[-.282,.06,.063],[-.224,.066,.067]]),webbing);
    panel(pattern([[-.257,.062,.065],[-.246,.064,.068]]),brass,.81);
    if (s < 0) {
      plate(-.051,-.165,.018,.045,.119,.093,webbing,-.14);
      plate(-.077,-.165,.019,.011,.085,.072,link,-.14,1.2);
    }
    panel(pattern([[-.382,.028,.042],[-.364,.048,.064],[-.303,.048,.063],[-.26,.04,.041]],.024),rubber);
    for (let i = 0; i < 4; i++) {
      const y = -.385 + Math.abs(i-1)*.009;
      plate(-.009*s,y,i*.026-.04,.058,.064,.023,webbing);
    }
    plate(-.035*s,-.339,-.06,.04,.081,.037,rubber,-.38*s);
    const elbow = attach(shoulder,0,-.32);

    // Tapered cargo trousers, knee reinforcements and lug soles.
    panel(pattern([[-length-.06,.058,.067],[-length,.074,.086],[-.418,.083,.094],[-.393,.091,.101],[-.366,.085,.094],
      [-.337,.09,.099],[-.305,.095,.11],[-.273,.099,.12],[-.154,.108,.133],[.007,.109,.128],[.078,.08,.081]],.072),flap);
    panel(pattern([[-.356,.095,.106],[-.328,.097,.111]],.019),lining);
    panel(pattern([[-.322,.093,.108],[-.316,.099,.109]],.016),steel);
    plate(s*.089,-.249,.01,.051,.154,.166,webbing);
    plate(s*.113,-.214,.01,.019,.056,.179,shell);
    const hip = attach(root,.105*s);
    panel(pattern([[-length+.086,.055,.059],[-.303,.067,.07],[-.274,.062,.072],
      [-.248,.073,.083,.013],[-.218,.071,.072,.011],[-.155,.08,.09,.011],
      [-.063,.071,.076],[.017,.077,.08],[.068,.06,.061]],.06),webbing);
    plate(0,-.004,-.063,.121,.151,.071,flap);
    const knee = attach(hip,0,-length);
    panel(pattern([[-.074,.074,.161,-.066],[-.036,.074,.161,-.065],[.011,.066,.137,-.043],
      [.054,.066,.091],[.091,.071,.081],[.131,.068,.081],[.159,.073,.083]]),rubber);
    panel(pattern([[.123,.073,.085],[.153,.078,.088]]),flap);
    panel(pattern([[.069,.071,.085],[.089,.074,.086]]),lining);
    panel(pattern([[-.102,.074,.161,-.066],[-.082,.078,.167,-.066],[-.059,.075,.164,-.066]]),lining);
    panel(pattern([[-.058,.078,.166,-.066],[-.048,.078,.167,-.066]]),shell);
    plate(0,.026,.088,.036,.105,.012,webbing);
    plate(0,.033,.096,.044,.01,.009,steel);
    for(let i=0;i<5;i++) plate(0,-.099,i*.058-.176,i===4 || !i ? .094 : .136,.023,.031,rubber);
    const boot = attach(knee,0,-length);
    return { s, shoulder, elbow, hip, knee, boot, contact: shadow(.34,.61) };
  });

  let cycle = 0, t = 0;
  const down = new THREE.Vector3(0,-1,0);
  const receiver = new THREE.Quaternion().setFromUnitVectors(down, new THREE.Vector3(.153,.166,-.227).normalize());
  const handset = receiver.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(down, new THREE.Vector3(-.235,.062,.248).normalize()));
  function animate(dt: number, speed: number, listening: boolean) {
    t += dt;
    const stride = Math.min(1,speed / 1.87);
    const run = THREE.MathUtils.smoothstep(speed,2,5.4);
    const step = 1.51 + run * 1.37;
    const planted = .539 - run*.22;
    cycle = (cycle + dt * speed / step) % 1;
    const sway = Math.sin(cycle*tau) * stride;
    const bounce = Math.cos(cycle*tau*2) * stride;
    const hipHeight = .959 - .036*bounce - run*.058;
    const breath = Math.sin(t*2.5) * (1-stride);
    body.position.set(.024*sway-.016*(1-stride),hipHeight+.003*breath,0);
    body.rotation.set(-.022-run*.24-.018*stride, -.049+.119*sway,-.023*sway-.012);
    head.rotation.set((listening ? -.07 : .024)+.15*run+.016*breath,-.18+.033*Math.sin(t*.83)-.085*sway,-.038);
    for (const j of joints) {
      // The contact leg travels backward at ground speed. Solve the two
      // equal segments to the target ankle rather than sliding the feet.
      const phase = (cycle + (j.s > 0 ? .5 : 0)) % 1;
      const flight = Math.max(0,(phase-planted)/(1-planted));
      const lift = Math.sin(flight*Math.PI)*stride;
      const travel = phase <= planted ? phase/planted-.5 : .5*Math.cos(Math.PI*flight);
      const z = step * planted * travel * stride + .135*j.s*(1-stride);
      const drop = hipHeight - .111 - lift*(.125+run*.29);
      const extend = Math.min(1, Math.hypot(z,drop)/(2*length));
      const bend = Math.acos(extend), axis = Math.atan2(-z,drop);
      j.hip.position.y = hipHeight;
      j.hip.rotation.x = axis + bend;
      j.hip.rotation.z = .077 * (1-stride) * j.s;
      j.knee.rotation.x = -2*bend;
      j.boot.rotation.x = bend-axis-lift*(.51 + .54*run);
      j.boot.rotation.y = -(.18-.12*stride)*j.s;
      j.boot.rotation.z = -j.hip.rotation.z;
      j.contact.position.set(j.hip.position.x+.077*(1-stride)*j.s,.016,z-.06);
      j.contact.visible = lift < .36;
      if (listening && j.s > 0) {
        j.shoulder.quaternion.copy(receiver);
        j.elbow.quaternion.copy(handset);
      } else {
        j.shoulder.rotation.set(-.191-.25*run+.8*stride*travel*(1+run),0,j.s*(.11+.052*stride+.011*breath));
        j.elbow.rotation.set(.39+.118*stride+run*.91,0,-.078*j.s);
      }
    }
  }

  root.visible = false;
  return { root, animate };
}
