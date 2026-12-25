// A rigged figure from assets/ual1_standard.glb (Quaternius Universal Animation Library, CC0), drawn as a flat silhouette.
// Poses are set from clip name and clip time, never from elapsed time, so any frame can be rendered on its own.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const loadFigures = () => new GLTFLoader().loadAsync('./assets/ual1_standard.glb');

const INK = new THREE.MeshBasicMaterial({ color: 0x0b0908 });
const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), want = new THREE.Vector3();
const q = new THREE.Quaternion(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();

// hat: 0 none, otherwise the height of the crown in metres (0.1 a worker's hat, 0.2 a top hat).
export function actor(gltf, scene, { hat = 0.1, material = INK } = {}) {
  const root = SkeletonUtils.clone(gltf.scene);
  const bones = {};
  root.traverse((o) => {
    if (o.isSkinnedMesh) { o.material = material; o.frustumCulled = false; }
    else if (o.isMesh) o.visible = false;
    if (o.isBone) bones[o.name] = o;
  });
  root.rotation.order = 'YXZ';
  scene.add(root);
  root.updateMatrixWorld(true);

  // Things fixed to a bone are placed in the rest pose, where the figure stands upright at the origin.
  function attach(bone, mesh, x, y, z) {
    bones[bone].getWorldQuaternion(wq);
    mesh.quaternion.copy(wq.invert());
    mesh.position.copy(bones[bone].worldToLocal(bones[bone].getWorldPosition(a).add(b.set(x, y, z))));
    mesh.material = material;
    bones[bone].add(mesh);
    return mesh;
  }
  if (hat) {
    attach('Head', new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, hat, 10)), 0, 0.2 + hat / 2, 0.01);
    attach('Head', new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 12)), 0, 0.2, 0.01);
  }
  // A frock coat, as two pieces that follow the chest and the hips: it hides the mannequin's build and reads as 1860s dress.
  const restY = (bone) => bones[bone].getWorldPosition(a).y;
  const chest = attach('spine_02', new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.46, 8)), 0, 1.2 - restY('spine_02'), 0);
  const skirt = attach('pelvis', new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.46, 8)), 0, 0.8 - restY('pelvis'), 0);
  for (const piece of [chest, skirt]) piece.geometry.scale(1, 1, 0.72);

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  const get = (name) => {
    if (!actions[name]) {
      const clip = THREE.AnimationClip.findByName(gltf.animations, name);
      if (!clip) throw new Error(`no clip ${name}`);
      actions[name] = mixer.clipAction(clip);
      actions[name].play();
      actions[name].setEffectiveWeight(0);
    }
    return actions[name];
  };
  const set = (name, time, weight) => {
    const action = get(name), len = action.getClip().duration;
    action.time = name.endsWith('_Loop') ? ((time % len) + len) % len : Math.min(Math.max(time, 0), len - 0.001);
    action.setEffectiveWeight(weight);
  };

  const self = {
    root, bones, attach, coat: [chest, skirt],
    // pose('Walk_Loop', t) or, to blend, pose('Walk_Loop', t, 'Idle_Loop', t, 0.3)
    pose(name, time, name2, time2, k = 0) {
      for (const key in actions) actions[key].setEffectiveWeight(0);
      set(name, time, name2 ? 1 - k : 1);
      if (name2) set(name2, time2, k);
      mixer.update(0);
      root.updateMatrixWorld(true);
      return self;
    },
    // Turns a bone so that it points from its joint towards a point in the world. Call after pose().
    aim(bone, child, target, amount = 1) {
      const B = bones[bone];
      B.getWorldPosition(a); bones[child].getWorldPosition(b);
      d.subVectors(b, a).normalize(); want.subVectors(target, a).normalize();
      q.setFromUnitVectors(d, want);
      B.getWorldQuaternion(wq).premultiply(q);
      B.parent.getWorldQuaternion(pq);
      B.quaternion.slerp(pq.invert().multiply(wq), amount);
      B.updateMatrixWorld(true);
      return self;
    },
    reach(side, target, amount = 1) {
      return self.aim(`upperarm_${side}`, `lowerarm_${side}`, target, amount).aim(`lowerarm_${side}`, `hand_${side}`, target, amount);
    },
    // turn: which way it faces (0 is +z). lean: tipped forward, or for a figure lying on its back, head raised.
    at(x, y, z, turn = 0, lean = 0) { root.position.set(x, y, z); root.rotation.set(lean, turn, 0); return self; },
  };
  return self;
}
