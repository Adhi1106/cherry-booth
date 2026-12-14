import { describe, expect, it } from 'vitest';
import { pickPoses, poseIdeas } from '../../src/options.js';

describe('pose prompts', () => {
  it('gives one prompt per shot for any shot count and vibe', () => {
    for (const vibe of [...Object.keys(poseIdeas), 'Mixed vibe']) {
      for (const count of [1, 2, 3, 4, 9]) {
        const poses = pickPoses(vibe, count, Object.values(poseIdeas).flat().slice(0, 20));
        expect(poses).toHaveLength(count);
        for (const pose of poses) expect(typeof pose).toBe('string');
      }
    }
  });

  it('avoids the prompts used last time', () => {
    const recent = poseIdeas.Cute.slice(0, 3);
    for (let round = 0; round < 20; round += 1) {
      for (const pose of pickPoses('Cute', 3, recent)) expect(recent).not.toContain(pose);
    }
  });

  it('mixes vibes when asked', () => {
    const poses = pickPoses('Mixed vibe', 3);
    const groups = poses.map(pose => Object.keys(poseIdeas).find(key => poseIdeas[key].includes(pose)));
    expect(new Set(groups).size).toBe(3);
  });
});
