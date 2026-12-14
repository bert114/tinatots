import { Matrix4, Quaternion, Vector3 } from 'three';

// MediaPipe depth is expressed in units of image width.
export function landmarkToPixel(point, width, height) {
  return new Vector3(point.x * width, -point.y * height, -point.z * width);
}

// These are the mounting points of the shipped models within their glTF bounds.
// The glasses mount between the lenses at the front. The hat mounts at the seat of the crown.
export function getAccessoryMountPoint(id, bounds) {
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  if (id === 'cowboy-hat') {
    center.y = bounds.min.y + size.y * .12;
  } else {
    center.z = bounds.max.z - size.z * .035;
  }
  return center;
}

export function getAccessoryPose(id, points, width, height, modelWidth) {
  const pixel = index => landmarkToPixel(points[index], width, height);
  const leftCorner = pixel(33);
  const rightCorner = pixel(263);
  const forehead = pixel(10);
  const eyeLine = rightCorner.clone().sub(leftCorner);
  const faceWidth = pixel(234).distanceTo(pixel(454));
  const vertical = forehead.clone().sub(pixel(152));
  const normal = new Vector3().crossVectors(eyeLine, vertical);
  if (!Number.isFinite(faceWidth) || faceWidth < 1 || eyeLine.lengthSq() < 1 || normal.lengthSq() < 1) {
    return null;
  }
  const horizontal = eyeLine.normalize();
  normal.normalize();
  const up = vertical.crossVectors(normal, horizontal).normalize();
  const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(horizontal, up, normal));
  let position;
  let mountedWidth;
  if (id === 'cowboy-hat') {
    position = forehead.addScaledVector(up, .14 * faceWidth).addScaledVector(normal, -.28 * faceWidth);
    mountedWidth = 1.85 * faceWidth;
  } else {
    const eyeCenter = leftCorner.add(rightCorner).add(pixel(133)).add(pixel(362)).multiplyScalar(.25);
    const bridge = pixel(168);
    // Align vertically with both lenses and take depth from the nose bridge.
    position = eyeCenter.addScaledVector(normal, bridge.sub(eyeCenter).dot(normal) + .015 * faceWidth);
    mountedWidth = 1.05 * faceWidth;
  }
  return { position, rotation, scale: mountedWidth / modelWidth, faceWidth };
}

export function smoothAccessoryPose(pose, previous) {
  if (!previous || previous.position.distanceTo(pose.position) >= pose.faceWidth * .5) return pose;
  return {
    ...pose,
    position: pose.position.lerp(previous.position, .3),
    rotation: pose.rotation.slerp(previous.rotation, .3),
    scale: pose.scale * .7 + previous.scale * .3,
  };
}
