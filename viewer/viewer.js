// Interactive 4D viewer for the CoGeFlow project page: RGB | coarse (HACO contact + coarse pose) | CoGeFlow | ground truth.
// The method order is shared by the packed poses, the two prediction panels and the chart.
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { loadBoard, attachBoard, boardMesh, boardLighting, frameWriting } from './whiteboard.js';

const $ = id => document.getElementById(id);
const state = {catalog:null, entry:null, data:null, reference:null, frame:0, mode:'pred', playing:false, speed:1, loading:false, request:0, trail:false, transparent:false, follow:true, followTargets:null, followSize:.3};
const viewers = [];
const METHODS = ['coarse', 'cogeflow'];
const colors = {neutral:'#aab4bf', negative:'#3e536a', positive:'#f4814d', tp:'#49c6a4', fp:'#ef8b4d', fn:'#a797f4'};
const linear = hex => new THREE.Color(hex).toArray();
const palette = Array.from({length:255}, (_, i) => {
  const stops = ['#334b67', '#27a7ae', '#dcc16c', '#fc7545']; const t = i / 254 * 3; const a = Math.min(2, Math.floor(t));
  return new THREE.Color(stops[a]).lerp(new THREE.Color(stops[a + 1]), t - a).toArray();
});
const colorValues = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, linear(v)]));
let synchronizing = false;

class Viewer {
  constructor(id, method) {
    this.el = $(id); this.method = method; this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(37, 1, .001, 100); this.camera.up.set(0, -1, 0); this.camera.position.set(0, 0, -.6);
    this.renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8)); this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.3;
    this.el.appendChild(this.renderer.domElement); this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.minDistance = .04; this.controls.maxDistance = 8; this.controls.enableDamping = false;
    this.controls.addEventListener('change', () => {
      if (synchronizing) return; synchronizing = true;
      for (const other of viewers) if (other !== this) { other.camera.position.copy(this.camera.position); other.camera.quaternion.copy(this.camera.quaternion); other.camera.up.copy(this.camera.up); other.controls.target.copy(this.controls.target); other.controls.update(); }
      synchronizing = false; renderAll();
    });
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.8));
    const key = new THREE.DirectionalLight(0xdbeaff, 2.2); key.position.set(-1, -2, -3); this.scene.add(key); this.keyLight = key;
    const fill = new THREE.DirectionalLight(0xffe2c4, 1.0); fill.position.set(2, 1, 2); this.scene.add(fill);
    this.group = new THREE.Group(); this.scene.add(this.group);
    new ResizeObserver(() => this.resize()).observe(this.el); this.resize();
  }
  resize() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.render(); }
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    this.group.traverse(obj => {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
      else obj.material?.dispose();
    });
    this.group.clear();
  }
  setClip(data) {
    this.dispose(); const a = data.a;
    this.handGeometry = new THREE.BufferGeometry();
    this.handGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(778 * 3), 3));
    this.handGeometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(778 * 3), 3));
    this.handGeometry.setIndex(new THREE.BufferAttribute(a.hand_faces, 1));
    this.handMesh = new THREE.Mesh(this.handGeometry, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.82, metalness:.02}));
    this.handMesh.frustumCulled = false; this.group.add(this.handMesh);
    const contact = new THREE.BufferGeometry();
    contact.setAttribute('position', new THREE.BufferAttribute(new Float32Array(424 * 3), 3)); contact.setAttribute('color', new THREE.BufferAttribute(new Float32Array(424 * 3), 3));
    this.contactMesh = new THREE.Points(contact, new THREE.PointsMaterial({vertexColors:true, size:3.2, sizeAttenuation:false, transparent:true, opacity:.85, depthTest:false, depthWrite:false}));
    this.contactMesh.frustumCulled = false; this.contactMesh.renderOrder = 5; this.group.add(this.contactMesh);
    const object = new THREE.BufferGeometry();
    object.setAttribute('position', new THREE.BufferAttribute(a.object_vertices, 3)); object.setIndex(new THREE.BufferAttribute(a.object_faces, 1)); object.computeVertexNormals();
    this.objectMesh = new THREE.Mesh(object, new THREE.MeshStandardMaterial({color:'#8ea2b5', roughness:.62, metalness:.12, side:THREE.DoubleSide, transparent:true, opacity:.9}));
    this.objectMesh.matrixAutoUpdate = false; this.objectMesh.frustumCulled = false; this.group.add(this.objectMesh);
    const trail = new THREE.BufferGeometry(); trail.setAttribute('position', new THREE.BufferAttribute(new Float32Array(data.meta.frames * 3), 3));
    this.trailMesh = new THREE.Line(trail, new THREE.LineBasicMaterial({color: this.method === 1 ? '#1c5cab' : '#7d9bb4', transparent:true, opacity:.6}));
    this.trailMesh.frustumCulled = false; this.group.add(this.trailMesh);
    // Both panels use the same scene geometry, including the illustrative Marker board.
    boardLighting(this, data.boardIndex !== undefined);
    this.context = (data.meta.context || []).map((o, index) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.ctx_vertices.slice(o.vertex_start * 3, (o.vertex_start + o.vertex_count) * 3), 3));
      g.setIndex(new THREE.BufferAttribute(a.ctx_faces.slice(o.face_start * 3, (o.face_start + o.face_count) * 3), 1)); g.computeVertexNormals();
      const mesh = index === data.boardIndex ? boardMesh(g) : new THREE.Mesh(g, new THREE.MeshStandardMaterial({color:'#c3c8cf', roughness:.75, metalness:0, side:THREE.DoubleSide, transparent:true, opacity:.7, depthWrite:false}));
      mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; this.group.add(mesh); return mesh;
    });
    this.update();
  }
  update() {
    if (!state.data || !this.handMesh) return;
    const {meta:m, a} = state.data, n = m.frames, f = state.frame, k = this.method;
    const refinedHand = k === 1 && !!a.cogeflow_hand_rel, rel = refinedHand ? a.cogeflow_hand_rel : a.hand_rel, st = refinedHand ? m.cogeflow_hand_quantization_step_m : m.hand_quantization_step_m;     // our recordings: CoGeFlow view has its own (processed) hand
    const w = (refinedHand ? a.cogeflow_wrist : a.wrist).slice(f * 3, f * 3 + 3), hp = this.handGeometry.attributes.position.array, hc = this.handGeometry.attributes.color.array;
    for (let i = 0; i < 778; i++) {
      const at = (f * 778 + i) * 3;
      hp[i * 3] = w[0] + rel[at] * st; hp[i * 3 + 1] = w[1] + rel[at + 1] * st; hp[i * 3 + 2] = w[2] + rel[at + 2] * st;
      hc.set(colorValues.neutral, i * 3);
    }
    const key = METHODS[k];
    const pred = a[key + '_contact'], prob = a[key + '_prob'], gt = a.gt_contact, gap = a[key + '_gap'];
    let tp = 0, fp = 0, fn = 0, gtCount = 0, predCount = 0, valid = 0;
    for (let i = 0; i < 424; i++) {
      const j = f * 424 + i, p = pred[j], g = gt[j]; let color = colorValues.neutral;
      if (g !== 255) gtCount += g; if (p !== 255) predCount += p;
      if (p !== 255 && g !== 255) { valid++; tp += p === 1 && g === 1; fp += p === 1 && g === 0; fn += p === 0 && g === 1; }
      if (state.mode === 'pred' && prob[j] !== 255) color = palette[prob[j]];
      if (state.mode === 'gap' && gap && gap[j] !== 255) color = palette[Math.round((1 - Math.min(gap[j], 30) / 30) * 254)];
      if (state.mode === 'gt' && g !== 255) color = g ? colorValues.positive : colorValues.negative;
      if (state.mode === 'error' && p !== 255 && g !== 255) color = p ? (g ? colorValues.tp : colorValues.fp) : (g ? colorValues.fn : colorValues.negative);
      hc.set(color, a.indices[i] * 3);
    }
    this.handMesh.visible = !!a.hand_valid[f];
    this.handGeometry.attributes.position.needsUpdate = true; this.handGeometry.attributes.color.needsUpdate = true; this.handGeometry.computeVertexNormals();
    const cp = this.contactMesh.geometry.attributes.position, cc = this.contactMesh.geometry.attributes.color;
    for (let i = 0; i < 424; i++) { cp.array.set(hp.subarray(a.indices[i] * 3, a.indices[i] * 3 + 3), i * 3); cc.array.set(hc.subarray(a.indices[i] * 3, a.indices[i] * 3 + 3), i * 3); }
    cp.needsUpdate = true; cc.needsUpdate = true; this.contactMesh.visible = this.handMesh.visible;
    this.objectMesh.material.opacity = state.transparent ? .25 : .9; this.objectMesh.material.depthWrite = !state.transparent;
    const ri = (k * n + f) * 9, ci = (k * n + f) * 3, R = a.rotations, c = a.centers;
    this.objectMesh.matrix.set(R[ri], R[ri + 1], R[ri + 2], c[ci], R[ri + 3], R[ri + 4], R[ri + 5], c[ci + 1], R[ri + 6], R[ri + 7], R[ri + 8], c[ci + 2], 0, 0, 0, 1);
    this.objectMesh.matrixWorldNeedsUpdate = true;
    (this.context || []).forEach((mesh, j) => { const P = a.ctx_poses, o = (j * n + f) * 12;
      mesh.matrix.set(P[o], P[o + 1], P[o + 2], P[o + 3], P[o + 4], P[o + 5], P[o + 6], P[o + 7], P[o + 8], P[o + 9], P[o + 10], P[o + 11], 0, 0, 0, 1); mesh.matrixWorldNeedsUpdate = true; });
    this.trailMesh.geometry.attributes.position.array.set(a.centers.subarray(k * n * 3, (k + 1) * n * 3)); this.trailMesh.geometry.attributes.position.needsUpdate = true; this.trailMesh.visible = state.trail;
    $(key + '-count').textContent = state.reference ? `contact ${predCount} / GT ${gtCount}` : `contact vertices ${predCount}`;
    $(key + '-f1').textContent = !state.reference ? '' : valid ? `frame F1 ${(100 * 2 * tp / Math.max(1, 2 * tp + fp + fn)).toFixed(1)}%` : 'no label';
    this.render();
  }
}

class GroundTruthViewer extends Viewer {
  setClip() {
    this.dispose(); this.hands = null; this.el.closest('.card').classList.toggle('na', !state.reference);
    if (!state.reference) { $('gt-count').textContent = 'no ground truth'; $('gt-f1').textContent = ''; this.render(); return; }
    const {a} = state.reference;
    this.hands = [0, 1].map(side => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(778 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(778 * 3), 3));
      const count = a.gt_hand_faces.length / 2; g.setIndex(new THREE.BufferAttribute(a.gt_hand_faces.subarray(side * count, (side + 1) * count), 1));
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({vertexColors:true, side:THREE.DoubleSide, roughness:.82})); mesh.frustumCulled = false; this.group.add(mesh); return mesh;
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a.gt_object_vertices, 3)); g.setIndex(new THREE.BufferAttribute(a.gt_object_faces, 1)); g.computeVertexNormals();
    this.objectMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({color:'#8bbdad', side:THREE.DoubleSide, roughness:.65, transparent:true, opacity:.9}));
    this.objectMesh.matrixAutoUpdate = false; this.objectMesh.frustumCulled = false; this.group.add(this.objectMesh);
    const pts = new THREE.BufferGeometry(); pts.setAttribute('position', new THREE.BufferAttribute(new Float32Array(424 * 3), 3)); pts.setAttribute('color', new THREE.BufferAttribute(new Float32Array(424 * 3), 3));
    this.contactMesh = new THREE.Points(pts, new THREE.PointsMaterial({vertexColors:true, size:3.2, sizeAttenuation:false, transparent:true, opacity:.85, depthTest:false, depthWrite:false}));
    this.contactMesh.frustumCulled = false; this.contactMesh.renderOrder = 5; this.group.add(this.contactMesh);
    const trail = new THREE.BufferGeometry(); trail.setAttribute('position', new THREE.BufferAttribute(a.gt_object_centers, 3));
    this.trailMesh = new THREE.Line(trail, new THREE.LineBasicMaterial({color:'#4f9a86', transparent:true, opacity:.6})); this.group.add(this.trailMesh); this.update();
  }
  update() {
    if (!state.reference || !state.data || !this.hands) return;
    const {a, meta:m} = state.reference, f = state.frame, n = m.frames, prediction = state.data.a;
    this.hands.forEach((mesh, side) => {
      const start = (side * n + f) * 778 * 3; const position = mesh.geometry.attributes.position, color = mesh.geometry.attributes.color;
      position.array.set(a.gt_hands.subarray(start, start + 778 * 3)); for (let i = 0; i < 778; i++) color.array.set(colorValues.neutral, i * 3);
      if (side === 1) for (let i = 0; i < 424; i++) { const label = prediction.gt_contact[f * 424 + i]; color.array.set(label === 255 ? colorValues.neutral : label ? colorValues.positive : colorValues.negative, prediction.indices[i] * 3); }
      position.needsUpdate = true; color.needsUpdate = true; mesh.geometry.computeVertexNormals();
      mesh.visible = !!a.gt_hand_valid[side * n + f] && (side === 1 || $('gt-left').checked);
    });
    const right = this.hands[1].geometry.attributes, cp = this.contactMesh.geometry.attributes.position, cc = this.contactMesh.geometry.attributes.color;
    for (let i = 0; i < 424; i++) { const at = prediction.indices[i] * 3; cp.array.set(right.position.array.subarray(at, at + 3), i * 3); cc.array.set(right.color.array.subarray(at, at + 3), i * 3); }
    cp.needsUpdate = true; cc.needsUpdate = true; this.contactMesh.visible = this.hands[1].visible;
    this.objectMesh.matrix.fromArray(a.gt_object_poses, f * 16).transpose(); this.objectMesh.matrixWorldNeedsUpdate = true; this.objectMesh.visible = !!a.gt_object_valid[f];
    this.objectMesh.material.opacity = state.transparent ? .25 : .9; this.objectMesh.material.depthWrite = !state.transparent; this.trailMesh.visible = state.trail;
    let count = 0, valid = 0; for (let i = 0; i < 424; i++) { const g = prediction.gt_contact[f * 424 + i]; count += g === 1; valid += g !== 255; }
    $('gt-count').textContent = valid ? `GT contact ${count} / ${valid}` : 'no contact label';
    $('gt-f1').textContent = (this.objectMesh.visible ? 'object GT' : 'object GT missing') + (this.hands[0].visible ? ' · left hand shown' : '');
    this.render();
  }
}

// Catalog entries may rename the two estimate views and may come without ground truth (our own recordings).
const DEFAULT_LABELS = {coarse:['Coarse', 'HACO contact · initial pose'], cogeflow:['CoGeFlow', 'joint refinement · hand fixed']};
function applyLabels(entry) {
  for (const key of METHODS) {
    const [title, note] = (entry.labels && entry.labels[key]) || DEFAULT_LABELS[key], head = $('view-' + key).closest('.card').querySelector('.card-head');
    head.querySelector('h3').textContent = title; head.querySelector('.note').textContent = note;
  }
  const noGT = entry.ground_truth === false;
  document.querySelectorAll('[data-mode="gt"], [data-mode="error"]').forEach(b => { b.disabled = noGT; b.title = noGT ? 'no ground truth for this clip' : ''; });
  $('gt-left').closest('label').hidden = noGT; const gtKey = document.querySelector('.chart-head .gt-key'); if (gtKey) gtKey.hidden = noGT;
  const gapBtn = document.querySelector('[data-mode="gap"]'); if (gapBtn) gapBtn.hidden = !entry.default_mode;
  const wanted = entry.default_mode || 'pred'; if (state.mode !== wanted && (noGT || entry.default_mode)) updateMode(wanted);
}
function renderAll() { for (const v of viewers) v.render(); }
function setStatus(text, error = false) { $('status').textContent = text; $('status').classList.toggle('error', error); }

async function decode(url, signal) {
  const response = await fetch(url, {signal}); if (!response.ok) throw Error('could not read ' + url + ' (' + response.status + ')');
  const compressed = await response.arrayBuffer(); let raw = compressed;
  if (new Uint8Array(compressed)[0] === 31 && new Uint8Array(compressed)[1] === 139) {
    if (!('DecompressionStream' in window)) throw Error('this browser cannot decode gzip; please use a current Chrome, Edge, Firefox or Safari.');
    raw = await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const dv = new DataView(raw); const length = dv.getUint32(0, true), padded = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, length)));
  const types = {'<f4':Float32Array, '<i2':Int16Array, '<u2':Uint16Array, '|u1':Uint8Array, '<i4':Int32Array, '<u4':Uint32Array}; const a = {};
  for (const [key, v] of Object.entries(meta.arrays)) { const T = types[v.dtype]; if (!T) throw Error('unsupported dtype ' + v.dtype); a[key] = new T(raw, 8 + padded + v.offset, v.bytes / T.BYTES_PER_ELEMENT); }
  return {meta, a};
}

function renderList() {
  $('clip-list').replaceChildren();
  for (const entry of state.catalog.clips) {
    const b = document.createElement('button'); b.className = 'clip' + (entry.id === state.entry?.id ? ' active' : ''); b.title = entry.id;
    const img = document.createElement('img'); img.src = entry.thumbnail; img.alt = ''; img.loading = 'lazy';
    const text = document.createElement('span'); const name = document.createElement('strong'); name.textContent = entry.object_name;
    const sub = document.createElement('small'); sub.textContent = entry.dataset === 'Self-recorded' ? entry.task : (entry.dataset === 'OakInk2_1' ? 'OakInk2' : entry.dataset) + ' · ' + entry.task;
    text.append(name, sub); b.append(img, text); b.addEventListener('click', () => loadClip(entry)); $('clip-list').append(b);
  }
}

let controller = null;
async function loadClip(entry) {
  const ticket = ++state.request; controller?.abort(); controller = new AbortController(); setPlaying(false);
  state.loading = true; state.entry = entry; state.data = null; state.reference = null;
  const video = $('rgb-video'); video.removeAttribute('src'); video.load();
  for (const v of viewers) { v.group.visible = false; v.render(); }
  $('play').disabled = true; $('timeline').disabled = true; renderList();
  $('clip-title').textContent = entry.object_name + ' — ' + entry.task; $('clip-meta').textContent = entry.ground_truth === false ? `Self-recorded · ${entry.frames} frames · no ground truth · ${entry.model_description || entry.model}` : `${entry.dataset === 'OakInk2_1' ? 'OakInk2' : entry.dataset} · ${entry.id} · ${entry.frames} frames · out of domain`;
  document.body.classList.toggle('marker-clip', entry.id === 'self_write');
  applyLabels(entry);
  setStatus(`loading ${entry.frames} frames (${((entry.bytes + (entry.reference_bytes || 0)) / 1048576).toFixed(1)} MB)…`);
  try {
    const {signal} = controller;
    const [data, reference, board] = await Promise.all([
      decode(entry.url + '?v=' + entry.geometry_sha256.slice(0, 12), signal),
      entry.reference_url ? decode(entry.reference_url, signal) : null,
      entry.id === 'self_write' ? loadBoard(signal) : null
    ]);
    if (ticket !== state.request) return;
    const {meta, a} = data;
    if (meta.id !== entry.id || meta.frames !== entry.frames ||
        meta.methods?.length !== METHODS.length ||
        METHODS.some((key, i) => meta.methods[i] !== key ||
          a[key + '_contact']?.length !== meta.frames * 424 ||
          a[key + '_prob']?.length !== meta.frames * 424)) {
      throw Error('Clip data do not match the catalog. Refresh the viewer.');
    }
    if (reference && reference.meta.frames !== data.meta.frames) throw Error('reference and prediction do not match');
    if (board) attachBoard(data, board);
    state.data = data; state.reference = reference; state.frame = 0; pausedByUser = false;
    video.src = entry.rgb_url; video.load(); video.playbackRate = state.speed;
    for (const v of viewers) { v.group.visible = true; v.setClip(data); }
    state.followTargets = null; state.followWidths = null; resetView(); $('timeline').max = data.meta.frames - 1; computeCurves(); setFrame(state.frame);
    $('play').disabled = false; $('timeline').disabled = false; state.loading = false;
    setStatus(`${entry.frames} frames loaded · drag to rotate, wheel to zoom, right-drag to pan · all 3D views move together`);
    syncPlayback();
    const url = new URL(location.href); url.searchParams.set('clip', entry.id); try { history.replaceState(null, '', url); } catch (error) { if (error.name !== 'SecurityError') throw error; }
  } catch (error) {
    if (error.name === 'AbortError' || ticket !== state.request) return; state.loading = false; setStatus(error.message, true); console.error(error);
  }
}

function handPoints(f, out) {
  // hand vertices at frame f (CoGeFlow view when present), subsampled; empty box when the hand is missing
  const {a, meta:m} = state.data, p = new THREE.Vector3(), w = new THREE.Vector3();
  const refinedHand = !!a.cogeflow_hand_rel, rel = refinedHand ? a.cogeflow_hand_rel : a.hand_rel, st = refinedHand ? m.cogeflow_hand_quantization_step_m : m.hand_quantization_step_m;
  if (!a.hand_valid || a.hand_valid[f]) { w.fromArray(refinedHand ? a.cogeflow_wrist : a.wrist, f * 3); for (let i = 0; i < 778; i += 5) { p.fromArray(rel, (f * 778 + i) * 3).multiplyScalar(st).add(w); out.expandByPoint(p); } }
  return out;
}

function sceneBox() {
  // whole clip: hands of both views, both object paths, context objects (whiteboard, holder, ...)
  const {a, meta:m} = state.data, n = m.frames, step = Math.max(1, Math.floor(n / 48)), box = new THREE.Box3(), p = new THREE.Vector3(), w = new THREE.Vector3();
  const hands = [[a.hand_rel, a.wrist, m.hand_quantization_step_m]]; if (a.cogeflow_hand_rel) hands.push([a.cogeflow_hand_rel, a.cogeflow_wrist, m.cogeflow_hand_quantization_step_m]);
  const ov = a.object_vertices, os = Math.max(3, 3 * Math.floor(ov.length / 3 / 200));
  for (let f = 0; f < n; f += step) {
    if (!a.hand_valid || a.hand_valid[f]) for (const [rel, wr, st] of hands) { w.fromArray(wr, f * 3); for (let i = 0; i < 778; i += 7) { p.fromArray(rel, (f * 778 + i) * 3).multiplyScalar(st).add(w); box.expandByPoint(p); } }
    for (const k of [0, 1]) { const ri = (k * n + f) * 9, ci = (k * n + f) * 3, R = a.rotations, c = a.centers;
      for (let i = 0; i < ov.length; i += os) { const x = ov[i], y = ov[i + 1], z = ov[i + 2]; p.set(R[ri] * x + R[ri + 1] * y + R[ri + 2] * z + c[ci], R[ri + 3] * x + R[ri + 4] * y + R[ri + 5] * z + c[ci + 1], R[ri + 6] * x + R[ri + 7] * y + R[ri + 8] * z + c[ci + 2]); box.expandByPoint(p); } }
    (m.context || []).forEach((o, j) => { const P = a.ctx_poses, q = (j * n + f) * 12, V = a.ctx_vertices, vs = Math.max(1, Math.floor(o.vertex_count / 300));
      for (let i = o.vertex_start; i < o.vertex_start + o.vertex_count; i += vs) { const x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2];
        p.set(P[q] * x + P[q + 1] * y + P[q + 2] * z + P[q + 3], P[q + 4] * x + P[q + 5] * y + P[q + 6] * z + P[q + 7], P[q + 8] * x + P[q + 9] * y + P[q + 10] * z + P[q + 11]); box.expandByPoint(p); } });
  }
  return box;
}

function prepareFollow() {
  // per-frame camera target = centre of the hand, smoothed (moving average, ~0.5 s) so the camera glides;
  // frames without a hand reuse the previous centre. Framing size = 90th percentile of the per-frame hand box.
  const {meta:m} = state.data, n = m.frames, raw = new Float32Array(n * 3), sizes = [];
  let last = null;
  for (let f = 0; f < n; f++) { const b = handPoints(f, new THREE.Box3());
    if (!b.isEmpty()) { last = b.getCenter(new THREE.Vector3()); const s = b.getSize(new THREE.Vector3()); sizes.push(Math.max(s.x, s.y)); }
    if (last) last.toArray(raw, f * 3); else raw[f * 3 + 2] = NaN; }
  const firstValid = [...Array(n).keys()].find(f => !Number.isNaN(raw[f * 3 + 2])) ?? 0;
  for (let f = 0; f < firstValid; f++) raw.copyWithin(f * 3, firstValid * 3, firstValid * 3 + 3);
  const half = Math.max(1, Math.round(m.fps * .25)), sm = new Float32Array(n * 3);
  for (let f = 0; f < n; f++) { let cnt = 0; for (let g = Math.max(0, f - half); g <= Math.min(n - 1, f + half); g++) { for (let d = 0; d < 3; d++) sm[f * 3 + d] += raw[g * 3 + d]; cnt++; } for (let d = 0; d < 3; d++) sm[f * 3 + d] /= cnt; }
  if (state.data.boardIndex !== undefined) {
    state.followWidths = frameWriting(state.data, sm);
  }
  sizes.sort((x, y) => x - y); state.followTargets = sm; state.followSize = sizes.length ? sizes[Math.floor(sizes.length * .9)] : .3;
}

function placeCameras(target, distance) {
  synchronizing = true;
  for (const v of viewers) { v.controls.target.copy(target); v.camera.position.copy(target).add(new THREE.Vector3(0, 0, -Math.max(.12, distance))); v.camera.up.set(0, -1, 0); v.camera.lookAt(target); v.camera.far = Math.max(100, distance * 10); v.camera.updateProjectionMatrix(); v.controls.maxDistance = Math.max(8, distance * 6); v.controls.update(); }
  synchronizing = false; renderAll();
}

function resetView() {
  // follow mode (default): close-up on hand + object that moves with them; otherwise the whole scene over the whole clip.
  if (!state.data) return;
  // The hidden GT canvas can retain its previous layout and skew the Marker zoom.
  const aspect = state.data.boardIndex === undefined
    ? Math.min(...viewers.map(v => v.camera.aspect))
    : Math.min(1, ...viewers.slice(0, 2).map(v => v.el.clientHeight ? v.el.clientWidth / v.el.clientHeight : 1));
  const fov = Math.tan(37 * Math.PI / 360);
  if (state.follow) {
    if (!state.followTargets) prepareFollow();
    const size = state.followWidths?.[state.frame] ?? Math.min(.6, Math.max(.32, state.followSize * 2.2));
    state.followWidth = size;
    placeCameras(new THREE.Vector3().fromArray(state.followTargets, state.frame * 3), Math.max(size, size / aspect) / 2 / fov);
    return;
  }
  const box = sceneBox(); if (box.isEmpty()) return;
  const target = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  placeCameras(target, Math.max(size.y, size.x / aspect) / 2 / fov * 1.12 + size.z / 2);
}

function followFrame() {
  // keep the user's orbit / zoom, translate every camera with the smoothed hand centre
  if (!state.follow || !state.followTargets || !viewers.length) return;
  const t = new THREE.Vector3().fromArray(state.followTargets, state.frame * 3), d = t.clone().sub(viewers[0].controls.target);
  // The Marker framing widens on approach and withdrawal while preserving manual zoom.
  const width = state.followWidths?.[state.frame] ?? state.followWidth;
  const scale = width / state.followWidth;
  if (d.lengthSq() === 0 && scale === 1) return;
  state.followWidth = width;
  synchronizing = true;
  for (const v of viewers) {
    v.controls.target.add(d);
    v.camera.position.add(d);
    if (scale !== 1) v.camera.position.sub(v.controls.target).multiplyScalar(scale).add(v.controls.target);
    v.controls.update();
  }
  synchronizing = false;
}

function setFrame(frame, fromVideo = false) {
  if (!state.data) return; state.frame = Math.max(0, Math.min(state.data.meta.frames - 1, Math.round(Number(frame) || 0)));
  const {meta:m} = state.data, f = state.frame; $('timeline').value = f; $('time-label').textContent = `${(f / m.fps).toFixed(2)} s · frame ${f}`;
  followFrame(); for (const v of viewers) v.update(); drawChart(); if (!fromVideo) seekVideo(f);
}
function seekVideo(frame) { const video = $('rgb-video'); if (!state.data || video.readyState < 1) return; video.currentTime = (frame + .25) / state.data.meta.fps; }
// RGB is the clock for the synchronized 3D panels. Start only after the
// selected clip's geometry is ready and the panels have entered the viewport.
let inView = !('IntersectionObserver' in window), pausedByUser = false;
function syncPlayback() {
  if (!state.data || state.loading) return;
  const shouldPlay = inView && !document.hidden && !pausedByUser;
  if (shouldPlay !== state.playing) setPlaying(shouldPlay);
}
function setPlaying(playing) {
  const was = state.playing; state.playing = playing; $('play').textContent = playing ? '❚❚' : '▶'; $('play').setAttribute('aria-label', playing ? 'pause' : 'play');
  const video = $('rgb-video');
  video.autoplay = playing;
  if (!playing) { video.pause(); if (was && state.data) seekVideo(state.frame); return; }
  const ticket = state.request;
  video.play()?.catch(error => {
    if (ticket !== state.request || !state.playing || error.name === 'AbortError') return;
    setPlaying(false);
    if (error.name !== 'NotAllowedError') setStatus('video playback failed: ' + error.message, true);
  });
}
function bindVideo() {
  const video = $('rgb-video');
  video.defaultMuted = video.muted = true;
  video.playsInline = video.loop = true;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      inView = entries[entries.length - 1].isIntersecting;
      syncPlayback();
    });
    observer.observe(document.querySelector('.grid'));
  }
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('pageshow', syncPlayback);
  video.addEventListener('loadedmetadata', () => {
    if (!state.data || state.loading) return;
    if (state.frame) seekVideo(state.frame);
  });
  video.addEventListener('canplay', () => {
    if (state.playing && video.paused && !document.hidden) setPlaying(true);
  });
  if ('requestVideoFrameCallback' in video) {
    const onFrame = (_, metadata) => { if (state.data && !state.loading && state.playing && !video.seeking) setFrame(Math.round(metadata.mediaTime * state.data.meta.fps), true); video.requestVideoFrameCallback(onFrame); };
    video.requestVideoFrameCallback(onFrame);
  }
}
function tick() {
  const video = $('rgb-video');
  if (!('requestVideoFrameCallback' in video) && state.playing && state.data && !video.seeking && video.readyState >= 2) { const f = Math.min(state.data.meta.frames - 1, Math.floor(video.currentTime * state.data.meta.fps)); if (f !== state.frame) setFrame(f, true); }
  requestAnimationFrame(tick);
}

let curves = [];
function computeCurves() {
  const {a, meta} = state.data;
  curves = ['gt', ...METHODS].map(key => {
    const contact = a[key + '_contact'];
    return Array.from({length:meta.frames}, (_, frame) => {
      let count = 0;
      for (let i = 0; i < 424; i++) count += contact[frame * 424 + i] === 1;
      return count;
    });
  });
}
function drawChart() {
  if (!curves.length || !state.data) return; const canvas = $('chart'), w = canvas.clientWidth, h = 64, dpr = Math.min(2, devicePixelRatio);
  canvas.width = w * dpr; canvas.height = h * dpr; const c = canvas.getContext('2d'); c.scale(dpr, dpr); c.clearRect(0, 0, w, h);
  const max = Math.max(20, ...curves.flat()), n = state.data.meta.frames; const x = f => f / Math.max(1, n - 1) * (w - 2) + 1, y = v => h - 6 - v / max * (h - 14);
  c.strokeStyle = '#e6e6e3'; c.lineWidth = 1; for (const yy of [y(0), y(max / 2), y(max)]) { c.beginPath(); c.moveTo(0, yy); c.lineTo(w, yy); c.stroke(); }
  [['#1f2a37', 1.6, [3, 2]], ['#9aa5b1', 1.2, []], ['#1c5cab', 1.6, []]].forEach(([color, lw, dash], k) => { if (k === 0 && !state.reference) return; c.strokeStyle = color; c.lineWidth = lw; c.setLineDash(dash); c.beginPath(); curves[k].forEach((v, f) => f ? c.lineTo(x(f), y(v)) : c.moveTo(x(f), y(v))); c.stroke(); });
  c.setLineDash([]); c.strokeStyle = '#c0392b'; c.beginPath(); c.moveTo(x(state.frame), 0); c.lineTo(x(state.frame), h); c.stroke();
}

function updateMode(mode) {
  state.mode = mode; document.querySelectorAll('[data-mode]').forEach(el => el.classList.toggle('active', el.dataset.mode === mode));
  const legend = $('legend'); legend.replaceChildren();
  const items = mode === 'gap' ? [[null, 'hand–object gap ≥ 30 mm → 0 mm'], [colors.neutral, 'back of the hand']]
    : mode === 'pred' ? [[null, 'contact probability 0 → 1'], [colors.neutral, 'not evaluated']]
    : mode === 'gt' ? [[colors.positive, 'GT contact'], [colors.negative, 'GT no contact'], [colors.neutral, 'no label']]
    : [[colors.tp, 'correct contact'], [colors.fp, 'false positive'], [colors.fn, 'missed contact'], [colors.negative, 'correct no contact']];
  for (const [color, label] of items) { const sw = document.createElement('span'); sw.className = color ? 'swatch' : 'gradient'; if (color) sw.style.background = color; legend.append(sw, document.createTextNode(label)); }
  for (const v of viewers) v.update();
}

function bindControls() {
  document.querySelectorAll('[data-mode]').forEach(el => el.addEventListener('click', () => updateMode(el.dataset.mode)));
  $('transparent').addEventListener('change', () => { state.transparent = $('transparent').checked; for (const v of viewers) v.update(); });
  $('follow').addEventListener('change', () => { state.follow = $('follow').checked; resetView(); });
  $('trail').addEventListener('change', () => { state.trail = $('trail').checked; for (const v of viewers) v.update(); });
  $('gt-left').addEventListener('change', () => { viewers.at(-1).update(); });
  $('reset-view').addEventListener('click', resetView);
  $('timeline').addEventListener('input', e => setFrame(e.target.value));
  $('play').addEventListener('click', () => {
    if (!state.data || state.loading) return;
    pausedByUser = state.playing;
    setPlaying(!pausedByUser);
  });
  $('speed').addEventListener('change', () => { state.speed = Number($('speed').value); $('rgb-video').playbackRate = state.speed; });
  $('chart').addEventListener('click', e => { if (!state.data) return; const box = e.currentTarget.getBoundingClientRect(); setFrame((e.clientX - box.left) / box.width * (state.data.meta.frames - 1)); });
  window.addEventListener('keydown', e => { if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return; if (e.code === 'Space') { e.preventDefault(); $('play').click(); } if (e.code === 'ArrowRight') setFrame(state.frame + 1); if (e.code === 'ArrowLeft') setFrame(state.frame - 1); });
  window.addEventListener('resize', drawChart);
}

async function boot() {
  try {
    viewers.push(...METHODS.map((key, i) => new Viewer('view-' + key, i)), new GroundTruthViewer('view-gt', METHODS.length));
    bindVideo(); bindControls(); updateMode('pred');
    const params = new URLSearchParams(document.documentElement.dataset.viewerQuery || location.search);
    if (params.get('embed') === '1') document.body.classList.add('embed');
    const catalogs = {self:'data/self/catalog.json'}, catalogUrl = catalogs[params.get('set')] || 'data/catalog.json';
    if (params.get('set') === 'self') {
      document.body.classList.add('no-gt');
      document.querySelector('.side-foot').textContent = 'Metres, camera coordinates (X right, Y down, Z forward). Predicted contact: probability > 0.52.';
    }
    if (params.get('set') === 'self') { const sh = document.querySelector('.side-head'); if (sh) { sh.querySelector('.eyebrow').textContent = 'Our recordings'; const p = sh.querySelector('p'); if (p) p.textContent = 'Four self-recorded videos with synchronized RGB and 3D estimates. Both views share the same camera and scene objects. These recordings have no ground truth.'; } }
    const r = await fetch(catalogUrl + new URL(import.meta.url).search); if (!r.ok) throw Error('clip catalog not found');
    state.catalog = await r.json(); renderList();
    const wanted = params.get('clip');
    const first = state.catalog.clips.find(x => x.id === wanted) || state.catalog.clips[0];
    await loadClip(first); requestAnimationFrame(tick);
  } catch (error) { setStatus('could not start the viewer: ' + error.message, true); console.error(error); }
}
boot();
