// A physical, reusable public works terminal on a district's western pavement.
import * as THREE from 'three';
import { blockCenter, BLOCKS } from './city';

export function createRelay(scene: THREE.Scene, reduced: boolean) {
  const stand = new THREE.Group();
  const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffca38).multiplyScalar(1.6), toneMapped: false });
  const body = new THREE.MeshStandardMaterial({color:0x27313c, metalness:.5, roughness:.38});
  const trim = new THREE.MeshStandardMaterial({color:0x68777e, metalness:.56, roughness:.45});
  const screen = new THREE.MeshBasicMaterial({color:0x132839});
  function panel(mat: THREE.Material, w:number,h:number,d:number,y:number,z=0,x=0) {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
    piece.position.set(x,y,z);
    stand.add(piece);
  }
  panel(body, .96,.26,.64,.17);
  panel(trim, .72,1.94,.38,1.04);
  panel(body,.83,1.33,.49,1.39);
  panel(led,.85,.085,.52,1.96);
  panel(screen,.72,.58,.048,1.50,.25);
  for(let j=0;j<6;j++) panel(led,.31+.2*Math.sin(j*4),.019,.008,1.68-j*.069,.278,-.03);
  panel(trim,.75,.06,.33,1.13,.32);
  panel(led,.61,.026,.05,1.17,.40);
  for (const side of [-1,1]) panel(led,.033,1.3,.038,.97,.21,side*.38);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.7,2.78,64), new THREE.MeshBasicMaterial({
    color:0xffd94c, side:THREE.DoubleSide, transparent:true, opacity:.7, depthWrite:false,
  }));
  ring.rotation.x = -Math.PI/2;
  ring.position.y = .25;
  const beacon = new THREE.Mesh(new THREE.RingGeometry(.39,.48,4), led);
  led.side = THREE.DoubleSide;
  stand.add(ring,beacon);
  stand.visible = false;
  scene.add(stand);

  return {
    get active() { return stand.visible; },
    close() { stand.visible = false; },
    start(site:number) {
      const c = blockCenter(site % BLOCKS, Math.floor(site / BLOCKS));
      stand.position.set(c.x-32.25,0,c.z+4);
      stand.visible = true;
      return {x:stand.position.x, z:stand.position.z+22, yaw:0};
    },
    distance(p: {x:number;z:number}) { return Math.hypot(p.x-stand.position.x,p.z-stand.position.z); },
    update(camera:THREE.Camera, time:number) {
      if (!stand.visible) return;
      beacon.position.y = 3 + (reduced ? 0 : Math.sin(time*2.2)*.13);
      beacon.quaternion.copy(camera.quaternion);
    },
  };
}
