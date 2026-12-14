import test from "node:test";
import assert from "node:assert/strict";
import { findReachedCheckpoint, getCheckpointPositions, resolveCheckpointX } from "../src/mechanics/Checkpoint.js";

const level = {
  platforms: [
    { x: 0, width: 400 },
    { x: 500, width: 200 },
    { x: 900, width: 300 },
    { x: 1300, width: 700 }
  ]
};

test("only intermediate platforms create checkpoints", () => {
  assert.deepEqual(getCheckpointPositions(level), [600, 1050]);
});

test("checkpoint respawn accepts only a real checkpoint position", () => {
  assert.equal(resolveCheckpointX(level, 600), 600);
  assert.equal(resolveCheckpointX(level, "1050"), 1050);
  assert.equal(resolveCheckpointX(level, 601), null);
  assert.equal(resolveCheckpointX(level, Number.NaN), null);
});

test("checkpoint activates only when grounded and inside its radius", () => {
  const checkpoints = [{ x: 600 }, { x: 1050 }];
  assert.equal(findReachedCheckpoint(checkpoints, 600, false), null);
  assert.equal(findReachedCheckpoint(checkpoints, 560, true, null, 30), null);
  assert.equal(findReachedCheckpoint(checkpoints, 575, true, null, 30).x, 600);
  assert.equal(findReachedCheckpoint(checkpoints, 600, true).x, 600);
});

test("active checkpoint cannot retrigger and later checkpoint can activate", () => {
  const checkpoints = [{ x: 600 }, { x: 1050 }];
  assert.equal(findReachedCheckpoint(checkpoints, 600, true, 600), null);
  assert.equal(findReachedCheckpoint(checkpoints, 1050, true, 600).x, 1050);
});

test("invalid inputs never activate a checkpoint", () => {
  assert.equal(findReachedCheckpoint([], 600, true), null);
  assert.equal(findReachedCheckpoint([{ x: 600 }], Number.NaN, true), null);
  assert.equal(findReachedCheckpoint([{ x: 600 }], 600, false), null);
});
