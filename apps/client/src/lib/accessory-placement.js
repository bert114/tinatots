export function selectAccessoryFace(faces, previous = null, width = 1, height = 1, aspect = null) {
  const visibleWidth = aspect && width / height > aspect ? aspect * height / width : 1;
  const visibleHeight = aspect && width / height < aspect ? width / aspect / height : 1;
  const x0 = (1 - visibleWidth) / 2;
  const y0 = (1 - visibleHeight) / 2;
  const candidates = faces.map((points) => {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const left = Math.max(x0, Math.min(...xs)), right = Math.min(1 - x0, Math.max(...xs));
    const top = Math.max(y0, Math.min(...ys)), bottom = Math.min(1 - y0, Math.max(...ys));
    return { points, x: (left + right) / 2, y: (top + bottom) / 2,
      area: Math.max(0, right - left) * Math.max(0, bottom - top) };
  }).filter(face => face.area > 0.002);
  candidates.sort((a, b) => b.area - a.area || Math.hypot(a.x - .5, a.y - .5) - Math.hypot(b.x - .5, b.y - .5));
  if (!candidates.length) return null;
  if (!previous) return { ...candidates[0], challengerFrames: 0, switched: true };
  const nearest = [...candidates].sort((a,b) => Math.hypot(a.x-previous.x,a.y-previous.y)-Math.hypot(b.x-previous.x,b.y-previous.y))[0];
  const current = Math.hypot(nearest.x - previous.x, nearest.y - previous.y) < .12 ? nearest : null;
  const best = candidates[0];
  if (!current || current === best) return { ...(current || best), challengerFrames: 0, switched: !current };
  const frames = best.area > current.area * 1.35 ? (previous.challengerFrames || 0) + 1 : 0;
  return { ...(frames >= 5 ? best : current), challengerFrames: frames >= 5 ? 0 : frames, switched: frames >= 5 };
}
