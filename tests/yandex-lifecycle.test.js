import test from "node:test";
import assert from "node:assert/strict";
import { YandexSDKManager } from "../src/platform/YandexSDK.js";

test("Yandex platform pause/resume events pause gameplay and audio exactly once", () => {
  const listeners = new Map();
  const calls = [];
  const manager = new YandexSDKManager();
  manager.sdk = {
    on(name, callback) {
      listeners.set(name, callback);
      return () => listeners.delete(name);
    }
  };
  manager.setAudioHandlers(() => calls.push("audio-pause"), () => calls.push("audio-resume"));
  manager.setLifecycleHandlers(() => calls.push("game-pause"), () => calls.push("game-resume"));
  assert.equal(manager.bindPlatformEvents(), true);
  assert.equal(manager.bindPlatformEvents(), false);

  listeners.get("game_api_pause")();
  listeners.get("game_api_pause")();
  assert.deepEqual(calls, ["audio-pause", "game-pause"]);
  assert.equal(manager.platformPaused, true);

  listeners.get("game_api_resume")();
  listeners.get("game_api_resume")();
  assert.deepEqual(calls, ["audio-pause", "game-pause", "audio-resume", "game-resume"]);
  assert.equal(manager.platformPaused, false);

  manager.destroy();
  assert.equal(listeners.size, 0);
});

test("late lifecycle registration immediately pauses a game when the platform is already paused", () => {
  const manager = new YandexSDKManager();
  const calls = [];
  manager.platformPaused = true;
  manager.setAudioHandlers(() => calls.push("audio-pause"), () => calls.push("audio-resume"));
  manager.setLifecycleHandlers(() => calls.push("game-pause"), () => calls.push("game-resume"));
  assert.deepEqual(calls, ["audio-pause", "game-pause"]);
});
