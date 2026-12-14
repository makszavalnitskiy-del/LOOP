import test from "node:test";
import assert from "node:assert/strict";
import { AMBIENT_SCORE, AMBIENT_CHAPTER_SETTINGS, getAmbientChapterIndex, getNextAmbientScoreIndex } from "../src/audio/SoundFX.js";

test("ambient score evolves through distinct harmonic states before completing its long loop", () => {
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


test("audio engine retries browser audio unlock after a real user gesture and cleans up listeners", async () => {
  const previous = {
    window: Object.getOwnPropertyDescriptor(globalThis, "window"),
    document: Object.getOwnPropertyDescriptor(globalThis, "document"),
    localStorage: Object.getOwnPropertyDescriptor(globalThis, "localStorage")
  };
  const makeTarget = () => {
    const listeners = new Map();
    return {
      listeners,
      addEventListener(name, callback) { listeners.set(name, callback); },
      removeEventListener(name, callback) {
        if (listeners.get(name) === callback) listeners.delete(name);
      }
    };
  };
  const fakeWindow = makeTarget();
  const fakeDocument = Object.assign(makeTarget(), { hidden: false });
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  Object.defineProperty(globalThis, "document", { configurable: true, value: fakeDocument });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: { getItem: () => null, setItem: () => {} }
  });

  try {
    const { SoundFX } = await import("../src/audio/SoundFX.js");
    const sound = new SoundFX();
    assert.equal(typeof fakeWindow.listeners.get("pointerdown"), "function");
    assert.equal(typeof fakeWindow.listeners.get("keydown"), "function");
    assert.equal(typeof fakeWindow.listeners.get("touchstart"), "function");
    sound.destroy();
    assert.equal(fakeWindow.listeners.has("pointerdown"), false);
    assert.equal(fakeWindow.listeners.has("keydown"), false);
    assert.equal(fakeWindow.listeners.has("touchstart"), false);
  } finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test("ambient score loops back to its opening state after all sixteen steps", () => {
  assert.equal(getNextAmbientScoreIndex(AMBIENT_SCORE.length - 1), 0);
  assert.equal(getNextAmbientScoreIndex(0), 1);
  assert.equal(getNextAmbientScoreIndex(AMBIENT_SCORE.length), 1);
});

test("each of the four chapters has its own restrained ambient atmosphere", () => {
  assert.equal(AMBIENT_CHAPTER_SETTINGS.length, 4);
  assert.deepEqual(
    [0, 4, 5, 9, 10, 14, 15, 19].map(getAmbientChapterIndex),
    [0, 0, 1, 1, 2, 2, 3, 3]
  );
  for (const [index, settings] of AMBIENT_CHAPTER_SETTINGS.entries()) {
    assert.equal(settings.notes.length, 4, `chapter ${index + 1} must define four voices`);
    assert.ok(settings.notes.every(value => Number.isFinite(value) && value >= 40 && value <= 250));
    assert.ok(settings.filter >= 400 && settings.filter <= 900);
    assert.ok(settings.pulse > 0 && settings.pulse <= 0.03);
    assert.ok(settings.modulation > 0 && settings.modulation <= 0.02);
  }
});
