// Marker only. The display board was fitted to the CoGeFlow nib with assumed
// writing intervals. Its apparent contact is illustrative in both panels.
import * as THREE from 'three';

export async function loadBoard(signal) {
  const response = await fetch(new URL('./data/self/self_write/display-board.json', import.meta.url), {signal});
  if (!response.ok) throw Error('Could not load the illustrative whiteboard');
  return response.json();
}

export function attachBoard(data, board) {
  const {meta, a} = data;
  const index = meta.context.findIndex(o => o.name === 'whiteboard');
  if (index < 0 || board.clip !== 'self_write' || board.fps !== meta.fps ||
      board.poses.length !== meta.frames ||
      !board.poses.every(row => row.length === 12 && row.every(Number.isFinite))) {
    throw Error('Whiteboard track does not match the Marker clip');
  }
  // Replace only the board in the shared display copy. The recording retains
  // its original silhouette poses, hand geometry, marker poses and contact data.
  const poses = a.ctx_poses.slice();
  poses.set(board.poses.flat(), index * meta.frames * 12);
  data.a = {...a, ctx_poses: poses};
  data.boardIndex = index;
}

export function boardMesh(geometry) {
  // The writing surface is recessed below the raised rim of the original mesh.
  const {position} = geometry.attributes, indices = geometry.index.array;
  const rim = [], surface = [];
  for (let i = 0; i < indices.length; i += 3) {
    const face = indices.subarray(i, i + 3);
    const onSurface = face.every(v => Math.abs(position.getZ(v) - .0076) < .00001);
    (onSurface ? surface : rim).push(...face);
  }
  geometry.setIndex(rim.concat(surface));
  geometry.addGroup(0, rim.length, 0);
  geometry.addGroup(rim.length, surface.length, 1);
  const mesh = new THREE.Mesh(geometry, [
    new THREE.MeshStandardMaterial({color:'#8298ae', side:THREE.DoubleSide, roughness:.86, flatShading:true}),
    new THREE.MeshStandardMaterial({color:'#e1e5e8', side:THREE.DoubleSide, roughness:.91, flatShading:true})
  ]);
  mesh.receiveShadow = true;
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 35),
    new THREE.LineBasicMaterial({color:'#637d98', transparent:true, opacity:.38})));
  return mesh;
}

export function boardLighting(view, enabled) {
  const {renderer, keyLight, handMesh, objectMesh} = view;
  renderer.shadowMap.enabled = keyLight.castShadow = enabled;
  handMesh.castShadow = objectMesh.castShadow = enabled;
  if (!enabled) return;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const {shadow} = keyLight;
  Object.assign(shadow.camera, {left:-.68, right:.68, top:1.12, bottom:-1.12, near:1, far:6});
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(1024, 1024);
  shadow.bias = -.00006;
  shadow.normalBias = .0002;
}

// Keep the front view centred on the hand and board as the nib approaches,
// writes and moves away. Frame numbers here refer only to the 30 fps Marker clip.
export function frameWriting({meta, a, boardIndex}, targets) {
  const {smoothstep} = THREE.MathUtils;
  const n = meta.frames, poses = a.ctx_poses, centres = [], widths = [];
  for (let f = 0; f < n; f++) {
    const hand = new THREE.Vector3().fromArray(targets, 3 * f);
    const i = (boardIndex * n + f) * 12;
    const board = new THREE.Vector3(poses[i + 3], poses[i + 7], poses[i + 11]);
    const near = 1 - smoothstep(hand.distanceTo(board), .37, .65);
    const wide = 1 - smoothstep(f, 237, 273) + smoothstep(f, 527, 562);
    centres.push(hand.lerp(board, (.64 - .12 * wide) * near));
    widths.push(.41 + (.072 + .187 * wide) * near);
  }
  const smoothed = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const start = Math.max(0, f - 8), end = Math.min(n, f + 9);
    const centre = new THREE.Vector3();
    let width = 0;
    for (let i = start; i < end; i++) {
      centre.add(centres[i]);
      width += widths[i];
    }
    centre.divideScalar(end - start).toArray(targets, f * 3);
    smoothed[f] = width / (end - start);
  }
  return smoothed;
}
