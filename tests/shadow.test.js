import test from "node:test";
import assert from "node:assert/strict";
import { CHAPTERS, LEVELS, getLevelById, getLevelCount, getNextLevelId } from "../src/data/levels.js";
import { ShadowProjection } from "../src/mechanics/shadows/ShadowProjection.js";
import { getLevelTranslation, t } from "../src/i18n/translations.js";
import { anchorShadowBridge, findPushiAnchorTarget, resolveBridgeShadow, shouldShowPushiRescue, PUSHI_ANCHOR_DURATION_MS } from "../src/mechanics/companion/ShadowAnchor.js";

const sampleGap = { groundY: 496, gapStart: 400, gapEnd: 620 };
const sampleObstacle = { x: 280, y: 360, width: 120, height: 60 };

function project(overrides = {}) {
  return ShadowProjection.calculate({
    lightX: 140,
    lightY: 200,
    obstacle: sampleObstacle,
    groundY: sampleGap.groundY,
    gapStart: sampleGap.gapStart,
    gapEnd: sampleGap.gapEnd,
    ...overrides
  });
}

function crystalsFor(level) {
  return level.obstacles.filter(item => item.type === "crystal");
}

function crystalForGap(level, gapIndex) {
  const gap = level.gaps[gapIndex];
  return crystalsFor(level).find(item => item.bridgeId === gap.bridgeId) ?? null;
}

test("level one does not build its bridge automatically at the starting lamp position", () => {
  const level = getLevelById(1);
  const crystal = crystalForGap(level, 0);
  const gap = level.gaps[0];
  const initial = ShadowProjection.calculate({
    lightX: level.lampStart.x,
    lightY: level.lampStart.y,
    obstacle: crystal,
    groundY: level.world.groundY,
    gapStart: gap.x,
    gapEnd: gap.x + gap.width
  });
  assert.equal(initial.fullCoverage, false, "the tutorial bridge must not be active before the player moves the lamp");
  assert.ok(initial.coverage > 0, "the initial shadow should remain visible as a partial clue");

  const hint = level.hintPosition ?? level.hintSteps?.find(step => step.action === "build-bridge" && step.gapId === gap.id);
  assert.ok(hint, "level one must provide a solvable lamp hint");
  const solved = ShadowProjection.calculate({
    lightX: hint.x,
    lightY: hint.y,
    obstacle: crystal,
    groundY: level.world.groundY,
    gapStart: gap.x,
    gapEnd: gap.x + gap.width
  });
  assert.equal(solved.fullCoverage, true, "the guided position must complete the bridge");
});

function findLampPosition(level, predicate, step = 5) {
  for (let y = level.lampBounds.minY; y <= level.lampBounds.maxY; y += step) {
    for (let x = level.lampBounds.minX; x <= level.lampBounds.maxX; x += step) {
      if (predicate(x, y)) return { x, y };
    }
  }
  return null;
}

test("full projection coverage across both banks activates the bridge", () => {
  const result = project();
  assert.equal(result.active, true);
  assert.equal(result.fullCoverage, true);
  assert.ok(result.projectedLeft <= sampleGap.gapStart);
  assert.ok(result.projectedRight >= sampleGap.gapEnd);
});

test("partial overlap with the gap does not activate the bridge", () => {
  const result = project({ lightX: 300, lightY: 200 });
  assert.equal(result.active, false);
  assert.equal(result.fullCoverage, false);
  assert.ok(result.projectedLeft < sampleGap.gapEnd);
  assert.ok(result.projectedRight < sampleGap.gapEnd);
  assert.ok(result.width > 0);
});

test("shadow suspended inside the pit without touching either bank stays inactive", () => {
  const result = project({
    lightX: 510,
    lightY: 200,
    obstacle: { x: 470, y: 360, width: 20, height: 60 }
  });
  assert.equal(result.active, false);
  assert.equal(result.fullCoverage, false);
  assert.ok(result.projectedLeft > sampleGap.gapStart);
  assert.ok(result.projectedRight < sampleGap.gapEnd);
});

test("light below the obstacle top cannot produce a bridge", () => {
  const result = project({ lightY: 390 });
  assert.equal(result.active, false);
  assert.equal(result.fullCoverage, false);
  assert.equal(result.reason, "light-not-above-obstacle");
});

test("projection responds to different obstacle heights", () => {
  const widths = [];
  for (const height of [30, 60, 100, 130]) {
    const result = project({ obstacle: { ...sampleObstacle, height } });
    widths.push(result.rawShadowWidth);
    assert.equal(result.active, true, `expected bridge for obstacle height ${height}`);
    assert.equal(result.fullCoverage, true);
  }
  assert.ok(new Set(widths.map(value => Math.round(value * 100) / 100)).size > 1);
});

test("shadow polygon intersects a sensor rectangle even when its center is outside", () => {
  const polygon = [
    { x: 0, y: 0 },
    { x: 12, y: 0 },
    { x: 12, y: 12 },
    { x: 0, y: 12 }
  ];
  assert.equal(ShadowProjection.intersectsRect(polygon, { x: 10, y: 4, width: 8, height: 4 }), true);
  assert.equal(ShadowProjection.intersectsRect(polygon, { x: 20, y: 20, width: 5, height: 5 }), false);
  assert.equal(ShadowProjection.intersectsRect([], { x: 0, y: 0, width: 5, height: 5 }), false);
});

test("each chapter defines a distinct architectural identity and readable palette", () => {
  assert.equal(CHAPTERS.length, 4);
  const styles = CHAPTERS.map(chapter => chapter.theme?.architecture);
  const accents = CHAPTERS.map(chapter => chapter.theme?.accent);
  assert.deepEqual(styles, ["sanctuary", "resonance", "fracture", "clockwork"]);
  assert.equal(new Set(styles).size, 4, "chapter silhouettes must not repeat");
  assert.equal(new Set(accents).size, 4, "chapter accent colors must be distinct");
  for (const chapter of CHAPTERS) {
    assert.ok(Number.isInteger(chapter.theme.accent));
    assert.ok(Number.isInteger(chapter.theme.secondary));
    assert.ok(Number.isInteger(chapter.theme.silhouette));
    assert.ok(chapter.firstLevel <= chapter.lastLevel);
  }
});

test("all twenty levels have valid platform, gap, spawn, lamp and portal geometry", () => {
  assert.equal(getLevelCount(), 20);
  assert.deepEqual(LEVELS.map(level => level.id), Array.from({ length: 20 }, (_, index) => index + 1));
  for (const level of LEVELS) {
    assert.ok(level.key && level.title && level.lore, `level ${level.id} metadata`);
    assert.ok(level.world.width > 0 && level.world.height > 0);
    assert.ok(level.world.groundY > 0 && level.world.groundY < level.world.height);
    for (const point of [level.playerStart, level.lampStart, level.portal]) {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `level ${level.id} coordinates`);
    }
    assert.ok(level.playerStart.x >= 0 && level.playerStart.x < level.world.width);
    assert.ok(level.lampStart.x >= level.lampBounds.minX && level.lampStart.x <= level.lampBounds.maxX);
    assert.ok(level.lampStart.y >= level.lampBounds.minY && level.lampStart.y <= level.lampBounds.maxY);
    assert.ok(level.lampBounds.minX >= 0 && level.lampBounds.maxX < level.world.width);
    assert.ok(level.lampBounds.minY >= 0 && level.lampBounds.maxY < level.world.height);
    assert.ok(level.portal.x >= 0 && level.portal.x + level.portal.width <= level.world.width);
    assert.ok(level.platforms.length >= 2);
    assert.ok(level.gaps.length >= 1);
    for (const platform of level.platforms) {
      assert.ok(platform.width > 0 && platform.height > 0);
      assert.ok(platform.x >= 0 && platform.x + platform.width <= level.world.width);
      assert.equal(platform.y, level.world.groundY);
    }
    for (const gap of level.gaps) {
      assert.ok(gap.width > 0 && gap.x >= 0 && gap.x + gap.width <= level.world.width);
      assert.equal(gap.y, level.world.groundY);
    }
    assert.ok(Array.isArray(level.obstacles));
    assert.ok(Array.isArray(level.sensors));
  }
});

test("all twenty levels have one continuous ground route from spawn to portal", () => {
  for (const level of LEVELS) {
    const platforms = [...level.platforms].sort((a, b) => a.x - b.x);
    const gaps = [...level.gaps].sort((a, b) => a.x - b.x);
    assert.equal(platforms.length, gaps.length + 1, `level ${level.id}: each gap must join two ground platforms`);
    assert.ok(level.playerStart.x >= platforms[0].x &&
      level.playerStart.x <= platforms[0].x + platforms[0].width,
    `level ${level.id}: player spawn must be on the first platform`);
    let cursor = platforms[0].x + platforms[0].width;
    for (let index = 0; index < gaps.length; index++) {
      assert.equal(gaps[index].x, cursor, `level ${level.id}: gap ${gaps[index].id} must start at the platform edge`);
      cursor = gaps[index].x + gaps[index].width;
      assert.equal(platforms[index + 1].x, cursor,
        `level ${level.id}: next platform must begin exactly at the bridge landing`);
      cursor = platforms[index + 1].x + platforms[index + 1].width;
    }
    const finalPlatform = platforms[platforms.length - 1];
    assert.ok(level.portal.x >= finalPlatform.x &&
      level.portal.x + level.portal.width <= finalPlatform.x + finalPlatform.width,
    `level ${level.id}: portal must be reachable on the final platform`);
  }
});

test("non-sensor barriers have a safe patrol position for the player's collision body", () => {
  const playerHeight = 38;
  const clearance = 6;
  for (const level of LEVELS) {
    for (const barrier of level.obstacles.filter(item => item.type === "barrier" && !item.sensorId)) {
      assert.ok(barrier.patrol, `level ${level.id}: unsensored barrier ${barrier.id} must be movable`);
      const passPosition = barrier.patrol.axis === "y" ? barrier.patrol.min : barrier.y;
      const bottom = barrier.patrol.axis === "y" ? passPosition + barrier.height : barrier.y + barrier.height;
      assert.ok(bottom <= level.world.groundY - playerHeight - clearance,
        `level ${level.id}: barrier ${barrier.id} must have a passable opening in its patrol`);
    }
  }
});

test("every gap on every level has an explicitly linked crystal", () => {
  for (const level of LEVELS) {
    assert.equal(crystalsFor(level).length, level.gaps.length, `level ${level.id} crystal count`);
    for (let index = 0; index < level.gaps.length; index++) {
      const gap = level.gaps[index];
      const crystal = crystalForGap(level, index);
      assert.ok(gap.bridgeId, `level ${level.id} gap ${gap.id} must declare bridgeId`);
      assert.ok(crystal, `level ${level.id} gap ${gap.id} must map to ${gap.bridgeId}`);
      assert.ok(crystal.width > 0 && crystal.height > 0);
    }
  }
});

test("every gap has at least one lamp position inside lampBounds with full 100% shadow coverage", () => {
  for (const level of LEVELS) {
    for (let index = 0; index < level.gaps.length; index++) {
      const gap = level.gaps[index];
      const crystal = crystalForGap(level, index);
      const solution = findLampPosition(level, (lightX, lightY) => {
        const result = ShadowProjection.calculate({
          lightX,
          lightY,
          obstacle: crystal,
          groundY: level.world.groundY,
          gapStart: gap.x,
          gapEnd: gap.x + gap.width
        });
        return result.active && result.fullCoverage && result.coverage >= 1 - 1e-6;
      });
      assert.ok(solution, `level ${level.id}, gap ${gap.id}: no full-coverage lamp position inside lampBounds`);
    }
  }
});

test("every sensor on levels 4 and 6 intersects at least one projected crystal shadow within lampBounds", () => {
  for (const level of LEVELS.filter(item => item.sensors.length > 0)) {
    for (const sensor of level.sensors) {
      const solution = findLampPosition(level, (lightX, lightY) => {
        return crystalsFor(level).some(crystal => {
          const projection = ShadowProjection.calculate({
            lightX,
            lightY,
            obstacle: crystal,
            groundY: level.world.groundY,
            gapStart: level.gaps[0].x,
            gapEnd: level.gaps[0].x + level.gaps[0].width
          });
          return ShadowProjection.intersectsRect(projection.polygon, sensor);
        });
      });
      assert.ok(solution, `level ${level.id}, sensor ${sensor.id}: no shadow intersection inside lampBounds`);
      assert.ok(sensor.requiredHold >= 1000);
      assert.ok(level.obstacles.some(item => item.id === sensor.targetObstacleId && item.type === "barrier"));
    }
  }
});

test("level 3 moving barriers never seal the player's ground-level route", () => {
  const level = getLevelById(3);
  const playerHeight = 38;
  const clearance = 6;
  for (const id of ["barrier-1", "barrier-2"]) {
    const barrier = level.obstacles.find(item => item.id === id);
    assert.ok(barrier, `level 3 must contain ${id}`);
    assert.equal(barrier.patrol.axis, "y", "the barriers must move vertically");
    assert.equal(barrier.patrol.min, 150);
    assert.equal(barrier.patrol.max, 230);
    assert.equal(barrier.patrol.start, 190);
    assert.ok(barrier.patrol.max + barrier.height <= level.world.groundY - playerHeight - clearance,
      `${id} must leave enough clearance for the player's collision body at every point in its patrol`);
  }
});

test("every sensor hint identifies the exact crystal that must cast its shadow", () => {
  for (const level of LEVELS) {
    for (const sensor of level.sensors ?? []) {
      const hint = level.hintSteps?.find(item => item.action === "charge-sensor" && item.sensorId === sensor.id);
      assert.ok(hint, `level ${level.id}: missing hint for ${sensor.id}`);
      const crystal = crystalsFor(level).find(item => item.id === hint.crystalId);
      assert.ok(crystal, `level ${level.id}: sensor hint must reference an existing crystal`);
      if (sensor.crystalId) assert.equal(hint.crystalId, sensor.crystalId);
      const projection = ShadowProjection.calculate({
        lightX: hint.x, lightY: hint.y, obstacle: crystal,
        groundY: level.world.groundY, gapStart: 0, gapEnd: level.world.width
      });
      assert.equal(ShadowProjection.intersectsRect(projection.polygon, sensor), true,
        `level ${level.id}: guided hint does not illuminate ${sensor.id}`);
    }
  }
});

test("level 3 moving crystals are wide and slow enough to make timing forgiving", () => {
  const level = getLevelById(3);
  const crystals = level.obstacles.filter(item => item.type === "crystal");
  assert.equal(crystals.length, 2);
  for (const crystal of crystals) {
    assert.ok(crystal.width >= 120, `${crystal.id} needs a forgiving shadow silhouette`);
    assert.ok(crystal.patrol.speed <= 40, `${crystal.id} patrol must leave time to position the lamp`);
  }
});

test("every moving crystal remains solvable at both patrol extremes", () => {
  for (const level of LEVELS) {
    for (const crystal of crystalsFor(level)) {
      if (!crystal.patrol) continue;
      const gap = level.gaps.find(item => item.bridgeId === crystal.bridgeId);
      assert.ok(gap, `level ${level.id}: missing gap for moving crystal ${crystal.id}`);
      for (const position of [crystal.patrol.min, crystal.patrol.max]) {
        const obstacle = { ...crystal, [crystal.patrol.axis]: position };
        const solution = findLampPosition(level, (lightX, lightY) => {
          const projection = ShadowProjection.calculate({
            lightX, lightY, obstacle,
            groundY: level.world.groundY,
            gapStart: gap.x, gapEnd: gap.x + gap.width
          });
          return projection.fullCoverage && projection.coverage >= 1 - 1e-9;
        }, 4);
        assert.ok(solution,
          `level ${level.id}: ${crystal.id} cannot form its bridge at patrol ${crystal.patrol.axis}=${position}`);
      }
    }
  }
});

test("all static and moving obstacles stay inside world bounds", () => {
  for (const level of LEVELS) {
    for (const obstacle of level.obstacles) {
      assert.ok(obstacle.x >= 0 && obstacle.y >= 0,
        `level ${level.id}: ${obstacle.id} starts outside the world`);
      assert.ok(obstacle.x + obstacle.width <= level.world.width,
        `level ${level.id}: ${obstacle.id} exceeds the world width`);
      assert.ok(obstacle.y + obstacle.height <= level.world.height,
        `level ${level.id}: ${obstacle.id} exceeds the world height`);

      const patrol = obstacle.patrol;
      if (!patrol) continue;
      const extent = patrol.axis === "x" ? level.world.width : level.world.height;
      const size = patrol.axis === "x" ? obstacle.width : obstacle.height;
      assert.ok(patrol.min >= 0,
        `level ${level.id}: ${obstacle.id} patrol starts outside the world`);
      assert.ok(patrol.max + size <= extent,
        `level ${level.id}: ${obstacle.id} leaves the world at its ${patrol.axis}-patrol maximum`);
      const initial = patrol.axis === "x" ? obstacle.x : obstacle.y;
      assert.ok(initial >= patrol.min && initial <= patrol.max,
        `level ${level.id}: ${obstacle.id} initial position is outside its patrol range`);
    }
  }
});

test("moving obstacle patrols remain inside their declared ranges", () => {
  for (const level of LEVELS) {
    for (const obstacle of level.obstacles) {
      if (!obstacle.patrol) continue;
      const patrol = obstacle.patrol;
      assert.ok(["x", "y"].includes(patrol.axis));
      assert.ok(Number.isFinite(patrol.min) && Number.isFinite(patrol.max) && patrol.max > patrol.min);
      assert.ok(patrol.start >= patrol.min && patrol.start <= patrol.max);
      assert.ok(patrol.speed > 0);
    }
  }
});

test("level 20 is a bespoke three-act finale with two bridges and two gated sensors", () => {
  const finale = getLevelById(20);
  assert.equal(finale.key, "final-cycle");
  assert.equal(finale.finalSequence.memorySensorId, "memory-sensor");
  assert.equal(finale.finalSequence.heartSensorId, "heart-sensor");
  assert.equal(finale.gaps.length, 2);
  assert.equal(finale.sensors.length, 2);
  assert.ok(finale.mechanics.threeActFinale);
  assert.ok(finale.mechanics.unstableLamp);
  const memoryCrystal = finale.obstacles.find(item => item.id === "memory-crystal");
  const heartCrystal = finale.obstacles.find(item => item.id === "heart-crystal");
  assert.ok(memoryCrystal.patrol, "the memory crystal must patrol during act I");
  assert.equal(heartCrystal.patrol, null, "the second bridge crystal stays static");
  assert.equal(finale.sensors.find(item => item.id === "memory-sensor").crystalId, memoryCrystal.id);
  const heart = finale.sensors.find(item => item.id === "heart-sensor");
  assert.equal(heart.crystalId, heartCrystal.id);
  assert.equal(heart.holdToMaintain, true);
  assert.equal(heart.requiresJump, true);
  assert.ok(heart.jumpXMin < heart.jumpXMax);
  assert.ok(finale.obstacles.some(item => item.id === "memory-barrier" && item.sensorId === "memory-sensor"));
  assert.ok(finale.obstacles.some(item => item.id === "heart-barrier" && item.sensorId === "heart-sensor"));
});

test("the memory sensor is chargeable by its guided solution without being pre-charged at spawn", () => {
  const finale = getLevelById(20);
  const crystal = crystalsFor(finale).find(item => item.id === "memory-crystal");
  const sensor = finale.sensors.find(item => item.id === "memory-sensor");
  const hint = finale.hintSteps.find(item => item.action === "charge-sensor" && item.sensorId === sensor.id);
  const overlapsCrystal =
    sensor.x < crystal.x + crystal.width &&
    sensor.x + sensor.width > crystal.x &&
    sensor.y < crystal.y + crystal.height &&
    sensor.y + sensor.height > crystal.y;
  assert.equal(overlapsCrystal, false, "sensor must not overlap the crystal body");

  const initialProjection = ShadowProjection.calculate({
    lightX: finale.lampStart.x,
    lightY: finale.lampStart.y,
    obstacle: crystal,
    groundY: finale.world.groundY,
    gapStart: 0,
    gapEnd: finale.world.width
  });
  assert.equal(ShadowProjection.intersectsRect(initialProjection.polygon, sensor), false,
    "act I memory sensor must not charge automatically at spawn");

  const guidedProjection = ShadowProjection.calculate({
    lightX: hint.x,
    lightY: hint.y,
    obstacle: { ...crystal, x: crystal.patrol.start },
    groundY: finale.world.groundY,
    gapStart: finale.gaps[0].x,
    gapEnd: finale.gaps[0].x + finale.gaps[0].width
  });
  assert.equal(guidedProjection.fullCoverage, true,
    "the guided position must build the first bridge");
  assert.equal(ShadowProjection.intersectsRect(guidedProjection.polygon, sensor), true,
    "the guided position must charge the memory sensor");
});
test("finale sensor hints are projected from their assigned crystals", () => {
  const finale = getLevelById(20);
  for (const sensor of finale.sensors) {
    const hint = finale.hintSteps.find(item => item.action === "charge-sensor" && item.sensorId === sensor.id);
    assert.ok(hint, `missing hint for ${sensor.id}`);
    const crystal = crystalsFor(finale).find(item => item.id === sensor.crystalId);
    const projection = ShadowProjection.calculate({
      lightX: hint.x,
      lightY: hint.y,
      obstacle: crystal,
      groundY: finale.world.groundY,
      gapStart: 0,
      gapEnd: finale.world.width
    });
    assert.equal(ShadowProjection.intersectsRect(projection.polygon, sensor), true);
    const gap = finale.gaps.find(item => item.bridgeId === crystal.bridgeId);
    assert.ok(gap, `missing bridge gap for ${crystal.id}`);
    const bridgeProjection = ShadowProjection.calculate({
      lightX: hint.x, lightY: hint.y, obstacle: crystal,
      groundY: finale.world.groundY, gapStart: gap.x, gapEnd: gap.x + gap.width
    });
    assert.equal(bridgeProjection.fullCoverage, true, `${sensor.id} hint must also build its bridge`);
  }
});

test("level navigation helpers cover all twenty levels", () => {
  assert.equal(getLevelById(6)?.key, "last-cycle");
  assert.equal(getLevelById(20)?.key, "final-cycle");
  assert.equal(getLevelById(21), null);
  assert.equal(getNextLevelId(19), 20);
  assert.equal(getNextLevelId(20), null);
});


test("all twenty levels provide mathematical lamp hints inside lampBounds", () => {
  assert.equal(LEVELS.length, 20);
  for (const level of LEVELS) {
    const hints = level.hintSteps ?? (level.hintPosition ? [{ ...level.hintPosition, action: "build-bridge", gapId: level.gaps[0].id }] : []);
    assert.ok(hints.length >= level.gaps.length + (level.sensors?.length ?? 0), `level ${level.id}: missing ordered hint steps`);
    for (const hint of hints) {
      assert.ok(ShadowProjection.isPointInsideBounds(hint, level.lampBounds), `level ${level.id}: hint outside lampBounds`);
    }
    for (const gap of level.gaps) {
      const hint = hints.find(item => item.action === "build-bridge" && item.gapId === gap.id);
      const crystal = crystalForGap(level, level.gaps.indexOf(gap));
      assert.ok(hint, `level ${level.id}: missing hint for ${gap.id}`);
      const projection = ShadowProjection.calculate({
        lightX: hint.x, lightY: hint.y,
        obstacle: { x: crystal.x, y: crystal.y, width: crystal.width, height: crystal.height },
        groundY: level.world.groundY, gapStart: gap.x, gapEnd: gap.x + gap.width
      });
      assert.equal(projection.active, true, `level ${level.id}, ${gap.id}: hint does not fully form bridge`);
      assert.ok(projection.coverage >= 1 - 1e-9);
    }
    for (const sensor of level.sensors ?? []) {
      const hint = hints.find(item => item.action === "charge-sensor" && item.sensorId === sensor.id);
      assert.ok(hint, `level ${level.id}: missing sensor hint ${sensor.id}`);
      const intersects = crystalsFor(level).some(crystal => {
        const projection = ShadowProjection.calculate({
          lightX: hint.x, lightY: hint.y,
          obstacle: { x: crystal.x, y: crystal.y, width: crystal.width, height: crystal.height },
          groundY: level.world.groundY, gapStart: 0, gapEnd: level.world.width
        });
        return ShadowProjection.intersectsRect(projection.polygon, sensor);
      });
      assert.equal(intersects, true, `level ${level.id}: sensor hint does not charge ${sensor.id}`);
    }
  }
});

test("multi-gap crystals explicitly map to gaps and only static crystals request locking", () => {
  for (const level of LEVELS) {
    for (const crystal of crystalsFor(level)) {
      const gap = level.gaps.find(item => item.id === crystal.gapId);
      assert.ok(gap, `level ${level.id}: crystal ${crystal.id} has invalid gapId`);
      assert.equal(gap.bridgeId, crystal.bridgeId);
      if (level.gaps.length > 1) {
        assert.equal(crystal.lockOnComplete, !crystal.patrol, `level ${level.id}: incorrect lockOnComplete on ${crystal.id}`);
      }
      if (crystal.patrol) assert.equal(crystal.lockOnComplete, false);
    }
  }
});


test("Pushi joins only at level ten and has a gameplay role after the meeting", () => {
  for (const level of LEVELS) {
    assert.equal(level.companionAvailable, level.id >= 10, `level ${level.id}: companion unlock timing`);
    assert.equal(level.companionRole, level.id >= 10 ? "anchor-moving-shadows" : null);
  }
  const firstAct = LEVELS.filter(level => level.id < 10);
  assert.ok(firstAct.every(level => !/пуши/i.test(level.lore)),
    "the cat must not appear in the story before Arzon meets her");
  const meeting = getLevelById(10);
  assert.equal(meeting.title, "Встреча");
  for (const level of LEVELS.filter(item => item.id >= 10)) {
    assert.ok(level.obstacles.some(item => item.type === "crystal" && item.patrol),
      `level ${level.id}: Pushi's anchor ability must have a moving crystal to help with`);
  }
});

test("Pushi can temporarily preserve a moving shadow, then releases it cleanly", () => {
  const live = { active: true, polygon: [{ x: 1, y: 2 }], coverage: 1 };
  const bridge = { active: true, fixed: false, shadow: live };
  assert.equal(anchorShadowBridge(bridge, 1000), true);
  assert.equal(bridge.companionAnchorUntil, 1000 + PUSHI_ANCHOR_DURATION_MS);
  assert.equal(resolveBridgeShadow(bridge, 2000, { active: false }), live);
  const released = { active: false, polygon: [], coverage: 0 };
  assert.equal(resolveBridgeShadow(bridge, bridge.companionAnchorUntil, released), released);
  assert.equal(bridge.companionShadow, null);
  assert.equal(bridge.companionAnchorUntil, 0);
});

test("Pushi cannot override a permanent bridge lock or anchor an inactive bridge", () => {
  const fixedShadow = { active: true, fixed: true };
  const fixed = { active: true, fixed: true, fixedShadow, shadow: fixedShadow };
  const inactive = { active: false, fixed: false, shadow: { active: false } };
  assert.equal(anchorShadowBridge(fixed, 100), false);
  assert.equal(anchorShadowBridge(inactive, 100), false);
  assert.equal(resolveBridgeShadow(fixed, 500, null), fixedShadow);
});

test("the level-ten rescue is shown once and survives replay and reload", () => {
  assert.equal(shouldShowPushiRescue(9, {}), false);
  assert.equal(shouldShowPushiRescue(10, {}), true);
  assert.equal(shouldShowPushiRescue(10, { pushiDiscovered: true }), false);
  assert.equal(shouldShowPushiRescue(10, { pushiDiscovered: false }, { pushiDiscovered: true }), false,
    "a stale cloud false value must not erase the local rescue milestone");
  assert.equal(shouldShowPushiRescue(11, {}), false);
});

test("Pushi selects the nearest active moving-crystal bridge within command range", () => {
  const first = { obstacleId: "static", gap: { x: 100, width: 100 }, active: true, fixed: false, shadow: { active: true } };
  const second = { obstacleId: "moving-far", gap: { x: 700, width: 100 }, active: true, fixed: false, shadow: { active: true } };
  const third = { obstacleId: "moving-near", gap: { x: 300, width: 100 }, active: true, fixed: false, shadow: { active: true } };
  const obstacles = [
    { data: { id: "static", patrol: null } },
    { data: { id: "moving-far", patrol: { axis: "x" } } },
    { data: { id: "moving-near", patrol: { axis: "y" } } }
  ];
  assert.equal(findPushiAnchorTarget([first, second, third], obstacles, 400), third);
  assert.equal(findPushiAnchorTarget([first, second], obstacles, 0), null,
    "a moving bridge outside the 560px command radius cannot be selected");
});

test("Pushi never anchors a fixed, inactive, or currently unformed bridge", () => {
  const bridges = [
    { obstacleId: "fixed", gap: { x: 100, width: 100 }, active: true, fixed: true, shadow: { active: true } },
    { obstacleId: "inactive", gap: { x: 200, width: 100 }, active: false, fixed: false, shadow: { active: false } },
    { obstacleId: "fading", gap: { x: 300, width: 100 }, active: true, fixed: false, shadow: { active: false } }
  ];
  const obstacles = ["fixed", "inactive", "fading"].map(id => ({ data: { id, patrol: { axis: "x" } } }));
  assert.equal(findPushiAnchorTarget(bridges, obstacles, 300), null);
});

test("Pushi rescue and ability messages are localized in Russian and English", () => {
  for (const key of ["rescued", "cooldown", "needBridge", "anchored"]) {
    const ru = t(`companion.${key}`, "ru");
    const en = t(`companion.${key}`, "en");
    assert.ok(ru.length > 10, `missing Russian companion.${key}`);
    assert.ok(en.length > 10, `missing English companion.${key}`);
    assert.doesNotMatch(en, /[А-Яа-яЁё]/, `English companion.${key} contains Russian text`);
  }
});

test("the three finale phase labels are present in Russian and English", () => {
  for (const phase of [1, 2, 3]) {
    const key = `level.20.phase${phase}`;
    for (const language of ["ru", "en"]) {
      const label = t(key, language);
      assert.ok(label.length > 10, `missing ${language} finale phase ${phase}`);
      assert.notEqual(label, key);
    }
  }
});

test("gameplay HUD, hints, pause and completion copy exists in both languages", () => {
  const keys = [
    "game.newCyclePlus", "game.hint", "game.light", "game.arzon", "game.pushiButton", "game.path",
    "game.restart", "game.menu", "game.pause", "game.soundOn", "game.soundOff",
    "game.hint.sensorJump", "game.hint.sensorWait", "game.hint.allBridges",
    "game.hint.bridgeCreated", "game.hint.bridgeSet", "game.hint.changeLamp",
    "game.pauseTitle", "game.resume", "game.restartLevel", "game.volumeDown",
    "game.volumeUp", "game.fullscreen", "game.mainMenu", "game.hitboxes",
    "game.epilogue.title", "game.epilogue.hall", "game.epilogue.story",
    "game.epilogue.stats", "game.epilogue.attempts", "game.minutes", "game.seconds",
    "game.epilogue.newCycle", "game.epilogue.return", "game.completion.finalTitle",
    "game.completion.levelTitle", "game.completion.story", "game.completion.finalStory", "game.completion.time",
    "game.completion.return", "game.completion.next", "game.completion.retry"
  ];
  for (const language of ["ru", "en"]) {
    for (const key of keys) {
      const value = t(key, language);
      assert.ok(value.length > 1, `missing ${language} translation: ${key}`);
      assert.notEqual(value, key);
    }
    for (let id = 1; id <= 20; id++) {
      const level = getLevelTranslation(id, language);
      assert.ok(level.title, `level ${id}: missing ${language} title`);
      assert.ok(level.subtitle, `level ${id}: missing ${language} subtitle`);
      assert.ok(level.description, `level ${id}: missing ${language} description`);
      assert.ok(level.lore, `level ${id}: missing ${language} lore`);
      assert.ok(Array.isArray(level.texts) && level.texts.length >= 3,
        `level ${id}: missing ${language} gameplay prompts`);
    }
  }
});


test("level 17 shows a partial first bridge that never completes with the lamp idle", () => {
  const level = getLevelById(17);
  const gap = level.gaps[0];
  const crystal = crystalForGap(level, 0);
  assert.ok(crystal?.patrol, "the opening crystal must still move");
  const { axis, min, max } = crystal.patrol;
  const projectOpening = (lamp, obstacle) => ShadowProjection.calculate({
    lightX: lamp.x,
    lightY: lamp.y,
    obstacle,
    groundY: level.world.groundY,
    gapStart: gap.x,
    gapEnd: gap.x + gap.width
  });

  const initial = projectOpening(level.lampStart, crystal);
  assert.ok(initial.coverage > 0 && !initial.fullCoverage, "spawn should show only a partial bridge");
  for (let i = 0; i <= 88; i++) {
    const position = min + (max - min) * i / 88;
    assert.equal(projectOpening(level.lampStart, { ...crystal, [axis]: position }).fullCoverage, false,
      `first bridge should stay incomplete at patrol position ${position}`);
  }
  const hint = level.hintSteps?.find(step => step.action === "build-bridge" && step.gapId === gap.id);
  assert.ok(hint, "the opening gap should retain a usable hint");
  assert.ok(projectOpening(hint, crystal).fullCoverage, "moving the lamp as hinted should complete the bridge");
});

// Audit all level spawn states and print candidate partial-shadow positions.
test("no level starts with a bridge already formed before the player acts", () => {
  const alreadySolved = [];
  for (const level of LEVELS) {
    for (const gap of level.gaps) {
      const crystal = crystalsFor(level).find(item => item.bridgeId === gap.bridgeId);
      assert.ok(crystal, `level ${level.id}: missing crystal for ${gap.id}`);
      const projection = ShadowProjection.calculate({
        lightX: level.lampStart.x,
        lightY: level.lampStart.y,
        obstacle: crystal,
        groundY: level.world.groundY,
        gapStart: gap.x,
        gapEnd: gap.x + gap.width
      });
      if (projection.fullCoverage) alreadySolved.push(`level ${level.id}/${gap.id}`);
    }
  }
  const suggestions = [];
  for (const level of LEVELS) {
    for (const gap of level.gaps) {
      const crystal = crystalsFor(level).find(item => item.bridgeId === gap.bridgeId);
      const candidate = findLampPosition(level, (x, y) => {
        const projection = ShadowProjection.calculate({ lightX: x, lightY: y, obstacle: crystal, groundY: level.world.groundY, gapStart: gap.x, gapEnd: gap.x + gap.width });
        return !projection.fullCoverage && projection.coverage > 0.05;
      }, 2);
      if (candidate) suggestions.push(`level ${level.id}/${gap.id} -> (${candidate.x}, ${candidate.y})`);
    }
  }
  assert.deepEqual(alreadySolved, [], `Bridges already complete at spawn: ${alreadySolved.join(", ")}. Partial-shadow candidate starts: ${suggestions.join("; ")}`);
});
