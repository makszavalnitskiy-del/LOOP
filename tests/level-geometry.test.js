import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../src/data/levels.js";

test("all twenty levels have continuous platform edges around every bridge gap", () => {
  assert.equal(LEVELS.length, 20);
  assert.deepEqual(LEVELS.map(level => level.id), Array.from({ length: 20 }, (_, index) => index + 1));

  for (const level of LEVELS) {
    const platforms = [...level.platforms].sort((a, b) => a.x - b.x);
    const gaps = [...level.gaps].sort((a, b) => a.x - b.x);
    assert.ok(platforms.length >= 2, `level ${level.id}: expected platforms on both sides`);

    for (const gap of gaps) {
      const left = platforms.find(platform => platform.x + platform.width === gap.x);
      const right = platforms.find(platform => platform.x === gap.x + gap.width);
      assert.ok(left, `level ${level.id}: no platform ends at ${gap.id} start`);
      assert.ok(right, `level ${level.id}: no platform begins at ${gap.id} end`);
      assert.equal(gap.y, level.world.groundY);
      assert.ok(gap.width > 0);
    }
    for (let index = 1; index < platforms.length; index++) {
      assert.ok(platforms[index - 1].x + platforms[index - 1].width <= platforms[index].x,
        `level ${level.id}: platforms overlap`);
    }
  }
});

test("all level objectives, portals, crystals and patrol paths stay inside the world", () => {
  for (const level of LEVELS) {
    const { width, height, groundY } = level.world;
    assert.ok(level.playerStart.x >= 0 && level.playerStart.x < width, `level ${level.id}: player spawn x`);
    assert.ok(level.portal.x >= 0 && level.portal.x + level.portal.width <= width, `level ${level.id}: portal x`);
    assert.ok(level.portal.y >= 0 && level.portal.y + level.portal.height <= height, `level ${level.id}: portal y`);

    for (const gap of level.gaps) {
      const crystal = level.obstacles.find(item => item.type === "crystal" && item.bridgeId === gap.bridgeId);
      assert.ok(crystal, `level ${level.id}: missing crystal for ${gap.bridgeId}`);
    }

    for (const obstacle of level.obstacles) {
      assert.ok(obstacle.x >= 0 && obstacle.x + obstacle.width <= width,
        `level ${level.id}: ${obstacle.id} starts outside horizontal world bounds`);
      if (!obstacle.patrol) continue;
      const { axis, min, max, start } = obstacle.patrol;
      assert.ok(Number.isFinite(min) && Number.isFinite(max) && min <= max,
        `level ${level.id}: ${obstacle.id} has invalid patrol interval`);
      assert.ok(start >= min && start <= max, `level ${level.id}: ${obstacle.id} starts outside patrol interval`);
      if (axis === "x") {
        assert.ok(min >= 0 && max + obstacle.width <= width,
          `level ${level.id}: ${obstacle.id} patrol leaves horizontal world bounds`);
      } else if (axis === "y") {
        assert.ok(min >= 0 && max + obstacle.height <= height,
          `level ${level.id}: ${obstacle.id} patrol leaves vertical world bounds`);
      } else {
        assert.fail(`level ${level.id}: ${obstacle.id} has unknown patrol axis ${axis}`);
      }
    }
  }
});
