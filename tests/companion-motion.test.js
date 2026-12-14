import test from "node:test";
import assert from "node:assert/strict";
import { getCompanionMotion } from "../src/mechanics/CompanionMotion.js";

test("moving companion uses a bounded hop and coordinated body lean", () => {
  const samples = Array.from({ length: 80 }, (_, index) => getCompanionMotion(index * 16, true));
  assert.ok(samples.every(sample => sample.hop >= 0 && sample.hop <= 4.5));
  assert.ok(samples.every(sample => Math.abs(sample.tilt) <= 2.4));
  assert.ok(samples.some(sample => sample.hop > 4));
  assert.ok(samples.some(sample => sample.tilt > 2));
  assert.ok(samples.some(sample => sample.tilt < -2));
});

test("idle companion breathes subtly without walking or hopping", () => {
  const samples = Array.from({ length: 40 }, (_, index) => getCompanionMotion(index * 20, false));
  assert.ok(samples.every(sample => Math.abs(sample.hop) <= 0.7));
  assert.ok(samples.every(sample => Math.abs(sample.tilt) <= 0.5));
  assert.ok(samples.every(sample => sample.pawStride === 0));
  assert.ok(samples.every(sample => sample.scaleX === 1 && sample.scaleY === 1));
});

test("locomotion compression and paw stride remain finite", () => {
  for (const time of [0, 78, 105, 420, 1200, Number.NaN]) {
    const sample = getCompanionMotion(time, true);
    for (const value of Object.values(sample)) assert.ok(Number.isFinite(value));
    assert.ok(sample.scaleX >= 1 && sample.scaleX <= 1.055);
    assert.ok(sample.scaleY <= 1 && sample.scaleY >= 0.96);
    assert.ok(Math.abs(sample.pawStride) <= 1);
  }
});
