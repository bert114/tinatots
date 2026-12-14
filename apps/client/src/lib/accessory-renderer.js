import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { getAccessoryMountPoint, getAccessoryPose, smoothAccessoryPose } from './accessory-pose';

function disposeObject(root) {
  const textures = new Set();
  root.traverse(object => {
    object.geometry?.dispose();
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
      if (!material) continue;
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      material.dispose();
    }
  });
  for (const texture of textures) { texture.image?.close?.(); texture.dispose(); }
}

export async function createAccessoryRenderer(canvas, id, signal) {
  // A cancelled load must never create or destroy a context on the active canvas.
  const model = (await new GLTFLoader().loadAsync(`/accessories/${id}.glb`)).scene;
  if (signal?.aborted) { disposeObject(model); return null; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); }
  catch (error) { disposeObject(model); throw error; }
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10000, 10000);
  camera.position.z = 1000;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 3));
  const light = new THREE.DirectionalLight(0xffffff, 3);
  light.position.set(-1, 2, 4); scene.add(light);
  // Blender assets face -Y with Z up. glTF converts them to +Z front, Y up.
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.position.sub(getAccessoryMountPoint(id, box));
  const mount = new THREE.Group(); mount.add(model); scene.add(mount);
  const faceGeometry = new THREE.BufferGeometry();
  const vertices = new Float32Array(478 * 3);
  faceGeometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  const edges = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
  const triangles = [];
  for (let i = 0; i < edges.length; i += 3) triangles.push(edges[i].start, edges[i].end, edges[i + 1].end);
  faceGeometry.setIndex(triangles);
  const occluder = new THREE.Mesh(faceGeometry, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
  occluder.renderOrder = -1; occluder.frustumCulled = false; scene.add(occluder);
  let prior = null;
  return {
    draw(points, width, height, smooth = true) {
      if (canvas.width !== width || canvas.height !== height) {
        renderer.setSize(width, height, false);
        camera.right = width; camera.bottom = -height; camera.updateProjectionMatrix();
        prior = null;
      }
      const pose = points ? getAccessoryPose(id, points, width, height, size.x) : null;
      mount.visible = Boolean(pose);
      occluder.visible = Boolean(pose);
      if (pose) {
        points.forEach((point, index) => {
          vertices[index * 3] = point.x * width;
          vertices[index * 3 + 1] = -point.y * height;
          vertices[index * 3 + 2] = -point.z * width;
        });
        faceGeometry.attributes.position.needsUpdate = true;
        prior = smooth ? smoothAccessoryPose(pose, prior) : pose;
        mount.position.copy(prior.position);
        mount.quaternion.copy(prior.rotation);
        mount.scale.setScalar(prior.scale);
      } else prior = null;
      renderer.render(scene, camera);
      return Boolean(pose);
    },
    dispose() {
      disposeObject(scene);
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
