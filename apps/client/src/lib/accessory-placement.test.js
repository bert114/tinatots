import { describe, expect, it } from 'vitest';
import { selectAccessoryFace } from './accessory-placement';
const face = (x, size) => [{ x: x - size / 2, y: .5 - size / 2 }, { x: x + size / 2, y: .5 + size / 2 }];
describe('accessory target selection', () => {
  it('picks largest visible face, independent of detection order', () => {
    const a = face(.2,.15), b = face(.6,.3);
    expect(selectAccessoryFace([a,b]).points).toBe(b);
    expect(selectAccessoryFace([b,a]).points).toBe(b);
  });
  it('keeps the target through near ties and requires sustained growth before switching', () => {
    let target = selectAccessoryFace([face(.2,.25),face(.7,.2)]);
    target = selectAccessoryFace([face(.7,.26),face(.2,.25)],target);
    expect(target.x).toBeCloseTo(.2);
    for(let i=0;i<5;i++) target=selectAccessoryFace([face(.2,.25),face(.7,.35)],target);
    expect(target.x).toBeCloseTo(.7);
  });
  it('ignores faces outside the visible crop and clears a lost face', () => {
    expect(selectAccessoryFace([face(.1,.15)],null,1920,1080,1)).toBeNull();
    expect(selectAccessoryFace([],selectAccessoryFace([face(.5,.2)]))).toBeNull();
  });
});
