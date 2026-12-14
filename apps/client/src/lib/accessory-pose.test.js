import { describe, expect, it } from 'vitest';
import { Box3, Euler, Quaternion, Vector3 } from 'three';
import { getAccessoryMountPoint, getAccessoryPose, smoothAccessoryPose } from './accessory-pose';

const landmarks = {
  10: [0, 42, -12],
  33: [-37, 0, -3],
  133: [-13, 0, 4],
  152: [0, -50, -12],
  168: [0, 3, 12],
  234: [-50, -10, -15],
  263: [37, 0, -3],
  362: [13, 0, 4],
  454: [50, -10, -15],
};
const radians = degrees => degrees * Math.PI / 180;
const origin = new Vector3(320, -240, 0);

function makeFace({ pitch = 0, yaw = 0, roll = 0, scale = 1, width = 640, height = 480 } = {}) {
  const rotation = new Quaternion().setFromEuler(new Euler(radians(pitch), radians(yaw), radians(roll)));
  const points = [];
  for (const [index, coordinates] of Object.entries(landmarks)) {
    const point = new Vector3(...coordinates).multiplyScalar(scale).applyQuaternion(rotation).add(origin);
    points[index] = { x: point.x / width, y: -point.y / height, z: -point.z / width };
  }
  return { points, rotation };
}

describe('3D accessory fit', () => {
  it.each([
    ['sunglasses', [0, 0, 13.5], 105],
    ['cowboy-hat', [0, 56, -40], 185],
  ])('keeps the %s mount attached through 3D turns', (id, anchor, fittedWidth) => {
    for (const angles of [{}, { yaw: -45 }, { yaw: 45 }, { pitch: -25 }, { pitch: 25 }, { roll: 20 }, { yaw: 40, pitch: 20, roll: -15 }]) {
      for (const scale of [.6, 1, 1.4]) {
        const { points, rotation } = makeFace({ ...angles, scale });
        const pose = getAccessoryPose(id, points, 640, 480, 100);
        const expected = new Vector3(...anchor).multiplyScalar(scale).applyQuaternion(rotation).add(origin);
        expect(pose.position.distanceTo(expected)).toBeLessThan(.0001);
        expect(pose.rotation.angleTo(rotation)).toBeLessThan(.0001);
        expect(pose.scale * 100).toBeCloseTo(fittedWidth * scale);
      }
    }
  });

  it('uses the model front for glasses and the seat of the crown for the hat', () => {
    const bounds = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 2, 1));
    const glasses = getAccessoryMountPoint('sunglasses', bounds);
    expect(glasses.distanceTo(new Vector3(0, 1, .93))).toBeLessThan(.0001);
    expect(getAccessoryMountPoint('cowboy-hat', bounds).toArray()).toEqual([0, .24, 0]);
  });

  it('smooths position, rotation and scale and skips smoothing on reacquisition', () => {
    const prior = getAccessoryPose('sunglasses', makeFace().points, 640, 480, 100);
    const next = () => getAccessoryPose('sunglasses', makeFace({ yaw: 20, scale: 1.2 }).points, 640, 480, 100);
    const target = next();
    const smoothed = smoothAccessoryPose(next(), prior);
    expect(smoothed.position.distanceTo(target.position)).toBeCloseTo(prior.position.distanceTo(target.position) * .3);
    expect(smoothed.rotation.angleTo(target.rotation)).toBeCloseTo(radians(6));
    expect(smoothed.scale).toBeCloseTo(1.197);
    expect(smoothAccessoryPose(target, null)).toBe(target);
  });

  it('rejects a collapsed face instead of drawing an invalid pose', () => {
    const { points } = makeFace({ scale: 0 });
    expect(getAccessoryPose('sunglasses', points, 640, 480, 100)).toBeNull();
  });
});
