import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FaceLandmarker } from '@mediapipe/tasks-vision';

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
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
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
  const vec = p => new THREE.Vector3(p.x, -p.y, -p.z);
  let prior = null;
  return {
    draw(points, width, height, smooth = true) {
      if (canvas.width !== width || canvas.height !== height) {
        renderer.setSize(width, height, false);
        camera.right = width; camera.bottom = -height; camera.updateProjectionMatrix();
      }
      mount.visible = Boolean(points);
      occluder.visible = Boolean(points);
      if (points) {
        const pixel = i => vec({ x: points[i].x * width, y: points[i].y * height, z: points[i].z * width });
        const left = pixel(33), right = pixel(263), nose = pixel(168);
        const x = right.clone().sub(left).normalize();
        const y = pixel(10).sub(pixel(152)).normalize();
        const z = new THREE.Vector3().crossVectors(x, y).normalize();
        y.crossVectors(z, x).normalize();
        const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
        const faceWidth = pixel(234).distanceTo(pixel(454));
        points.forEach((p, i) => { vertices[i * 3] = p.x * width; vertices[i * 3 + 1] = -p.y * height; vertices[i * 3 + 2] = -p.z * width - faceWidth * .03; });
        faceGeometry.attributes.position.needsUpdate = true;
        const scale = faceWidth * (id === 'cowboy-hat' ? 1.85 : 1.05) / size.x;
        const position = id === 'cowboy-hat'
          ? pixel(10).addScaledVector(y, faceWidth * .12 + size.y * scale / 2)
          : nose.addScaledVector(y, -.03 * faceWidth).addScaledVector(z, -size.z * scale / 2 + .04 * faceWidth);
        if (smooth && prior && prior.position.distanceTo(position) < faceWidth * .5) {
          position.lerp(prior.position, .35); rotation.slerp(prior.rotation, .35);
        }
        mount.position.copy(position); mount.quaternion.copy(rotation); mount.scale.setScalar(scale);
        prior = { position: position.clone(), rotation: rotation.clone() };
      } else prior = null;
      renderer.render(scene, camera);
    },
    dispose() {
      disposeObject(scene);
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
