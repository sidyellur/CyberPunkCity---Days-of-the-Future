import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  animateStructure, BlockStyle, buildBlock, buildSpire, disposeBlock, Shared,
} from '../src/slice/city';

// Geometry generation needs material handles, but no browser, textures or GPU.
const material = new THREE.MeshStandardMaterial();
const shared: Shared = {
  windows: [material], spire: material, ground: material,
  leaves: new THREE.CanvasTexture(), sprite: new THREE.CanvasTexture(),
  neon: new THREE.MeshBasicMaterial(),
  signs: Array.from({ length: 12 }, (_, i) => ({
    mat: new THREE.MeshBasicMaterial(), vertical: i % 2 === 0, color: 0xffffff,
  })),
};

function checkGeometry(root: THREE.Object3D) {
  root.traverse(object => {
    if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
      const geometry: THREE.BufferGeometry = object.geometry;
      for (const attribute of Object.values(geometry.attributes)) {
        expect(attribute.array.every(Number.isFinite)).toBe(true);
      }
    }
    if (object instanceof THREE.InstancedMesh) {
      expect(object.instanceMatrix.array.every(Number.isFinite)).toBe(true);
    }
  });
}

const districts = ['housing', 'commerce', 'research', 'farms', 'power', 'park', 'industry', 'defence'] as const;

describe('procedural city geometry', () => {
  it('places the Architect at the summit of the completed spire', () => {
    const { structure, top } = buildSpire(shared);
    animateStructure(null, structure, -1, structure.rise);
    const group = structure.group!;
    checkGeometry(group);
    expect(new THREE.Box3().setFromObject(group).max.y).toBeCloseTo(top);
  });

  it.each(districts)('keeps the %s lots in order as they grow', district => {
    // Force the greenest possible brief to stress the last-lot safeguard.
    const style: BlockStyle = {
      district, windows: [0], signs: 1.2, palette: [0x33ffff], park: 1, height: 1,
      lots: district === 'power' ? 1 : district === 'defence' ? 2 : undefined,
    };
    for (let seed = 1; seed <= 10; ++seed) {
      const layouts = [.2, 1, 3.95].map(height => {
        const block = buildBlock(shared, seed % 9, (seed + 5) % 9, seed, { ...style, height }, false);
        const lots = block.structures.map((s, i) => {
          s.start = 1;
          s.rise = 3;
          for (const time of [.2, 2.7, 5]) animateStructure(block, s, i, time);
          expect(s.done && s.p === 1 && s.group?.position.y === 0).toBe(true);
          return { x: s.x, z: s.z, trees: s.trees[1] - s.trees[0] };
        });
        expect(lots.some(lot => lot.trees === 0)).toBe(district !== 'park');
        checkGeometry(block.root);
        disposeBlock(block);
        return lots;
      });
      expect(layouts[1]).toEqual(layouts[0]);
      expect(layouts[2]).toEqual(layouts[0]);
    }
  });
});
