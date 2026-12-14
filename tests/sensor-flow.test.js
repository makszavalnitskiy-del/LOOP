import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../src/data/levels.js";
import { ShadowProjection } from "../src/mechanics/shadows/ShadowProjection.js";

const crystalsFor = level => level.obstacles.filter(item => item.type === "crystal");

test("shadow sensors do not begin pre-charged at the default lamp position", () => {
  const precharged = [];
  for (const level of LEVELS) {
    for (const sensor of level.sensors ?? []) {
      if (sensor.requiresCompanion) continue;
      const assigned = sensor.crystalId
        ? crystalsFor(level).filter(crystal => crystal.id === sensor.crystalId)
        : crystalsFor(level);
      for (const crystal of assigned) {
        const projection = ShadowProjection.calculate({
          lightX: level.lampStart.x,
          lightY: level.lampStart.y,
          obstacle: crystal,
          groundY: level.world.groundY,
          gapStart: 0,
          gapEnd: level.world.width
        });
        if (ShadowProjection.intersectsRect(projection.polygon, sensor)) {
          precharged.push(`level ${level.id}/${sensor.id} by ${crystal.id}`);
        }
      }
    }
  }
  const suggestions = LEVELS.flatMap(level => (level.sensors ?? []).filter(sensor => !sensor.requiresCompanion).map(sensor => {
    const source = sensor.crystalId
      ? crystalsFor(level).find(crystal => crystal.id === sensor.crystalId)
      : crystalsFor(level)[0];
    const gap = level.gaps.find(item => item.bridgeId === source?.bridgeId);
    let solution = null;
    if (source && gap) {
      outer: for (let y = level.lampBounds.minY; y <= level.lampBounds.maxY; y += 4) {
        for (let x = level.lampBounds.minX; x <= level.lampBounds.maxX; x += 4) {
          const projection = ShadowProjection.calculate({
            lightX: x, lightY: y, obstacle: source, groundY: level.world.groundY,
            gapStart: gap.x, gapEnd: gap.x + gap.width
          });
          if (projection.fullCoverage) { solution = projection; break outer; }
        }
      }
    }
    let placement = null;
    if (solution) {
      outer: for (let y = level.world.groundY - sensor.height - 20; y >= 300; y -= 4) {
        const minX = gap ? gap.x : 0;
        const maxX = gap ? gap.x + gap.width - sensor.width : level.world.width - sensor.width;
        for (let x = minX; x <= maxX; x += 4) {
          const rect = { ...sensor, x, y };
          if (crystalsFor(level).some(crystal =>
            x < crystal.x + crystal.width && x + sensor.width > crystal.x &&
            y < crystal.y + crystal.height && y + sensor.height > crystal.y)) continue;
          const initialCovered = crystalsFor(level).some(crystal => {
            const initial = ShadowProjection.calculate({
              lightX: level.lampStart.x, lightY: level.lampStart.y, obstacle: crystal,
              groundY: level.world.groundY, gapStart: 0, gapEnd: level.world.width
            });
            return ShadowProjection.intersectsRect(initial.polygon, rect);
          });
          if (initialCovered) continue;
          if (ShadowProjection.intersectsRect(solution.polygon, rect)) {
            placement = { x, y }; break outer;
          }
        }
      }
    }
    return `level ${level.id}/${sensor.id}: ${placement ? `(${placement.x}, ${placement.y})` : "no placement"}`;
  }));
  assert.deepEqual(precharged, [],
    `Sensors already receive shadow at spawn and can open gates without player input: ${precharged.join(", ")}. Safe lamp positions: ${suggestions.join("; ")} `);
});

test("every sensor is linked to exactly one existing barrier and has a valid activation mode", () => {
  for (const level of LEVELS) {
    const sensorIds = new Set();
    for (const sensor of level.sensors ?? []) {
      assert.ok(sensor.id && !sensorIds.has(sensor.id), `level ${level.id}: duplicate sensor id ${sensor.id}`);
      sensorIds.add(sensor.id);
      assert.ok(sensor.width > 0 && sensor.height > 0, `level ${level.id}: invalid sensor bounds`);
      assert.ok(sensor.requiredHold >= 500, `level ${level.id}: sensor hold is too short`);
      const gate = level.obstacles.find(item => item.id === sensor.targetObstacleId);
      assert.ok(gate, `level ${level.id}: ${sensor.id} has no target gate`);
      assert.equal(gate.type, "barrier", `level ${level.id}: ${sensor.id} target is not a barrier`);
      assert.equal(gate.sensorId, sensor.id, `level ${level.id}: gate/sensor link is not reciprocal`);
      if (sensor.requiresCompanion) {
        assert.equal(sensor.type, "companion-sensor", `level ${level.id}: companion sensor type mismatch`);
        assert.equal(sensor.crystalId, undefined, `level ${level.id}: companion sensor must not depend on a crystal`);
      } else {
        assert.equal(sensor.type, "shadow-sensor", `level ${level.id}: unsupported sensor type`);
        if (sensor.crystalId) {
          assert.ok(crystalsFor(level).some(crystal => crystal.id === sensor.crystalId),
            `level ${level.id}: ${sensor.id} references a missing source crystal`);
        }
      }
    }
    for (const gate of level.obstacles.filter(item => item.type === "barrier" && item.sensorId)) {
      assert.ok(sensorIds.has(gate.sensorId), `level ${level.id}: ${gate.id} references missing sensor ${gate.sensorId}`);
    }
  }
});
