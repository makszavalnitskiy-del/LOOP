import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS, CHAPTERS } from "../src/data/levels.js";

test("every level has correct chapter metadata and complete bridge-crystal wiring", () => {
  assert.equal(LEVELS.length, 20);
  for (const level of LEVELS) {
    const expectedChapter = Math.ceil(level.id / 5);
    assert.equal(level.chapter, expectedChapter, `level ${level.id}: chapter number`);
    assert.equal(level.chapterKey, CHAPTERS[expectedChapter - 1].key, `level ${level.id}: chapter key`);
    assert.equal(level.companionAvailable, level.id >= 10, `level ${level.id}: companion unlock`);
    assert.ok(level.gaps.length > 0, `level ${level.id}: has no bridge gaps`);

    const bridgeIds = new Set();
    for (const gap of level.gaps) {
      assert.ok(gap.bridgeId, `level ${level.id}: ${gap.id} missing bridge ID`);
      assert.ok(!bridgeIds.has(gap.bridgeId), `level ${level.id}: duplicate bridge ID ${gap.bridgeId}`);
      bridgeIds.add(gap.bridgeId);
      const crystals = level.obstacles.filter(item => item.type === "crystal" && item.bridgeId === gap.bridgeId);
      assert.equal(crystals.length, 1, `level ${level.id}: gap ${gap.id} must have exactly one linked crystal`);
      const hasBridgeHint = level.hintSteps?.some(step => step.action === "build-bridge" && step.gapId === gap.id) ||
        (level.gaps.length === 1 && Number.isFinite(level.hintPosition?.x) && Number.isFinite(level.hintPosition?.y));
      assert.ok(hasBridgeHint, `level ${level.id}: missing bridge hint for ${gap.id}`);
    }
  }
});

test("every sensor is linked to a valid gate and its hint solution", () => {
  for (const level of LEVELS) {
    const sensorIds = new Set();
    for (const sensor of level.sensors ?? []) {
      assert.ok(sensor.id && !sensorIds.has(sensor.id), `level ${level.id}: missing or duplicate sensor ID`);
      sensorIds.add(sensor.id);
      assert.ok(sensor.requiredHold >= 500 && sensor.requiredHold <= 5000,
        `level ${level.id}: invalid hold time for ${sensor.id}`);
      assert.ok(sensor.x >= 0 && sensor.y >= 0 &&
        sensor.x + sensor.width <= level.world.width &&
        sensor.y + sensor.height <= level.world.height,
        `level ${level.id}: sensor ${sensor.id} is outside world bounds`);

      const gate = level.obstacles.find(item => item.id === sensor.targetObstacleId);
      assert.equal(gate?.type, "barrier", `level ${level.id}: sensor ${sensor.id} has no target barrier`);
      assert.equal(gate?.sensorId, sensor.id, `level ${level.id}: gate/sensor link mismatch for ${sensor.id}`);
      assert.ok(level.hintSteps?.some(step => step.action === "charge-sensor" && step.sensorId === sensor.id),
        `level ${level.id}: missing sensor hint for ${sensor.id}`);

      if (sensor.crystalId) {
        assert.ok(level.obstacles.some(item => item.id === sensor.crystalId && item.type === "crystal"),
          `level ${level.id}: sensor ${sensor.id} references missing crystal`);
      }
      if (sensor.requiresCompanion) {
        assert.equal(sensor.type, "companion-sensor", `level ${level.id}: companion sensor has wrong type`);
        assert.ok(level.companionAvailable, `level ${level.id}: companion sensor appears before Pushi unlock`);
      }
    }
  }
});
