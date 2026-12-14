import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../src/data/levels.js";

function level(id) {
  return LEVELS.find(item => item.id === id);
}

test("level 14 has a reachable resonance lock connected to its moving crystal", () => {
  const item = level(14);
  assert.equal(item.sensors.length, 1);
  const sensor = item.sensors[0];
  const crystal = item.obstacles.find(obstacle => obstacle.id === sensor.crystalId);
  const gate = item.obstacles.find(obstacle => obstacle.id === sensor.targetObstacleId);
  assert.ok(crystal?.patrol, "the lock must use the moving crystal");
  assert.equal(gate?.type, "barrier");
  assert.equal(gate.sensorId, sensor.id);
  assert.ok(item.hintSteps.some(step => step.action === "charge-sensor" && step.sensorId === sensor.id));
  assert.ok(item.hintSteps.some(step => step.action === "build-bridge" && step.gapId === crystal.gapId));
});

test("level 18 has two independent sensor-and-gate objectives", () => {
  const item = level(18);
  assert.equal(item.sensors.length, 2);
  assert.equal(item.obstacles.filter(obstacle => obstacle.type === "barrier" && obstacle.sensorId).length, 2);
  for (const sensor of item.sensors) {
    const crystal = sensor.crystalId
      ? item.obstacles.find(obstacle => obstacle.id === sensor.crystalId)
      : null;
    const gate = item.obstacles.find(obstacle => obstacle.id === sensor.targetObstacleId);
    if (sensor.requiresCompanion) {
      assert.equal(sensor.type, "companion-sensor");
      assert.equal(sensor.crystalId, undefined);
    } else {
      assert.ok(crystal, `missing crystal for ${sensor.id}`);
    }
    assert.ok(gate, `missing gate for ${sensor.id}`);
    assert.equal(gate.sensorId, sensor.id);
    assert.ok(item.hintSteps.some(step => step.action === "charge-sensor" && step.sensorId === sensor.id));
  }
  assert.equal(item.sensors[1].requiresCompanion, true);
  assert.equal(item.sensors[1].requiredHold, 1500);
});

test("resonance sensors and gates stay inside their level worlds", () => {
  for (const id of [14, 18]) {
    const item = level(id);
    for (const sensor of item.sensors) {
      assert.ok(sensor.x >= 0 && sensor.x + sensor.width <= item.world.width);
      assert.ok(sensor.y >= 0 && sensor.y + sensor.height <= item.world.height);
      assert.ok(sensor.requiredHold >= 500 && sensor.requiredHold <= 1500);
    }
    for (const gate of item.obstacles.filter(obstacle => obstacle.sensorId)) {
      assert.ok(gate.x >= 0 && gate.x + gate.width <= item.world.width);
      assert.equal(gate.y + gate.height, item.world.groundY);
    }
  }
});
