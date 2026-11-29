import test from "node:test";
import assert from "node:assert/strict";
import { AMBIENT_SCORE } from "../src/audio/SoundFX.js";

test("ambient score evolves through distinct harmonic states without a repeating loop", () => {
  assert.ok(AMBIENT_SCORE.length >= 12);
  const chords = AMBIENT_SCORE.map(step => step.notes.join(","));
  assert.equal(new Set(chords).size, chords.length, "each score step must use a distinct chord voicing");
  for (let index = 1; index < chords.length; index++) {
    assert.notEqual(chords[index], chords[index - 1]);
  }
});

test("every ambient score step has safe frequencies and a quiet melodic note", () => {
  for (const [index, step] of AMBIENT_SCORE.entries()) {
    assert.equal(step.notes.length, 4, `step ${index} must define four sustained voices`);
    assert.ok(step.notes.every(value => Number.isFinite(value) && value >= 40 && value <= 250));
    assert.ok(Number.isFinite(step.melody) && step.melody >= 250 && step.melody <= 600);
    assert.ok(Number.isFinite(step.filter) && step.filter >= 400 && step.filter <= 900);
  }
});
