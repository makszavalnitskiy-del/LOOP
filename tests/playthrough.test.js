// Run real Phaser Arcade collisions without a display or browser. Images, tweens,
// HUD and the host SDK are stand-ins. Movement and puzzle state use GameScene.
import test from "node:test";
import assert from "node:assert/strict";
import World from "phaser/src/physics/arcade/World.js";
import Body from "phaser/src/physics/arcade/Body.js";
import StaticBody from "phaser/src/physics/arcade/StaticBody.js";
import Circle from "phaser/src/geom/circle/Circle.js";
import Rectangle from "phaser/src/geom/rectangle/Rectangle.js";
import RectangleToRectangle from "phaser/src/geom/intersects/RectangleToRectangle.js";
import Vector2 from "phaser/src/math/Vector2.js";
import Linear from "phaser/src/math/Linear.js";
import Clamp from "phaser/src/math/Clamp.js";
import Between from "phaser/src/math/distance/DistanceBetween.js";
import { LEVELS } from "../src/data/levels.js";

Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null, setItem() {} } });
globalThis.Phaser = {
  Scene: class {},
  Math: { Clamp, Linear, Vector2, Distance: { Between }, Between: () => 0 },
  Geom: { Circle, Rectangle, Point: Vector2, Intersects: { RectangleToRectangle } },
  BlendModes: { ADD: 1 }
};
const { GameScene } = await import("../src/scenes/GameScene.js");
const frame = 1000 / 60;

class Display {
  constructor(x = 0, y = 0, width = 8, height = 8) {
    Object.assign(this, { x, y, angle: 0, originX: .5, originY: .5, scaleX: 1, scaleY: 1 });
    this.setSize(width, height);
  }
  setPosition(x, y) { this.x = x; this.y = y; return this; }
  setSize(width, height) {
    this.width = this.displayWidth = width;
    this.height = this.displayHeight = height;
    this.displayOriginX = width / 2;
    this.displayOriginY = height / 2;
    return this;
  }
  getCenter() { return this; }
  setVelocity(x, y) { this.body.setVelocity(x, y); return this; }
}
const noop = function () { return this; };
for (const method of [
  "add", "setDepth", "setScale", "setText", "setAlpha", "setVisible", "setColor", "setFillStyle",
  "setDisplaySize", "setStrokeStyle", "setRotation", "setScrollFactor", "setBlendMode", "setOrigin",
  "setTint", "clear", "fillStyle", "fillGradientStyle", "lineStyle", "fillRect", "fillRoundedRect",
  "fillPoints", "strokePoints", "fillCircle", "fillEllipse", "fillTriangle", "strokeCircle", "strokeEllipse",
  "lineBetween", "beginPath", "closePath", "lineTo", "moveTo", "fillPath", "strokePath", "explode", "destroy"
]) Display.prototype[method] = noop;

function setup(level, retry = {}) {
  const s = new GameScene();
  s.init({ levelIndex: level.id - 1, ...retry });
  s.scale = { width: 844, height: 390 };
  const world = new World({ sys: { scale: s.scale } }, { ...level.world, fps: 60 });
  const register = (obj, fixed = false) => {
    obj.body = fixed ? new StaticBody(world, obj) : new Body(world, obj);
    world.add(obj.body);
    return obj;
  };
  s.physics = { world, add: { existing: register, collider: (a, b) => world.addCollider(a, b) } };
  const shape = (x, y, w, h) => new Display(x, y, w, h);
  const marker = (x, y) => new Display(x, y);
  s.add = {
    rectangle: shape, image: marker, circle: marker, ellipse: marker, container: marker,
    graphics: marker, text: marker, particles: marker
  };
  s.language = retry.language ?? "ru";
  s.tweens = { add: noop, killTweensOf: noop };
  s.textures = { exists: () => false };
  s.cameras = { main: { flash: noop, shake: noop } };
  s.uiCamera = { ignore: noop };
  s.scene = { isActive: () => true, restart: data => { s.retry = data; } };
  s.time = { now: 0, delayedCall: (_, fn) => fn() };
  s.lamp = marker(level.lampStart.x, level.lampStart.y);
  s.lampGlow = marker();
  s.lampBounds = level.lampBounds;
  s.rayGraphics = marker();
  s.shadowGraphics = marker();
  s.hintText = marker();
  s.createWorldGeometry();
  s.createCheckpoints();
  s.createObstacles();
  s.createSensors();
  s.createPortal();
  s.createCompanion();
  s.createFinalActHud();
  s.restoreCheckpoint();
  s.player = register(shape(s.checkpointX ?? level.playerStart.x, level.playerStart.y, 128, 192));
  s.player.body.setSize(28, 38).setOffset(50, 104).setGravityY(1050);
  s.playerVisual = marker();
  s.createCollisions();
  s.updateAllBridges();
  s.completeLevel = () => { s.completed = true; };
  s.tick = () => {
    s.time.now += frame;
    s.levelElapsed += frame;
    world.update(s.time.now, frame);
    if (!s.checkPushiEncounter()) {
      s.updatePatrols(frame);
      s.updateAllBridges();
      s.updateSensors(frame);
      s.updatePlayerMovement(s.time.now);
      s.updateBridgeProgress();
      s.updateCheckpoints();
      s.updateFinalAct();
      if (s.pushi && s.pushiCommandTarget) {
        s.pushi.setPosition(Linear(s.pushi.x, s.pushiCommandTarget.x, .11), Linear(s.pushi.y, s.pushiCommandTarget.y, .14));
      }
      s.checkDeath();
      s.checkPortal();
    }
    world.postUpdate();
  };
  return s;
}

function walk(scene, until, maxSeconds = 12) {
  scene.mobileInput.right = true;
  for (let n = 0; n < maxSeconds * 60 && !until() && !scene.dead && !scene.completed; n++) scene.tick();
  scene.mobileInput.right = false;
  assert.ok(until(), `level ${scene.level.id}, stopped at ${scene.player.x.toFixed(1)}, dead=${scene.dead}, crossed=${scene.crossedBridges.size}`);
}

function guide(scene, step) {
  const source = scene.obstacles.find(o => o.data.id === step.crystalId || (step.gapId && o.data.gapId === step.gapId));
  scene.applyGuidedHint(step, source);
}

function solve(scene) {
  const level = scene.level;
  const steps = level.hintSteps ?? [{ ...level.hintPosition, gapId: level.gaps[0].id }];
  for (const sensor of scene.sensorObjects) {
    if (sensor.activated || sensor.data.requiresJump) continue;
    if (sensor.data.requiresCompanion) assert.equal(scene.commandPushiAnchor(), true);
    else guide(scene, steps.find(step => step.sensorId === sensor.data.id));
    for (let i = 0; i < 180 && !sensor.activated; i++) scene.tick();
    assert.ok(sensor.activated, `sensor ${sensor.data.id}`);
  }
  for (const item of scene.bridges) {
    if (scene.crossedBridges.has(item.id)) continue;
    const heart = scene.sensorObjects.find(sensor => sensor.data.requiresJump && sensor.data.crystalId === item.obstacleId);
    if (heart) {
      guide(scene, steps.find(step => step.sensorId === heart.data.id));
      for (let i = 0; i < 90; i++) scene.tick();
      assert.ok(heart.activated);
    } else {
      guide(scene, steps.find(step => step.gapId === item.gap.id));
    }
    assert.ok(item.active, `level ${level.id}, ${item.id}`);
    walk(scene, () => scene.crossedBridges.has(item.id));
  }
  if (level.id === 20) {
    walk(scene, () => scene.player.x >= 1511);
    scene.mobileInput.jump = true;
    scene.queueJump();
  }
  walk(scene, () => scene.completed);
}

for (const level of LEVELS) {
  test(`arcade route ${level.id}: cross actual bridges and reach the portal with guided lamp positions`, () => {
    const scene = setup(level);
    solve(scene);
    assert.equal(scene.crossedBridges.size, level.gaps.length);
    assert.ok(!scene.dead);
    if (level.id === 10) assert.ok(scene.pushiDiscovered);
    if (level.id === 20) {
      assert.equal(scene.finalPhase, 3);
      assert.ok(scene.sensorObjects[1].challengeComplete);
      assert.ok(level.obstacles[0].patrol, "freezing a patrol must never mutate LEVELS");
    }
  });
}

test("falling before meeting Pushi restarts the same level with the selected language", () => {
  const scene = setup(LEVELS[0], { language: "en" });
  walk(scene, () => scene.dead);
  assert.equal(scene.retry.levelIndex, 0);
  assert.equal(scene.retry.language, "en");
  solve(setup(LEVELS[0], scene.retry));
});

test("checkpoint retains the crossed bridge across a fall on the second gap", () => {
  const scene = setup(LEVELS[1]);
  guide(scene, scene.level.hintSteps[0]);
  walk(scene, () => scene.checkpointX !== null);
  assert.equal(scene.bridges[1].active, false);
  walk(scene, () => scene.dead);
  const retry = setup(LEVELS[1], scene.retry);
  assert.equal(retry.crossedBridges.size, 1);
  assert.equal(retry.player.x, scene.checkpointX);
  solve(retry);
});

test("the first bridge responds to a short drag even when frames are dropped", () => {
  const scene = setup(LEVELS[0]);
  const pointer = { id: 2, x: 45.5, y: 130, isDown: false };
  scene.lampDragPointerId = pointer.id;
  scene.lampPointer = pointer;
  scene.lampPressX = 117;
  scene.lampPressY = 130;
  scene.cameras.main.getWorldPoint = (x, y) => ({ x: x / 0.65, y: y / 0.65 });
  assert.equal(scene.bridges[0].active, false);
  scene.handlePointerUp({ id: 1, x: 840, y: 356 });
  assert.equal(scene.lampPointer, pointer);
  scene.handlePointerUp(pointer);
  assert.equal(scene.bridges[0].active, true);
  assert.equal(scene.lampPointer, null);
  walk(scene, () => scene.completed);
});

test("finale retry retains the memory sensor, then allows the heart leap", () => {
  const scene = setup(LEVELS[19]);
  guide(scene, scene.level.hintSteps[0]);
  for (let i = 0; i < 90; i++) scene.tick();
  walk(scene, () => scene.checkpointX !== null);
  walk(scene, () => scene.dead);
  const retry = setup(LEVELS[19], scene.retry);
  assert.equal(retry.finalPhase, 2);
  assert.equal(retry.sensorObjects[0].activated, true);
  solve(retry);
  assert.equal(retry.finalPhase, 3);
});

test("lamp hit area covers its center and all edges at phone and desktop zoom", () => {
  const scene = setup(LEVELS[0]);
  scene.textures.exists = () => true;
  scene.add.container = (x, y) => Object.assign(new Display(x, y), {
    setInteractive(hitArea) { this.input = { hitArea }; return this; },
    on: noop
  });
  scene.createLamp();
  scene.horizon = new Display();
  scene.cameras.main = { setViewport: noop, setZoom: noop, setBounds: noop, centerOn: noop };
  scene.uiCamera.setViewport = noop;
  const lamp = scene.lamp;
  for (const [width, height] of [[844, 390], [568, 320], [1366, 768]]) {
    scene.layoutWorld(width, height);
    const zoom = height / scene.level.world.height;
    // Phaser InputManager normalizes the pointer by the display origin before hit testing.
    const hit = (x, y) => lamp.input.hitArea.contains(lamp.displayOriginX + x / zoom, lamp.displayOriginY + y / zoom);
    assert.ok(hit(0, 0), "the center of the flame is interactive");
    for (const [x, y] of [[24, 0], [-24, 0], [0, -24], [0, 24], [16, 16], [-16, -16]]) {
      assert.ok(hit(x, y), "the grab area extends equally in every direction");
    }
    assert.ok(!hit(68, 0), "distant clicks do not move the lamp");
  }
});
