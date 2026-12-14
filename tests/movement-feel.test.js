import test from "node:test";
import assert from "node:assert/strict";
import { getJumpReleaseVelocity, JUMP_RELEASE_MULTIPLIER, JUMP_RELEASE_THRESHOLD } from "../src/mechanics/MovementFeel.js";

test("releasing jump early shortens an upward arc", () => {
  const result = getJumpReleaseVelocity(-440);
  assert.equal(result.cut, true);
  assert.equal(result.velocityY, -440 * JUMP_RELEASE_MULTIPLIER);
  assert.ok(result.velocityY > -440);
});

test("jump release does not alter a low upward speed or falling motion", () => {
  for (const velocity of [-100, 0, 120, 480]) {
    const result = getJumpReleaseVelocity(velocity);
    assert.equal(result.cut, false);
    assert.equal(result.velocityY, velocity);
  }
  assert.equal(getJumpReleaseVelocity(JUMP_RELEASE_THRESHOLD).cut, false);
});

test("jump release can only cut an arc once", () => {
  const result = getJumpReleaseVelocity(-300, true);
  assert.equal(result.cut, false);
  assert.equal(result.velocityY, -300);
});

test("invalid vertical velocity is handled safely", () => {
  assert.deepEqual(getJumpReleaseVelocity(Number.NaN), { velocityY: 0, cut: false });
});
