// Title sequence. These are real districts with fixed seeds, independent of any save.
import { PerspectiveCamera, Vector3 } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Intent } from './model';

const key: Record<string, Intent> = { H: 'housing', C: 'commerce', R: 'research', P: 'power', I: 'industry', F: 'farms', G: 'park' };
const rows = [
  '  HCRH  I',
  ' ICHRCH P',
  ' CGHFRCH ',
  'HHCRHHGRH',
  'PRCH HCHG',
  ' CFCHGFGH',
  ' HHHCFIFC',
  'F ICRHHGI',
  '  HCF G  ',
];

export const vistas = [
  { name: 'Nexus Spire', eye: [379, 172, 289], target: [0, 134, 0] },
  { name: 'The Exchange', eye: [41, 19, 276], target: [41, 10, 0] },
  { name: 'Harbour District', eye: [-525, 315, 570], target: [-50, 85, 0] },
];

export function stagePreview(place: (site: number, intent: Intent, level: number) => void) {
  [...rows.join('')].forEach((k, i) => {
    if (k === ' ') return;
    const depth = i % 9 + Math.floor(i / 9);
    place(i, key[k], depth > 10 ? 1 : depth > 8 ? 2 : (i * 13 % 7 < 3 ? 3 : 2));
  });
}

export function composition(camera: PerspectiveCamera, controls: OrbitControls, view: number, seconds = 0) {
  const {eye, target} = vistas[view];
  const portrait = innerWidth / innerHeight < 0.95;
  controls.target.fromArray(target);
  camera.position.fromArray(eye);
  if (view === 1) {
    camera.position.z -= Math.sin(seconds * 0.13) * 30;
    controls.update();
    return;
  }
  camera.position.applyAxisAngle(camera.up, Math.sin(seconds * 0.12) * 0.027);
  // Shift the optical centre so the spire stays clear of the title treatment.
  const right = new Vector3().subVectors(camera.position, controls.target).cross(camera.up).normalize();
  const offset = (portrait ? 0.19 : 0.165) * Math.min(2.2, innerWidth / innerHeight) * camera.position.distanceTo(controls.target);
  right.multiplyScalar(offset);
  if (portrait) right.y = 54;
  camera.position.add(right);
  controls.target.add(right);
  controls.update();
}
