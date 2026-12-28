import { CHAPTERS, LEVELS } from "../data/levels.js";
import { getLevelTranslation, t } from "../i18n/translations.js";
import { getHudLayout, getPauseButtonPositions } from "../ui/HudLayout.js";
import { ShadowProjection } from "../mechanics/shadows/ShadowProjection.js";
import { mergeProgress, mergeNumericMapsMax } from "../platform/YandexSDK.js";
import { getJumpReleaseVelocity } from "../mechanics/MovementFeel.js";
import { getCompanionMotion } from "../mechanics/CompanionMotion.js";
import { findReachedCheckpoint, resolveCheckpointX } from "../mechanics/Checkpoint.js";
import { anchorShadowBridge, findPushiAnchorTarget, resolveBridgeShadow, shouldShowPushiRescue, PUSHI_ANCHOR_COOLDOWN_MS, PUSHI_ANCHOR_DURATION_MS } from "../mechanics/companion/ShadowAnchor.js";

const PROGRESS_KEY = "loop_progress_v1";
const LEGACY_PROGRESS_KEYS = ["loop_progress", "loopProgress"];
const COYOTE_TIME = 100;
const JUMP_BUFFER_TIME = 145;
const PLAYER_SPEED = 250;
const PLAYER_ACCELERATION = 1450;
const PLAYER_DRAG = 1850;
const JUMP_SPEED = 440;
const PLAYER_WIDTH = 28;
const PLAYER_HEIGHT = 38;

export class GameScene extends Phaser.Scene {
  constructor() {
    super("GameScene");
    this.level = null;
    this.levelIndex = 0;
    this.soundFX = null;
    this.sdk = null;
    this.progressData = {};
    this.newCyclePlus = false;
    this.runTimeMs = 0;
    this.finaleStarted = false;
    this.player = null;
    this.playerVisual = null;
    this.pushi = null;
    this.pushiDiscovered = false;
    this.pushiAnchorBridge = null;
    this.pushiAnchorCooldownUntil = 0;
    this.pushiCommandTarget = null;
    this.pushiRelaySensorId = null;
    this.platforms = [];
    this.obstacles = [];
    this.bridges = [];
    this.gaps = [];
    this.pointerOwners = new Map();
    this.mobileInput = { left: false, right: false, jump: false };
    this.jumpBufferUntil = 0;
    this.coyoteUntil = 0;
    this.wasGrounded = false;
    this.facing = 1;
    this.dead = false;
    this.completed = false;
    this.transitioning = false;
    this.levelElapsed = 0;
    this.levelStartTime = 0;
    this.paused = false;
    this.pauseOverlay = null;
    this.cleanupHandlers = [];
  }

  init(data = {}) {
    this.requestedLanguage = data.language ?? null;
    const requested = Number(data.levelIndex);
    let index = Number.isInteger(requested) ? requested : -1;
    if (index < 0 || index >= LEVELS.length) index = this.readSavedLevelIndex();
    this.levelIndex = Phaser.Math.Clamp(index, 0, LEVELS.length - 1);
    // The finale freezes one patrol. Its definition must survive retries and New Cycle+.
    const definition = LEVELS[this.levelIndex];
    this.level = { ...definition, obstacles: definition.obstacles.map(data => ({ ...data })) };
    this.newCyclePlus = Boolean(data.newCyclePlus);
    this.runTimeMs = Math.max(0, Number(data.runTimeMs) || 0);
    this.finaleStarted = false;
    this.finalPhase = 1;
    this.attemptTimeRecorded = false;
    this.paused = false;
    this.dead = false;
    this.completed = false;
    this.transitioning = false;
    this.levelElapsed = 0;
    this.jumpBufferUntil = 0;
    this.coyoteUntil = 0;
    this.pointerOwners.clear();
    this.enteredBridges = new Set();
    this.crossedBridges = new Set();
    this.mobileInput = { left: false, right: false, jump: false };
    this.jumpCutApplied = false;
    this.checkpointX = resolveCheckpointX(this.level, data.checkpointX);
    this.checkpointState = this.checkpointX !== null ? data.checkpointState : null;
    this.arzonCoreDetail = null;
    this.pushiAnchorBridge = null;
    this.pushiAnchorCooldownUntil = 0;
    this.pushiCommandTarget = null;
    this.pushiRelaySensorId = null;
    this.pushiPrison = null;
    this.lampFocusActive = false;
    this.finalActText = null;
    this.levelIntroTexts = null;
    this.resultPanel = null;
    this.facing = 1;
    this.lastFootstepTime = 0;
    this.lastStatus = "";
  }

  create() {
    if (!this.level) {
      this.scene.start("MenuScene");
      return;
    }
    this.soundFX = this.registry.get("soundFX") ?? null;
    this.sdk = this.registry.get("YandexSDK") ?? null;
    this.language = this.requestedLanguage ?? this.sdk?.getLanguage?.() ?? "ru";
    this.localizedLevel = getLevelTranslation(this.level.id, this.language);
    this.progressData = this.sdk?.progress ?? {};
    this.newCyclePlus = this.newCyclePlus || Boolean(this.progressData.newCyclePlus);
    this.recordAttempt();
    this.sdk?.gameplayStart?.();
    const world = this.level.world;
    this.cameras.main.setBackgroundColor(world.background ?? 0x09091b);
    this.physics.world.setBounds(0, 0, world.width, world.height);
    this.cameras.main.setBounds(0, 0, world.width, world.height);
    this.createBackdrop();
    this.createWorldGeometry();
    this.createCheckpoints();
    this.createWorldDecoration();
    this.createObstacles();
    this.createSensors();
    this.createLamp();
    this.createPlayer();
    this.createCompanion();
    this.createPortal();
    this.createHud();
    this.createFinalActHud();
    this.createTouchControls();
    this.createKeyboardControls();
    this.createCollisions();
    this.createHitboxDebug();
    if (!this.checkpointState) this.createLevelIntro();
    // The world uses a fixed vertical field of view. Controls stay in CSS pixels.
    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.restoreCheckpoint();
    for (const object of this.children.list) {
      (object.scrollFactorX === 0 ? this.cameras.main : this.uiCamera).ignore(object);
    }
    this.scale.on("resize", this.handleResize, this);
    this.handleResize({ width: this.scale.width, height: this.scale.height });
    this.updateAllBridges();
    this.levelStartTime = this.time.now;
    this.soundFX?.setLevelAtmosphere?.(this.levelIndex);
    this.soundFX?.startAmbient?.();
    this.cameras.main.fadeIn(320, 7, 7, 20);
    this.events.once("shutdown", this.handleShutdown, this);
    // Shutdown also runs before scene destruction. Never accumulate per-run destroy hooks.
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.on("gameout", this.handleAllPointersUp, this);
    this.input.on("pointermove", this.handleLampPointerMove, this);
    this.input.on("pointercancel", this.handlePointerUp, this);
    this.windowBlurHandler = () => {
      this.releaseAllInput();
      if (!this.paused && !this.sdk?.platformPaused) this.togglePause();
    };
    this.visibilityChangeHandler = () => {
      if (document.visibilityState === "hidden") this.windowBlurHandler();
    };
    window.addEventListener("blur", this.windowBlurHandler);
    document.addEventListener("visibilitychange", this.visibilityChangeHandler);
    this.cleanupHandlers.push(
      ["pointerup", this.handlePointerUp],
      ["pointerupoutside", this.handlePointerUp],
      ["gameout", this.handleAllPointersUp],
      ["pointermove", this.handleLampPointerMove],
      ["pointercancel", this.handlePointerUp]
    );
  }

  readSavedLevelIndex() {
    try {
      for (const key of [PROGRESS_KEY, ...LEGACY_PROGRESS_KEYS]) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        let parsed;
        try { parsed = JSON.parse(raw); } catch { parsed = Number(raw); }
        const levelNumber = Number(typeof parsed === "number"
          ? parsed
          : parsed?.level ?? parsed?.currentLevel ?? parsed?.lastUnlockedLevel ?? parsed?.unlockedLevel ?? 1);
        if (Number.isFinite(levelNumber)) return Phaser.Math.Clamp(Math.floor(levelNumber) - 1, 0, LEVELS.length - 1);
      }
    } catch (error) {
      console.warn("[LOOP] Не удалось прочитать прогресс:", error);
    }
    return 0;
  }

  createBackdrop() {
    const { width, height } = this.level.world;
    this.valley = this.textures.exists("valley")
      ? this.add.image(0, 0, "valley").setOrigin(0).setDepth(-22)
      : null;
    const wash = [0x040828, 0x160b3c, 0x290e36, 0x341833][this.level.chapter - 1];
    this.horizon = this.add.rectangle(0, 0, width, height, wash, 0.22).setOrigin(0).setDepth(-21);
    // Keep silhouettes and chapter-specific landmarks in a nearer plane.
    const chapterIndex = Phaser.Math.Clamp(Math.ceil(this.level.id / 5) - 1, 0, 3);
    const chapterTheme = CHAPTERS[chapterIndex].theme;
    const chapterAccent = chapterTheme.accent;
    const ancientSigil = this.add.graphics().setDepth(-19).setScrollFactor(0.16, 1).setAlpha(0.55);
    ancientSigil.lineStyle(2, chapterAccent, 0.13);
    ancientSigil.strokeCircle(width * 0.72, 292, 126);
    ancientSigil.lineStyle(1, chapterAccent, 0.09);
    ancientSigil.strokeCircle(width * 0.72, 292, 164);
    ancientSigil.lineBetween(width * 0.72 - 184, 292, width * 0.72 + 184, 292);
    ancientSigil.lineBetween(width * 0.72, 108, width * 0.72, 476);
    ancientSigil.lineStyle(3, chapterAccent, 0.08);
    ancientSigil.strokeCircle(width * 0.72, 292, 76);
    const monoliths = this.add.graphics().setDepth(-14).setScrollFactor(0.42, 1).setY(72).setAlpha(0.52);
    for (let i = 0; i < 7; i++) {
      const x = 70 + i * (width / 6);
      const h = 90 + ((i * 47 + this.level.id * 13) % 105);
      monoliths.fillStyle(chapterIndex % 2 ? 0x29204f : 0x1b3150, 0.24);
      monoliths.fillPoints([
        new Phaser.Geom.Point(x - 18, 432),
        new Phaser.Geom.Point(x - 10, 432 - h),
        new Phaser.Geom.Point(x + 10, 432 - h - 18),
        new Phaser.Geom.Point(x + 24, 432)
      ], true);
      monoliths.lineStyle(1, chapterAccent, 0.16);
      monoliths.lineBetween(x + 1, 432 - h + 12, x + 1, 432 - 12);
      monoliths.fillStyle(chapterAccent, 0.16);
      monoliths.fillCircle(x + 1, 432 - h + 18, 2.2);
    }
    // Each chapter gets a distinct architectural silhouette, not just a color swap.
    const landmarks = this.add.graphics().setDepth(-13).setScrollFactor(0.48, 1).setY(68).setAlpha(0.6);
    for (let index = 0; index < 5; index++) {
      const x = 150 + index * (width / 5);
      const baseY = 432;
      const height = 112 + ((index * 37 + this.level.id * 11) % 74);
      if (chapterTheme.architecture === "sanctuary") {
        landmarks.fillStyle(chapterTheme.silhouette, 0.34);
        landmarks.fillRect(x - 30, baseY - height, 18, height);
        landmarks.fillRect(x + 12, baseY - height, 18, height);
        landmarks.fillRect(x - 42, baseY - height - 12, 84, 16);
        landmarks.lineStyle(2, chapterAccent, 0.22);
        landmarks.strokeCircle(x, baseY - height - 12, 28);
        landmarks.lineBetween(x - 8, baseY - height + 8, x - 8, baseY - 18);
        landmarks.lineBetween(x + 8, baseY - height + 8, x + 8, baseY - 18);
      } else if (chapterTheme.architecture === "resonance") {
        landmarks.fillStyle(chapterTheme.silhouette, 0.3);
        landmarks.fillTriangle(x - 34, baseY, x, baseY - height, x + 34, baseY);
        landmarks.lineStyle(3, chapterAccent, 0.22);
        landmarks.strokeCircle(x, baseY - height * 0.58, 26 + (index % 2) * 8);
        landmarks.lineStyle(1, chapterTheme.secondary, 0.28);
        landmarks.lineBetween(x - 46, baseY - height * 0.58, x + 46, baseY - height * 0.58);
        landmarks.fillCircle(x, baseY - height * 0.58, 4);
      } else if (chapterTheme.architecture === "fracture") {
        landmarks.fillStyle(chapterTheme.silhouette, 0.42);
        landmarks.fillPoints([
          new Phaser.Geom.Point(x - 42, baseY), new Phaser.Geom.Point(x - 18, baseY - height * 0.72),
          new Phaser.Geom.Point(x - 4, baseY - height), new Phaser.Geom.Point(x + 10, baseY - height * 0.48),
          new Phaser.Geom.Point(x + 38, baseY - height * 0.86), new Phaser.Geom.Point(x + 48, baseY)
        ], true);
        landmarks.lineStyle(2, chapterAccent, 0.28);
        landmarks.lineBetween(x - 4, baseY - height, x + 10, baseY - height * 0.48);
        landmarks.lineBetween(x + 10, baseY - height * 0.48, x - 22, baseY - height * 0.2);
      } else {
        landmarks.fillStyle(chapterTheme.silhouette, 0.38);
        landmarks.fillRect(x - 5, baseY - height, 10, height);
        landmarks.fillRect(x - 36, baseY - 20, 72, 20);
        landmarks.lineStyle(3, chapterAccent, 0.24);
        landmarks.strokeCircle(x, baseY - height * 0.62, 34);
        landmarks.lineStyle(1.5, chapterTheme.secondary, 0.3);
        for (let spoke = 0; spoke < 8; spoke++) {
          const angle = spoke * Math.PI / 4;
          landmarks.lineBetween(
            x + Math.cos(angle) * 22, baseY - height * 0.62 + Math.sin(angle) * 22,
            x + Math.cos(angle) * 42, baseY - height * 0.62 + Math.sin(angle) * 42
          );
        }
        landmarks.fillCircle(x, baseY - height * 0.62, 5);
      }
    }
    const stars = this.add.graphics().setDepth(-15);
    for (let i = 0; i < Math.ceil(width / 12); i++) {
      const x = Phaser.Math.Between(0, width);
      const y = Phaser.Math.Between(20, 390);
      stars.fillStyle(0x9dbdff, Phaser.Math.FloatBetween(0.12, 0.45));
      stars.fillCircle(x, y, Phaser.Math.FloatBetween(0.5, 1.5));
    }
    this.motes = Array.from({ length: 28 }, (_, i) => ({
      x: (i * 197 + this.level.id * 83) % width,
      y: 180 + (i * 91) % 303,
      phase: i * 2.4, speed: 0.0007 + i % 4 * 0.00018
    }));
    this.moteGraphics = this.add.graphics().setDepth(-5);
  }

  layoutWorld(width, height) {
    const { width: worldWidth, height: worldHeight } = this.level.world;
    const camera = this.cameras.main;
    const zoom = height / worldHeight;
    const viewWidth = width / zoom;
    const gutter = Math.max(0, (viewWidth - worldWidth) / 2);
    camera.setViewport(0, 0, width, height);
    this.uiCamera.setViewport(0, 0, width, height);
    if (!this.finaleStarted) camera.setZoom(zoom);
    camera.setBounds(-gutter, 0, worldWidth + 2 * gutter, worldHeight);
    if (!this.finaleStarted) {
      camera.centerOn(this.lampFocusActive ? this.lamp.x : this.player.x, worldHeight / 2);
    }
    this.horizon.setPosition(-gutter, 0).setSize(worldWidth + 2 * gutter, worldHeight);
    if (this.valley) {
      const parallax = 0.19;
      const span = viewWidth + Math.max(0, worldWidth - viewWidth) * parallax;
      const scale = Math.max(span / this.valley.width, worldHeight / this.valley.height);
      const overflow = (this.valley.width * scale - span) / 2;
      // Preserve the parallax origin even when the camera is zoomed out.
      this.valley.setScale(scale).setScrollFactor(parallax, 1)
        .setPosition(-overflow - gutter + (width - viewWidth) * (1 - parallax) / 2,
          (worldHeight - this.valley.height * scale) * 0.32);
    }
    this.lamp.input.hitArea.radius = Math.max(40, 26 / zoom);
  }

  createCheckpoints() {
    const platforms = this.level.platforms ?? [];
    this.checkpoints = platforms.slice(1, -1).map((platform, index) => {
      const x = platform.x + platform.width / 2;
      const y = this.worldGroundY - 5;
      const glow = this.add.circle(x, y, 22, 0x8c79ff, 0.1).setDepth(5);
      const ring = this.add.circle(x, y, 13, 0x15142f, 0.92).setStrokeStyle(2, 0x9b8cff, 0.72).setDepth(6);
      const core = this.add.circle(x, y, 4, 0x8ceeff, 0.9).setDepth(7);
      const rune = this.add.graphics().setDepth(6);
      rune.lineStyle(1.2, 0xd5caff, 0.7);
      rune.lineBetween(x - 7, y, x + 7, y);
      rune.lineBetween(x, y - 7, x, y + 7);
      this.tweens.add({ targets: glow, alpha: { from: 0.06, to: 0.22 }, scale: { from: 0.88, to: 1.18 }, duration: 1450, yoyo: true, repeat: -1 });
      const activated = this.checkpointX !== null && x <= this.checkpointX;
      if (activated) {
        glow.setFillStyle(0x58eaff, 0.24);
        ring.setStrokeStyle(3, 0x8df4ff, 1);
        core.setFillStyle(0xeaffff, 1);
      }
      return { x, y, glow, ring, core, rune, activated, index };
    });
    this.checkpointToast = this.add.text(this.scale.width / 2, 84, this.language === "ru" ? "ТОЧКА СОХРАНЕНИЯ" : "CHECKPOINT REACHED", {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "13px", fontStyle: "900",
      color: "#b9f5ff", stroke: "#08091b", strokeThickness: 4,
      letterSpacing: 2, align: "center"
    }).setOrigin(0.5).setScrollFactor(0).setDepth(70).setAlpha(0);
  }

  updateCheckpoints() {
    if (!this.checkpoints?.length || !this.player?.body) return;
    const body = this.player.body;
    if (!(body.blocked.down || body.touching.down)) return;
    const reached = findReachedCheckpoint(this.checkpoints, this.player.x, true, this.checkpointX, 30);
    if (!reached || reached.x <= (this.checkpointX ?? 0)) return;
    const passed = this.bridges.filter(item => item.gap.x + item.gap.width <= reached.x);
    if (!passed.every(item => this.crossedBridges.has(item.id))) return;
    // Keep only completed crossings and permanent switches. A timed shadow or
    // a partially charged sensor must never become permanent on respawn.
    this.checkpointState = {
      crossed: passed.map(item => item.id),
      locked: passed.filter(item => item.fixed).map(item => [item.id, item.fixedShadow]),
      sensors: this.sensorObjects.filter(sensor => sensor.activated && !sensor.data.holdToMaintain)
        .map(sensor => sensor.data.id),
      lamp: { x: this.lamp.x, y: this.lamp.y }
    };
    reached.activated = true;
    this.checkpointX = reached.x;
    reached.glow.setFillStyle(0x58eaff, 0.24);
    reached.ring.setStrokeStyle(3, 0x8df4ff, 1);
    reached.core.setFillStyle(0xeaffff, 1);
    this.soundFX?.playCrystal?.();
    this.checkpointToast?.setAlpha(1).setText(this.language === "ru" ? "ТОЧКА СОХРАНЕНИЯ" : "CHECKPOINT REACHED");
    this.tweens.killTweensOf(this.checkpointToast);
    this.tweens.add({ targets: this.checkpointToast, alpha: 0, delay: 1250, duration: 450 });
  }

  restoreCheckpoint() {
    const saved = this.checkpointState;
    if (!saved) return;
    this.lamp.setPosition(saved.lamp.x, saved.lamp.y);
    for (const id of saved.crossed) this.crossedBridges.add(id);
    for (const sensor of this.sensorObjects) {
      if (saved.sensors.includes(sensor.data.id)) this.activateSensor(sensor, true);
    }
    for (const [id, shadow] of saved.locked) {
      const item = this.bridges.find(bridge => bridge.id === id);
      if (item && shadow?.active) {
        item.fixed = true;
        item.fixedShadow = shadow;
      }
    }
  }

  createWorldGeometry() {
    const groundY = this.level.world.groundY;
    this.gaps = this.level.gaps ?? [];
    this.platforms = [];
    for (const data of this.level.platforms ?? []) {
      const platform = this.add.rectangle(
        data.x + data.width / 2, data.y + data.height / 2,
        data.width, data.height, 0x20264f, 1
      ).setFillStyle(0x050b20, 1).setDepth(2);
      this.physics.add.existing(platform, true);
      platform.body.setSize(data.width, data.height);
      this.platforms.push(platform);
      if (this.textures.exists("stone")) {
        // Crop the last tile instead of stretching narrow islands or covering a gap.
        const unit = 0.58;
        const tileWidth = this.textures.get("stone").getSourceImage().width * unit;
        for (let dx = 0; dx < data.width; dx += tileWidth) {
          const strip = this.add.image(data.x + dx, data.y - 228 * unit, "stone")
            .setOrigin(0).setScale(unit).setDepth(3);
          strip.setCrop(0, 0, Math.min(strip.width, (data.width - dx) / unit), strip.height);
        }
      }
      this.add.rectangle(data.x, data.y, data.width, 2, 0x90f4ff, 0.62).setOrigin(0).setDepth(4);
    }
    for (const gap of this.gaps) {
      this.add.rectangle(gap.x, groundY, gap.width, gap.height, 0x050619, 0.53)
        .setOrigin(0).setDepth(1);
    }
    this.worldGroundY = groundY;
  }

  createWorldDecoration() {
    const graphics = this.add.graphics().setDepth(3.5);
    const chapterIndex = Phaser.Math.Clamp(Math.ceil(this.level.id / 5) - 1, 0, 3);
    const accent = CHAPTERS[chapterIndex].theme.accent;
    const groundY = this.worldGroundY;
    for (const platform of this.level.platforms ?? []) {
      const left = platform.x;
      const right = platform.x + platform.width;
      graphics.lineStyle(2, accent, 0.22);
      graphics.lineBetween(left + 4, groundY + 4, left + 4, groundY + 30);
      graphics.lineBetween(right - 4, groundY + 4, right - 4, groundY + 30);
      graphics.fillStyle(accent, 0.16);
      graphics.fillTriangle(left + 4, groundY + 5, left + 18, groundY + 5, left + 4, groundY + 19);
      graphics.fillTriangle(right - 4, groundY + 5, right - 18, groundY + 5, right - 4, groundY + 19);
    }
    for (const gap of this.gaps) {
      const center = gap.x + gap.width / 2;
      graphics.fillStyle(0x050714, 0.28);
      graphics.fillTriangle(gap.x + 8, groundY + 8, center, groundY + 88, gap.x + gap.width - 8, groundY + 8);
      for (let index = 0; index < 5; index++) {
        const x = gap.x + 18 + index * Math.max(18, (gap.width - 36) / 4);
        const depth = 28 + ((index * 19 + this.level.id * 7) % 54);
        graphics.lineStyle(1, accent, 0.13 + (index % 2) * 0.04);
        graphics.lineBetween(x, groundY + 12, x + (index % 2 ? 7 : -6), groundY + depth);
        graphics.fillStyle(accent, 0.16);
        graphics.fillCircle(x, groundY + depth, 1.5);
      }
      graphics.lineStyle(2, accent, 0.2);
      graphics.lineBetween(gap.x + 4, groundY + 4, gap.x + 18, groundY + 4);
      graphics.lineBetween(gap.x + gap.width - 18, groundY + 4, gap.x + gap.width - 4, groundY + 4);
    }
    this.groundDecoration = graphics;
  }

  createObstacles() {
    this.obstacles = [];
    this.bridges = [];
    const crystals = (this.level.obstacles ?? []).filter(item => item.type === "crystal");
    for (const data of this.level.obstacles ?? []) {
      const color = data.color ?? (data.type === "crystal" ? 0x70eaff : 0x9a6cff);
      const art = this.add.rectangle(
        data.x + data.width / 2, data.y + data.height / 2,
        data.width, data.height, color, data.type === "crystal" ? 0.12 : 0.55
      ).setStrokeStyle(data.type === "crystal" ? 1 : 2, color, data.type === "crystal" ? 0.2 : 0.95).setDepth(7);
      const core = this.add.rectangle(art.x, art.y, data.width * 0.62, data.height * 0.58, 0xd9faff, 0.06)
        .setStrokeStyle(1, 0xc5faff, 0.18).setDepth(8);
      const detail = this.add.graphics().setPosition(art.x, art.y).setDepth(9);
      if (data.type === "crystal") {
        art.setVisible(false);
        core.setVisible(false);
        const halfW = data.width * 0.48;
        const halfH = data.height * 0.5;
        detail.fillStyle(0x0b2548, 0.88);
        detail.beginPath();
        detail.moveTo(0, -halfH);
        detail.lineTo(halfW * 0.82, -halfH * 0.3);
        detail.lineTo(halfW, halfH * 0.18);
        detail.lineTo(0, halfH);
        detail.lineTo(-halfW, halfH * 0.18);
        detail.lineTo(-halfW * 0.82, -halfH * 0.3);
        detail.closePath();
        detail.fillPath();
        detail.lineStyle(2, 0xdafaff, 0.82);
        detail.strokePath();
        detail.fillStyle(color, 0.72);
        detail.fillTriangle(-halfW, halfH * 0.18, 0, -halfH, 0, halfH);
        detail.fillStyle(color, 0.58);
        detail.fillTriangle(0, -halfH, halfW, halfH * 0.18, 0, halfH * 0.15);
        detail.fillStyle(0xffffff, 0.76);
        detail.fillTriangle(-halfW * 0.82, -halfH * 0.3, 0, -halfH, -halfW * 0.38, -halfH * 0.18);
        detail.fillStyle(0xf4ffff, 0.58);
        detail.fillTriangle(0, -halfH + 5, halfW * 0.68, -halfH * 0.28, 0, halfH * 0.08);
        detail.fillStyle(0x172b58, 0.22);
        detail.fillTriangle(0, halfH * 0.08, halfW, halfH * 0.18, 0, halfH - 3);
        detail.lineStyle(1, 0xffffff, 0.42);
        detail.lineBetween(0, -halfH + 5, 0, halfH - 4);
        detail.lineBetween(-halfW * 0.48, -halfH * 0.12, 0, halfH * 0.08);
        detail.lineBetween(halfW * 0.48, -halfH * 0.12, 0, halfH * 0.08);
        detail.fillStyle(0xffffff, 0.98);
        detail.fillTriangle(-5, 0, 0, -9, 5, 0);
        detail.fillTriangle(-5, 0, 0, 9, 5, 0);
      } else {
        detail.fillStyle(color, 0.12);
        detail.fillRect(-data.width / 2, -data.height / 2, data.width, data.height);
        detail.lineStyle(1, 0xffd5f6, 0.5);
        for (let stripeY = -data.height / 2 + 12; stripeY < data.height / 2; stripeY += 22) {
          detail.lineBetween(-data.width / 2, stripeY, data.width / 2, stripeY + 10);
        }
        detail.lineStyle(1, 0xffffff, 0.24);
        detail.lineBetween(0, -data.height / 2, 0, data.height / 2);
      }
      const halo = this.add.circle(art.x, art.y, Math.max(data.width, data.height) * 0.58, color, 0.07).setDepth(6);
      this.tweens.add({ targets: halo, alpha: { from: 0.035, to: 0.13 }, scale: { from: 0.86, to: 1.12 }, duration: 1300, yoyo: true, repeat: -1 });
      let physicsBody = null;
      if (data.type === "barrier") {
        this.physics.add.existing(art);
        physicsBody = art.body;
        physicsBody.setAllowGravity(false);
        physicsBody.setImmovable(true);
        physicsBody.setSize(data.width, data.height);
      }
      const obstacle = { data, art, core, detail, halo, physicsBody, x: data.x, y: data.y, width: data.width, height: data.height, direction: data.patrol?.direction ?? 1 };
      this.obstacles.push(obstacle);
      if (data.type === "crystal") {
        const bridgeNumber = Number(String(data.bridgeId ?? "").match(/(\d+)$/)?.[1]);
        const gap = this.gaps.find(item => item.bridgeId === data.bridgeId) ??
          (Number.isInteger(bridgeNumber) && bridgeNumber > 0 ? this.gaps[bridgeNumber - 1] : null) ??
          this.gaps[crystals.indexOf(data)];
        if (gap) this.createBridge(data, gap);
      }
    }
    if (this.bridges.length < this.gaps.length) {
      for (let index = this.bridges.length; index < this.gaps.length; index++) {
        const gap = this.gaps[index];
        this.createBridge(null, gap);
      }
    }
  }

  createBridge(obstacleData, gap) {
    const centerX = gap.x + gap.width / 2;
    const bridge = this.add.rectangle(centerX, this.worldGroundY + 6, gap.width, 12, 0x69eaff, 0.08)
      .setStrokeStyle(2, 0x83f1ff, 0.12).setDepth(5);
    this.physics.add.existing(bridge);
    bridge.body.setAllowGravity(false);
    bridge.body.setImmovable(true);
    bridge.body.setSize(gap.width, 12);
    bridge.body.enable = false;
    const glow = this.add.rectangle(centerX, this.worldGroundY + 6, gap.width, 22, 0x45dfff, 0.05).setDepth(4);
    this.bridges.push({
      id: obstacleData?.bridgeId ?? "bridge-" + (this.bridges.length + 1),
      obstacleId: obstacleData?.id ?? null,
      gap, bridge, glow, active: false, fixed: false, fixedShadow: null, shadow: null, material: 0
    });
  }

  createLamp() {
    const start = this.level.lampStart;
    const bounds = this.level.lampBounds;
    this.lampBounds = bounds;
    if (!this.textures.exists("radiance")) {
      const texture = this.textures.createCanvas("radiance", 256, 256);
      const ctx = texture.getContext();
      const halo = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      halo.addColorStop(0, "#fffbde");
      halo.addColorStop(0.18, "#ffcd76a6");
      halo.addColorStop(0.46, "#ff983934");
      halo.addColorStop(1, "#fdb66800");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 256, 256);
      texture.refresh();
    }
    this.lampGlow = this.add.image(start.x, start.y, "radiance").setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
    this.lampCoreGlow = this.add.image(start.x, start.y, "radiance").setDepth(11);
    this.tweens.add({ targets: this.lampGlow, scale: { from: 0.78, to: 1.06 }, alpha: { from: 0.54, to: 0.82 }, duration: 1800, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    this.lamp = this.add.container(start.x, start.y).setDepth(12);
    const lampGraphic = this.add.graphics();
    lampGraphic.fillStyle(0xffe6a3, 1).fillCircle(0, 0, 16);
    lampGraphic.fillStyle(0xfffef2, 1).fillCircle(-1, -1, 13);
    lampGraphic.lineStyle(1.7, 0xffe6af, 0.92).strokeCircle(0, 0, 23);
    lampGraphic.lineStyle(1, 0xffe6af, 0.7).strokeEllipse(0, 0, 71, 37);
    lampGraphic.fillStyle(0xfff5bd, 1).fillCircle(35, 0, 3).fillCircle(-35, 0, 2);
    this.lamp.add(lampGraphic);
    this.tweens.add({ targets: lampGraphic, angle: 360, duration: 9000, repeat: -1 });
    this.lamp.setSize(58, 58);
    // InputManager adds the container's display origin before testing the point.
    const { displayOriginX, displayOriginY } = this.lamp;
    this.lamp.setInteractive(new Phaser.Geom.Circle(displayOriginX, displayOriginY, 46), Phaser.Geom.Circle.Contains);
    this.lampPointer = null;
    this.lampDragPointerId = null;
    this.lamp.on("pointerdown", pointer => {
      if (this.transitioning || this.paused || this.dead || this.completed || this.lampDragPointerId !== null) return;
      this.lampDragPointerId = pointer.id;
      this.lampPointer = pointer;
      this.lampPressX = pointer.x;
      this.lampPressY = pointer.y;
      this.soundFX?.beginLampFeedback?.();
      this.dismissIntro();
    });
    this.rayGraphics = this.add.graphics().setDepth(10);
    this.shadowGraphics = this.add.graphics().setDepth(4);
    this.lightDustGraphics = this.add.graphics().setDepth(10);
    this.lightDust = Array.from({ length: 22 }, (_, index) => ({
      phase: index * 2.399, speed: 0.35 + (index % 5) * 0.09,
      radius: 0.7 + (index % 3) * 0.35, drift: 12 + (index % 4) * 7
    }));
  }

  createPlayer() {
    const start = this.level.playerStart;
    const spawnX = this.checkpointX ?? start.x;
    this.player = this.physics.add.sprite(spawnX, start.y, "arzon");
    this.player.setVisible(false);
    this.player.setSize(PLAYER_WIDTH, PLAYER_HEIGHT);
    // Align the invisible physics capsule with Arzon's visible feet.
    this.player.setOffset((this.player.width - PLAYER_WIDTH) / 2, this.player.height / 2 + 46 - PLAYER_HEIGHT);
    this.physics.world.setBoundsCollision(true, true, true, false);
    this.player.setCollideWorldBounds(true);
    this.player.setGravityY(1050);
    this.player.setMaxVelocity(PLAYER_SPEED, 900);
    this.player.setDragX(PLAYER_DRAG);
    this.player.setBounce(0);
    this.playerVisual = this.add.container(spawnX, start.y).setDepth(20);
    this.mantle = this.add.graphics();
    this.playerVisual.add(this.mantle);
    this.arzon = this.add.image(0, 0, "arzon").setDisplaySize(61.3, 92);
    this.arzonBaseScaleX = this.arzon.scaleX;
    this.arzonBaseScaleY = this.arzon.scaleY;
    this.playerVisual.add(this.arzon);
    this.arzonLegs = this.add.graphics();
    this.playerVisual.add(this.arzonLegs);
    this.arzonGroundRim = this.add.ellipse(spawnX, this.worldGroundY + 1, 38, 9, 0x3bcfff, 0.12).setDepth(17);
    this.arzonShadow = this.add.ellipse(spawnX, this.worldGroundY + 4, 34, 6, 0x02040e, 0.62).setDepth(18);
    this.arzonAura = this.add.circle(spawnX, start.y, 29, 0x53eaff, 0.075).setDepth(19);
    this.landingDustGraphics = this.add.graphics().setDepth(19);
    this.landingDust = [];
    this.playerVisual.setScale(1);
    this.cameras.main.startFollow(this.player, false, 0.11, 0.11);
    this.wasGrounded = false;
    this.landSquash = 0;
  }

  createCompanion() {
    if (!this.level.companionAvailable) {
      this.pushi = null;
      this.pushiDiscovered = false;
      return;
    }
    const start = this.level.playerStart;
    let localProgress = {};
    try {
      localProgress = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    } catch {}
    const encounter = shouldShowPushiRescue(this.level.id, this.progressData, localProgress);
    const spawnX = encounter ? 760 : (this.checkpointX ?? start.x) - 55;
    const spawnY = encounter ? this.worldGroundY - 25 : start.y + 21;
    this.pushiDiscovered = !encounter;
    this.pushiShadow = this.add.ellipse(spawnX, this.worldGroundY + 4, 26, 5.5, 0x050611, 0.62)
      .setDepth(18).setAlpha(encounter ? 0 : 1);
    this.pushiAura = this.add.circle(spawnX, spawnY - 5, 19, 0x9b63ff, 0.12)
      .setDepth(19).setAlpha(encounter ? 0 : 1);
    this.pushi = this.add.image(spawnX, spawnY, "pushi").setDisplaySize(45.3, 50).setDepth(20)
      .setAlpha(encounter ? 0 : 1);
    this.pushiBaseScaleX = this.pushi.scaleX;
    this.pushiBaseScaleY = this.pushi.scaleY;
    this.pushiTailGraphics = this.add.graphics().setDepth(19).setAlpha(encounter ? 0 : 1);
    this.pushiFeet = this.add.graphics().setDepth(21).setAlpha(encounter ? 0 : 1);
    if (encounter) {
      this.pushiPrison = this.add.graphics().setPosition(spawnX, spawnY).setDepth(22);
      this.pushiPrison.fillGradientStyle(0x5b3eaf, 0x9c6dff, 0x20194f, 0x7042c4, 0.34);
      this.pushiPrison.fillPoints([
        new Phaser.Geom.Point(0, -43), new Phaser.Geom.Point(31, -15),
        new Phaser.Geom.Point(25, 30), new Phaser.Geom.Point(0, 43),
        new Phaser.Geom.Point(-25, 30), new Phaser.Geom.Point(-31, -15)
      ], true);
      this.pushiPrison.lineStyle(2, 0xd5b7ff, 0.82);
      this.pushiPrison.strokePoints([
        new Phaser.Geom.Point(0, -43), new Phaser.Geom.Point(31, -15),
        new Phaser.Geom.Point(25, 30), new Phaser.Geom.Point(0, 43),
        new Phaser.Geom.Point(-25, 30), new Phaser.Geom.Point(-31, -15)
      ], true);
      this.pushiPrison.lineStyle(1, 0xf0dcff, 0.52);
      this.pushiPrison.lineBetween(-18, -22, 16, 24);
      this.pushiPrison.lineBetween(17, -23, -15, 25);
      this.pushiPrison.fillStyle(0xc9a8ff, 0.18);
      this.pushiPrison.fillCircle(-12, -16, 7);
    }
    this.pushiTarget = new Phaser.Math.Vector2(spawnX, spawnY);
    this.pushiResonanceBeam = this.add.graphics().setDepth(19);
    this.pushiDanger = false;
  }

  checkPushiEncounter() {
    if (this.level.id !== 10 || this.pushiDiscovered || this.player.x < 650) return false;
    this.pushiDiscovered = true;
    this.sdk?.saveProgress?.({ pushiDiscovered: true });
    try {
      const stored = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...stored, pushiDiscovered: true }));
    } catch (error) {
      console.warn("[LOOP] Не удалось сохранить встречу с Пуши:", error);
    }
    this.transitioning = true;
    this.player.setVelocity(0, 0);
    this.pushi.setAlpha(1).setScale(this.pushiBaseScaleX * 0.55, this.pushiBaseScaleY * 0.55);
    this.pushiFeet?.setAlpha(1);
    this.pushiTailGraphics?.setAlpha(1);
    this.pushiPrison?.setAlpha(0.82);
    this.pushiAura.setAlpha(0.25).setScale(0.6);
    this.pushiShadow.setAlpha(0.7);
    this.tweens.add({
      targets: this.pushi, scaleX: this.pushiBaseScaleX, scaleY: this.pushiBaseScaleY,
      duration: 720, ease: "Back.Out"
    });
    this.tweens.add({ targets: this.pushiAura, alpha: 0.12, scale: 1.25, duration: 1100, yoyo: true, ease: "Sine.easeOut" });
    if (this.pushiPrison) {
      this.tweens.add({ targets: this.pushiPrison, alpha: 0, duration: 680, ease: "Cubic.easeOut",
        onComplete: () => { this.pushiPrison?.destroy(); this.pushiPrison = null; } });
    }
    this.cameras.main.flash(420, 116, 76, 255);
    this.soundFX?.playCrystal?.();
    this.time.delayedCall(950, () => {
      this.transitioning = false;
      const anchorControl = this.touchControls?.find(control => control.action === "anchor");
      if (anchorControl) {
        anchorControl.graphic.setAlpha(0.82);
        anchorControl.text.setAlpha(1);
        anchorControl.zone.setInteractive();
      }
      this.showCompanionMessage(t("companion.rescued", this.language));
    });
    return true;
  }

  showCompanionMessage(message) {
    if (!this.hintText) return;
    this.tweens.killTweensOf(this.hintText);
    this.hintText.setText(message).setAlpha(1);
    this.tweens.add({ targets: this.hintText, alpha: 0, delay: 5600, duration: 650, ease: "Sine.easeIn" });
  }

  commandPushiAnchor() {
    if (!this.pushi || !this.pushiDiscovered || this.level.id < 10 || this.transitioning || this.paused) return false;
    const now = this.levelElapsed;
    if (now < this.pushiAnchorCooldownUntil) {
      this.showCompanionMessage(t("companion.cooldown", this.language));
      return false;
    }
    const relay = (this.sensorObjects ?? []).find(sensor =>
      sensor.data.requiresCompanion && !sensor.activated && !sensor.challengeComplete
    );
    if (relay) {
      if (this.pushiRelaySensorId === relay.data.id) {
        this.pushiRelaySensorId = null;
        this.pushiCommandTarget = null;
        this.showCompanionMessage(t("companion.recalled", this.language));
        return true;
      }
      this.pushiRelaySensorId = relay.data.id;
      this.pushiCommandTarget = new Phaser.Math.Vector2(
        relay.data.x + relay.data.width / 2,
        relay.data.y + relay.data.height / 2
      );
      this.soundFX?.playBridgeLock?.();
      this.showCompanionMessage(t("companion.relayCommand", this.language));
      return true;
    }
    const chosen = findPushiAnchorTarget(this.bridges, this.obstacles, this.player.x);
    if (!chosen || !anchorShadowBridge(chosen, now, PUSHI_ANCHOR_DURATION_MS)) {
      this.showCompanionMessage(t("companion.needBridge", this.language));
      return false;
    }
    this.pushiAnchorBridge = chosen;
    this.pushiAnchorCooldownUntil = now + PUSHI_ANCHOR_COOLDOWN_MS;
    this.pushiCommandTarget = new Phaser.Math.Vector2(chosen.gap.x + chosen.gap.width / 2, this.worldGroundY - 25);
    this.soundFX?.playBridgeLock?.();
    this.showCompanionMessage(t("companion.anchored", this.language));
    return true;
  }

  createPortal() {
    const data = this.level.portal;
    this.portal = this.add.container(data.x + data.width / 2, data.y + data.height / 2).setDepth(11);
    const aura = this.add.ellipse(0, 0, data.width * 1.45, data.height * 1.3, 0x765bff, 0.1)
      .setBlendMode(Phaser.BlendModes.ADD);
    const outerOrbit = this.add.graphics();
    outerOrbit.lineStyle(1.5, 0x987cff, 0.42);
    outerOrbit.strokeEllipse(0, 0, data.width * 1.08, data.height * 1.22);
    outerOrbit.lineStyle(1, 0x59eaff, 0.28);
    outerOrbit.strokeEllipse(0, 0, data.width * 1.22, data.height * 0.9);
    const ring = this.add.graphics();
    ring.lineStyle(5, 0x987cff, 0.95);
    ring.strokeEllipse(0, 0, data.width * 0.78, data.height * 0.98);
    ring.lineStyle(2, 0x59eaff, 0.8);
    ring.strokeEllipse(0, 0, data.width * 0.48, data.height * 0.76);
    ring.fillStyle(0x754dff, 0.17);
    ring.fillEllipse(0, 0, data.width * 0.6, data.height * 0.84);
    const innerOrbit = this.add.graphics();
    innerOrbit.lineStyle(1.5, 0xc5b5ff, 0.72);
    innerOrbit.strokeEllipse(0, 0, data.width * 0.34, data.height * 0.58);
    innerOrbit.lineStyle(1, 0x8cf4ff, 0.6);
    innerOrbit.lineBetween(-data.width * 0.18, 0, data.width * 0.18, 0);
    innerOrbit.lineBetween(0, -data.height * 0.27, 0, data.height * 0.27);
    const core = this.add.ellipse(0, 0, data.width * 0.2, data.height * 0.28, 0xc5b5ff, 0.22)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.portal.add([aura, outerOrbit, ring, innerOrbit, core]);
    const runeCount = 6;
    for (let index = 0; index < runeCount; index++) {
      const angle = (Math.PI * 2 * index) / runeCount;
      const rune = this.add.rectangle(
        Math.cos(angle) * data.width * 0.48,
        Math.sin(angle) * data.height * 0.48,
        3, 7, index % 2 ? 0x8cf4ff : 0xc5a5ff, 0.85
      ).setRotation(angle);
      this.portal.add(rune);
    }
    this.tweens.add({ targets: this.portal, alpha: { from: 0.76, to: 1 }, scale: { from: 0.96, to: 1.04 }, duration: 1450, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    this.tweens.add({ targets: outerOrbit, angle: 360, duration: 11000, repeat: -1, ease: "Linear" });
    this.tweens.add({ targets: innerOrbit, angle: -360, duration: 7600, repeat: -1, ease: "Linear" });
    this.tweens.add({ targets: core, alpha: { from: 0.12, to: 0.48 }, scale: { from: 0.82, to: 1.16 }, duration: 920, yoyo: true, repeat: -1 });
    this.portalBounds = new Phaser.Geom.Rectangle(data.x, data.y, data.width, data.height);
  }

  createHud() {
    const width = this.scale.width;
    this.hud = this.add.container(0, 0).setScrollFactor(0).setDepth(50);
    const heading = String(this.level.id).padStart(2, "0") + "   " + this.localizedLevel.title.toUpperCase();
    this.hudTitle = this.add.text(20, 17, heading + (this.newCyclePlus ? "  +" : ""), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "15px", fontStyle: "900", color: "#e3f7ff",
      shadow: { color: "#5a7cff", blur: 12, fill: true }
    });
    this.hud.add(this.hudTitle);
    this.hudButtons = {};
    this.hudButtons.hint = this.createHudButton(width / 2 - 150, 30, 88, 38, t("game.hint", this.language), () => this.showGameplayHint());
    this.lampFocusButton = this.createHudButton(width / 2 - 48, 30, 76, 38, t("game.light", this.language), () => this.toggleLampFocus());
    this.hudButtons.lamp = this.lampFocusButton;
    this.shadowStatusText = this.add.text(width / 2 + 74, 30, t("game.path", this.language, { crossed: 0, total: this.bridges.length }), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "13px", fontStyle: "900", color: "#c5e1ff", stroke: "#08091b", strokeThickness: 3
    }).setOrigin(0.5).setScrollFactor(0).setDepth(52);
    this.hud.add(this.shadowStatusText);
    this.hintText = this.add.text(width / 2, this.scale.height - 24, "", {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "11px", fontStyle: "900",
      color: "#e8faff", backgroundColor: "#0b1230cc", padding: { x: 12, y: 7 },
      align: "center", wordWrap: { width: Math.min(720, width - 48) }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(58).setAlpha(0);
    this.hud.add(this.hintText);
    this.tutorialText = null;
    if (this.level.id === 1) {
      this.tutorialText = this.add.text(width / 2, this.scale.height - 32, "", {
        fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "15px", fontStyle: "800",
        color: "#fff2bc", stroke: "#041329", strokeThickness: 4, align: "center"
      }).setOrigin(0.5);
      this.hud.add(this.tutorialText);
    }
    this.hudButtons.restart = this.createHudButton(width - 310, 30, 76, 30, t("game.restart", this.language), () => this.restartLevel());
    this.hudButtons.menu = this.createHudButton(width - 222, 30, 68, 30, t("game.menu", this.language), () => this.returnToMenu());
    this.hudButtons.pause = this.createHudButton(width - 140, 30, 76, 30, t("game.pause", this.language), () => this.togglePause());
    this.muteHudButton = this.hudButtons.mute = this.createHudButton(width - 54, 30, 72, 30, this.getMuteLabel(), () => {
      this.soundFX?.toggleMute?.();
      this.muteHudButton?.label.setText(this.getMuteLabel());
    });
  }

  createHudButton(x, y, width, height, label, callback) {
    height = Math.max(38, height);
    const visual = this.add.graphics().setPosition(x, y);
    visual.fillStyle(0x171e48, 0.92); visual.fillRoundedRect(-width / 2, -height / 2, width, height, 8);
    visual.lineStyle(1, 0x6e91e8, 0.68); visual.strokeRoundedRect(-width / 2, -height / 2, width, height, 8);
    const text = this.add.text(x, y, label, {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "12px", fontStyle: "850", color: "#e6faff"
    }).setOrigin(0.5);
    text.setScale(Math.min(1, (width - 7) / text.width));
    const zone = this.add.zone(x, y, width, Math.max(height, 44)).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", pointer => {
      if (pointer.button !== 0 || this.transitioning || this.paused || this.completed || this.dead) return;
      this.unlockAudio();
      callback();
    });
    zone.on("pointerover", () => text.setColor("#78edff"));
    zone.on("pointerout", () => text.setColor("#e6faff"));
    this.hud.add([visual, text, zone]);
    return { visual, label: text, zone, width, height };
  }

  positionHudButton(button, x, y) {
    if (!button) return;
    button.visual.setPosition(x, y);
    button.label.setPosition(x, y);
    button.zone.setPosition(x, y);
  }

  handleResize(gameSize) {
    const width = Math.max(320, gameSize?.width ?? this.scale.width);
    const height = Math.max(240, gameSize?.height ?? this.scale.height);
    this.layoutWorld(width, height);
    const css = getComputedStyle(document.documentElement);
    const safeL = parseFloat(css.getPropertyValue("--safe-left")) || 0;
    const safeR = parseFloat(css.getPropertyValue("--safe-right")) || 0;
    this.safeInset = Math.max(safeL, safeR);
    const inset = Math.min(this.safeInset, Math.max(0, (width - 568) / 2));
    const layout = getHudLayout(width - inset * 2);
    for (const key of Object.keys(layout)) if (key.endsWith("X")) layout[key] += inset;
    this.positionHudButton(this.hudButtons?.hint, layout.hintX, 30);
    this.positionHudButton(this.hudButtons?.lamp, layout.lampX, 30);
    this.positionHudButton(this.hudButtons?.restart, layout.restartX, 30);
    this.positionHudButton(this.hudButtons?.menu, layout.menuX, 30);
    this.positionHudButton(this.hudButtons?.pause, layout.pauseX, 30);
    this.positionHudButton(this.hudButtons?.mute, layout.muteX, 30);
    for (const [button, visible] of [
      [this.hudButtons?.restart, layout.restartVisible],
      [this.hudButtons?.menu, layout.menuVisible]
    ]) {
      if (!button) continue;
      for (const element of [button.visual, button.label, button.zone]) element.setVisible(visible);
      if (visible) button.zone.setInteractive({ useHandCursor: true });
      else button.zone.disableInteractive();
    }
    this.hudTitle.setVisible(!layout.narrow).setX(inset + 20);
    this.hudTitle.setScale(Math.min(1, (layout.hintX - 72 - inset) / this.hudTitle.width));
    this.shadowStatusText.setPosition(layout.statusX, layout.narrow ? 30 : layout.statusY);
    const reserve = this.touchControls?.length ? 2 * (this.safeInset + 163) : 44;
    const available = Math.max(160, Math.min(650, width - reserve));
    const y = height - Math.min(44, height * 0.083);
    this.tutorialText?.setPosition(width / 2, y).setWordWrapWidth(available);
    this.hintText.setPosition(width / 2, y).setWordWrapWidth(available - 24);
    this.checkpointToast?.setPosition(width / 2, this.finalActText ? 104 : 75);
    this.finalActText?.setPosition(width / 2, 67);
    for (const panel of [this.pauseOverlay, this.resultPanel]) {
      if (!panel) continue;
      panel.setPosition(width / 2, height / 2).setScale(Math.min(1, (height - 12) / panel.panelHeight, (width - 16) / panel.panelWidth));
    }
    this.layoutTouchControls(width, height);
    if (this.levelIntroTexts) {
      const top = Math.max(height * 0.20, this.finalActText ? 98 : 75);
      this.levelIntroTexts[0].setPosition(width / 2, top);
      this.levelIntroTexts[1].setPosition(width / 2, top + Math.max(24, height * 0.05));
      this.levelIntroTexts[2].setPosition(width / 2, top + Math.max(54, height * 0.10))
        .setWordWrapWidth(Math.min(690, width * 0.63)).setVisible(height >= 370);
    }
  }

  toggleLampFocus() {
    if (!this.lamp || !this.player || !this.lampFocusButton) return;
    this.lampFocusActive = !this.lampFocusActive;
    const camera = this.cameras.main;
    camera.stopFollow();
    if (this.lampFocusActive) {
      // Recenter on the lamp so it remains reachable after the player has moved far right.
      camera.startFollow(this.lamp, false, 0.14, 0.14);
      this.lampFocusButton.label.setText(t("game.arzon", this.language));
    } else {
      camera.startFollow(this.player, false, 0.14, 0.14);
      this.lampFocusButton.label.setText(t("game.light", this.language));
    }
  }

  applyGuidedHint(step, crystal) {
    if (!step || !this.lamp) return;
    if (crystal?.data.patrol) {
      const patrol = crystal.data.patrol;
      const axis = patrol.axis === "y" ? "y" : "x";
      // Hints are computed at the authored coordinates, not the patrol midpoint.
      crystal[axis] = crystal.data[axis];
      crystal.heldForCrossing = true;
      crystal.art.setPosition(crystal.x + crystal.width / 2, crystal.y + crystal.height / 2);
      crystal.physicsBody?.updateFromGameObject();
      crystal.core.setPosition(crystal.art.x, crystal.art.y);
      crystal.detail?.setPosition(crystal.art.x, crystal.art.y);
      crystal.halo.setPosition(crystal.art.x, crystal.art.y);
    }
    this.moveLampTo(step.x, step.y);
  }

  showGameplayHint() {
    if (!this.hintText || this.transitioning || this.dead || this.completed) return;
    this.dismissIntro();
    const steps = this.level.hintSteps ?? (this.level.hintPosition
      ? [{ ...this.level.hintPosition, action: "build-bridge", gapId: this.level.gaps[0]?.id }]
      : []);
    const pendingSensor = (this.sensorObjects ?? []).find(sensor =>
      !sensor.challengeComplete && (!sensor.activated || sensor.data.holdToMaintain)
    );
    let message = "";

    if (pendingSensor) {
      const step = steps.find(item => item.action === "charge-sensor" && item.sensorId === pendingSensor.data.id);
      if (step) {
        if (pendingSensor.data.requiresCompanion) {
          message = this.pushiRelaySensorId === pendingSensor.data.id
            ? t("game.hint.pushiCharging", this.language)
            : t("game.hint.pushiRelay", this.language);
        } else {
          const crystalId = step.crystalId ?? pendingSensor.data.crystalId;
          const crystal = this.obstacles.find(item => item.data.id === crystalId);
          this.applyGuidedHint(step, crystal);
          message = pendingSensor.data.requiresJump
            ? t("game.hint.sensorJump", this.language)
            : t("game.hint.sensorWait", this.language);
        }
      }
    }

    if (!message) {
      const nextBridge = this.bridges.find(item => !this.crossedBridges.has(item.id));
      if (!nextBridge) {
        message = t("game.hint.allBridges", this.language);
      } else if (nextBridge.active) {
        message = t("game.hint.bridgeCreated", this.language);
      } else {
        const step = steps.find(item => item.action === "build-bridge" && item.gapId === nextBridge.gap.id);
        if (step) {
          const crystal = this.obstacles.find(item => item.data.id === nextBridge.obstacleId);
          this.applyGuidedHint(step, crystal);
          message = t("game.hint.bridgeSet", this.language);
        } else {
          message = this.localizedLevel.texts?.[0] ?? t("game.hint.changeLamp", this.language);
        }
      }
    }

    this.tweens.killTweensOf(this.hintText);
    this.hintText.setText(message).setAlpha(1);
    this.tweens.add({ targets: this.hintText, alpha: 0, delay: 6200, duration: 500, ease: "Sine.easeIn" });
  }

  getMuteLabel() {
    return t(this.soundFX?.isMuted?.() ? "game.soundOff" : "game.soundOn", this.language);
  }

  createTouchControls() {
    this.touchControls = [];
    if (!this.sys.game.device.input.touch) return;
    const addControl = (x, y, label, action, width = 58) => {
      const graphic = this.add.graphics().setScrollFactor(0).setDepth(51);
      graphic.fillStyle(0x20295b, 0.72); graphic.fillCircle(x, y, width / 2);
      graphic.lineStyle(2, 0x6deaff, 0.72); graphic.strokeCircle(x, y, width / 2);
      const text = this.add.text(x, y, label, {
        fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: action === "anchor" ? "10px" : "22px", fontStyle: "900", color: "#e5fbff"
      }).setOrigin(0.5).setScrollFactor(0).setDepth(52);
      const zone = this.add.zone(x, y, width, width).setInteractive().setScrollFactor(0).setDepth(53);
      const locked = action === "anchor" && !this.pushiDiscovered;
      if (locked) {
        graphic.setAlpha(0);
        text.setAlpha(0);
        zone.disableInteractive();
      }
      zone.on("pointerdown", pointer => {
        if (this.transitioning || this.dead || this.completed || this.paused) return;
        this.unlockAudio();
        if (action === "anchor") this.commandPushiAnchor();
        else {
          this.pointerOwners.set(pointer.id, action);
          if (action === "jump") {
            this.mobileInput.jump = true;
            this.queueJump();
          }
          this.refreshMobileInput();
        }
        graphic.setAlpha(1);
      });
      this.touchControls.push({ zone, graphic, text, action, width });
    };
    const h = this.scale.height;
    addControl(56, h - 62, "◀", "left");
    addControl(124, h - 62, "▶", "right");
    addControl(this.scale.width - 68, h - 66, "↑", "jump", 66);
    if (this.level.companionAvailable) addControl(this.scale.width - 160, h - 66, t("game.pushiButton", this.language), "anchor", 74);
  }

  layoutTouchControls(width = this.scale.width, height = this.scale.height) {
    for (const control of this.touchControls ?? []) {
      const inset = this.safeInset || 0;
      const x = control.action === "left" ? inset + 43 : control.action === "right" ? inset + 109 : control.action === "anchor" ? width - inset - 122 : width - inset - 46;
      const y = height - Math.min(54, Math.max(42, height * 0.105));
      const radius = control.width / 2;
      control.graphic.clear();
      control.graphic.fillStyle(0x20295b, 0.72);
      control.graphic.fillCircle(x, y, radius);
      control.graphic.lineStyle(2, 0x6deaff, 0.72);
      control.graphic.strokeCircle(x, y, radius);
      control.text.setPosition(x, y);
      control.zone.setPosition(x, y);
    }
  }

  hasGroundSupport(x) {
    if (this.level.platforms.some(platform => x >= platform.x && x <= platform.x + platform.width)) return true;
    return (this.bridges ?? []).some(item => item.active && x >= item.gap.x && x <= item.gap.x + item.gap.width);
  }

  drawArzonLegs(time, grounded, moving) {
    if (!this.arzonLegs) return;
    const g = this.arzonLegs;
    g.clear();
    const phase = moving ? Math.sin(time / 88) : 0;
    const airborne = !grounded;
    // Place the shoulders on the collar. Counter-swing the gauntlets as the boots land.
    for (const side of [-1, 1]) {
      const swing = moving ? -phase * side * 8 : Math.sin(time / 430) * side;
      const shoulder = { x: side * 12, y: 1 + (airborne ? -2 : 0) };
      const elbow = { x: side * (airborne ? 23 : 19) + swing * 0.6, y: airborne ? 3 : 11 };
      const wrist = { x: side * (airborne ? 31 : 21) + swing, y: airborne ? -3 : 21 - Math.abs(swing) * 0.65 };
      for (const [width, color] of [[11, 0x06102d], [8, 0x13437f], [4, 0x225991]]) {
        g.lineStyle(width, color, 1);
        g.lineBetween(shoulder.x, shoulder.y, elbow.x, elbow.y);
        g.lineBetween(elbow.x, elbow.y, wrist.x, wrist.y);
      }
      g.fillStyle(0x071637, 1).fillCircle(shoulder.x, shoulder.y, 6);
      g.fillStyle(0x1e558d, 1).fillCircle(shoulder.x, shoulder.y - 1, 5);
      g.lineStyle(1.4, 0x76ecff, 0.95);
      g.lineBetween(shoulder.x - 3.5, shoulder.y - 4, shoulder.x + 3.5, shoulder.y - 4);
      g.lineBetween(elbow.x + side * 3, elbow.y, wrist.x + side * 3, wrist.y);
      g.fillStyle(0x081b40, 1).fillCircle(wrist.x, wrist.y, 4.8);
      g.lineStyle(1, 0x3da9f7, 1).strokeCircle(wrist.x, wrist.y, 4.8);
      g.fillStyle(0x82faff, 1).fillCircle(wrist.x - 1, wrist.y - 1, 1.8);
    }
    for (let index = 0; index < 2; index++) {
      const side = index === 0 ? -1 : 1;
      const swing = phase * side * 7;
      const lift = moving ? Math.max(0, Math.cos(time / 88) * side) * 5 : 0;
      const hip = { x: side * 8, y: 20 + (airborne ? -2 : 0) };
      const knee = { x: side * 8 + swing * 0.55, y: 31 - lift * 0.35 };
      const ankle = { x: side * 8 + swing, y: (grounded ? 37 : 31) - lift - this.arzonBob };
      // Separate thigh and shin volumes with dark contact edges and cool rim light.
      g.lineStyle(12, 0x050d27, 1);
      g.lineBetween(hip.x, hip.y, knee.x, knee.y);
      g.lineStyle(8.5, 0x123b77, 1);
      g.lineBetween(hip.x - 1, hip.y, knee.x - 1, knee.y);
      g.lineStyle(10, 0x050d27, 1);
      g.lineBetween(knee.x, knee.y, ankle.x, ankle.y);
      g.lineStyle(6.5, 0x1c5794, 1);
      g.lineBetween(knee.x - 1.1, knee.y, ankle.x - 1.1, ankle.y);
      g.fillStyle(0x07152f, 1);
      g.fillCircle(knee.x, knee.y, 5.2);
      g.fillGradientStyle(0x55c9f4, 0x1c5794, 0x0b1c45, 0x245e9a, 1);
      g.fillCircle(knee.x - 0.7, knee.y - 0.8, 3.4);
      g.fillStyle(0x9af5ff, 0.88);
      g.fillCircle(knee.x - 1.6, knee.y - 2, 1.2);
      // Sculpted boot: raised ankle cuff, rounded toe and a luminous sole.
      g.fillStyle(0x050d27, 1);
      g.fillRoundedRect(ankle.x - 5.5, ankle.y - 3, 11, 10, 3.2);
      g.fillGradientStyle(0x2d83bd, 0x15508d, 0x071735, 0x1c4c83, 1);
      g.fillRoundedRect(ankle.x - 4, ankle.y - 2, 9, 7.5, 2.8);
      g.fillGradientStyle(0x1a477e, 0x0a1c42, 0x030a20, 0x16416f, 1);
      g.fillRoundedRect(ankle.x - 4, ankle.y + 3, 15, 6, 3);
      g.lineStyle(1.3, 0x8ceeff, 0.82);
      g.lineBetween(ankle.x - 2.2, ankle.y - 1, ankle.x - 2.2, ankle.y + 3);
      g.fillStyle(0x68eaff, 0.92);
      g.fillRoundedRect(ankle.x - 2, ankle.y + 7, 11, 1.7, 0.8);
    }
  }

  drawMantle(time, moving, air) {
    const g = this.mantle.clear();
    const length = air ? 47 : moving ? 53 : 32;
    const points = [];
    for (let n = 0; n <= 9; n++) {
      const u = n / 9;
      const wave = Math.sin(time / 130 - 6 * u) * 5 * u;
      const y = -5 + u * (air ? -10 : moving ? -3 : 19) + wave;
      const x = -6 - u * length;
      points.push({ x, y }, { x, y: y + 10 * (1 - u) });
    }
    const upper = points.filter((_, n) => n % 2 === 0);
    const lower = points.filter((_, n) => n % 2 === 1).reverse();
    g.fillStyle(0x392b93, 1).fillPoints([...upper, ...lower], true);
    g.lineStyle(1.4, 0x9b86ff, 1).strokePoints(upper, false);
    // Flowing flame filaments follow the head and lean against the motion.
    for (let i = 0; i < 3; i++) {
      const wave = Math.sin(time / 180 + i * 2.4);
      const x = (i - 1) * 7;
      const tip = x - (moving ? 16 : 4) + wave * 4;
      const y = -48 - (i === 1 ? 10 : 4) + wave * 4;
      g.fillStyle(0x1a96ff, 0.85).fillTriangle(x - 9, -31, x + 7, -30, tip, y);
      g.fillStyle(0x8cffff, 0.9).fillTriangle(x - 4, -35, x + 3, -33, tip, y + 4);
    }
  }

  drawArzonCore(time, moving) {
    if (!this.playerVisual) return;
    if (!this.arzonCoreDetail) {
      this.arzonCoreDetail = this.add.graphics();
      this.playerVisual.add(this.arzonCoreDetail);
    }
    const g = this.arzonCoreDetail;
    g.clear();
    const pulse = 1 + Math.sin(time / (moving ? 105 : 230)) * 0.08;
    g.fillStyle(0x55eaff, 0.15).fillCircle(0, 7, 10 * pulse);
    g.fillStyle(0x0a2b59, 0.92).fillCircle(0, 7, 5.4);
    g.lineStyle(1, 0x8feaff).strokeCircle(0, 7, 5.4);
    g.fillStyle(0x8cf5ff, 0.96).fillCircle(0, 7, 3.1 * pulse);
    g.fillStyle(0xffffff, 0.98).fillCircle(-1, 6, 1.6);
  }

  drawPushiTail(time, moving) {
    if (!this.pushiTailGraphics) return;
    const g = this.pushiTailGraphics;
    g.clear();
    const sway = Math.sin(time / (moving ? 82 : 210)) * (moving ? 5 : 3);
    const points = [
      { x: -13, y: 7 },
      { x: -23, y: 4 + sway * 0.2 },
      { x: -30, y: -5 + sway * 0.55 },
      { x: -29 + sway, y: -17 + sway }
    ];
    g.lineStyle(9, 0x120e2c, 0.96);
    for (let index = 0; index < points.length - 1; index++) {
      g.lineBetween(points[index].x, points[index].y, points[index + 1].x, points[index + 1].y);
    }
    g.lineStyle(5, 0x4d2a82, 1);
    for (let index = 0; index < points.length - 1; index++) {
      g.lineBetween(points[index].x, points[index].y - 1, points[index + 1].x, points[index + 1].y - 1);
    }
    const tip = points[points.length - 1];
    g.fillStyle(0xb77aff, 0.2);
    g.fillCircle(tip.x, tip.y, 9);
    g.lineStyle(2.5, 0xff9be8, 0.94);
    g.strokeCircle(tip.x, tip.y, 5.4);
    g.fillStyle(0xf6c0ff, 0.95);
    g.fillCircle(tip.x, tip.y, 1.8);
  }

  drawPushiPaws(time, moving) {
    if (!this.pushiFeet) return;
    const g = this.pushiFeet;
    g.clear();
    const stride = getCompanionMotion(time, moving).pawStride * 4;
    for (let index = 0; index < 4; index++) {
      const front = index >= 2;
      const side = index % 2 === 0 ? -1 : 1;
      const gaitOffset = index < 2 ? Math.PI : 0;
      const gaitLift = moving ? Math.max(0, Math.sin(time / 78 + gaitOffset + (side < 0 ? Math.PI : 0))) * 3.2 : 0;
      const x = side * (front ? 11 : 9) + stride * side * (front ? 1 : -1);
      const y = 20 + gaitLift;
      g.fillStyle(0x090817, 1);
      g.fillEllipse(x, y + 1, 13, 7.5);
      g.fillStyle(0x24143e, 1);
      g.fillEllipse(x, y, 10.5, 6.2);
      g.fillStyle(0x9f68d9, 0.92);
      g.fillEllipse(x + side, y - 1.5, 5.5, 2.2);
      g.fillStyle(0xf0baff, 0.92);
      g.fillCircle(x + side * 3.5, y + 0.2, 0.9);
    }
  }

  refreshMobileInput() {
    const owners = [...this.pointerOwners.values()];
    this.mobileInput.left = owners.includes("left");
    this.mobileInput.right = owners.includes("right");
  }

  handlePointerUp(pointer) {
    const releasedAction = this.pointerOwners.get(pointer.id);
    this.pointerOwners.delete(pointer.id);
    if (releasedAction === "jump") {
      this.mobileInput.jump = [...this.pointerOwners.values()].includes("jump");
      if (!this.mobileInput.jump) this.cutJumpIfReleased();
    }
    this.refreshMobileInput();
    if (this.lampDragPointerId === pointer.id) {
      // Quick swipes can end between two rendered frames.
      if (this.lampPointer && !pointer.wasCanceled && pointer.x >= 0 && pointer.x <= this.scale.width &&
          pointer.y >= 0 && pointer.y <= this.scale.height &&
          Math.hypot(pointer.x - this.lampPressX, pointer.y - this.lampPressY) > 2) {
        this.projectLampPointer(pointer);
      }
      this.lampPointer = null;
      this.lampDragPointerId = null;
      this.soundFX?.stopLampFeedback?.();
    }
    for (const control of this.touchControls ?? []) {
      const stillPressed = [...this.pointerOwners.values()].includes(control.action);
      control.graphic.setAlpha(control.action === "anchor" && !this.pushiDiscovered ? 0 : stillPressed ? 1 : 0.78);
    }
  }

  releaseAllInput() {
    this.pointerOwners.clear();
    this.mobileInput.left = false;
    this.mobileInput.right = false;
    this.mobileInput.jump = false;
    this.cutJumpIfReleased();
    this.jumpBufferUntil = 0;
    this.lampPointer = null;
    this.lampDragPointerId = null;
    this.soundFX?.stopLampFeedback?.();
    for (const control of this.touchControls ?? []) control.graphic.setAlpha(control.action === "anchor" && !this.pushiDiscovered ? 0 : 0.78);
  }

  handleAllPointersUp() {
    this.releaseAllInput();
  }

  moveLampTo(x, y) {
    if (this.transitioning || this.dead || this.completed || this.paused || !this.lampBounds) return;
    this.lamp.setPosition(
      Phaser.Math.Clamp(x, this.lampBounds.minX, this.lampBounds.maxX),
      Phaser.Math.Clamp(y, this.lampBounds.minY, this.lampBounds.maxY)
    );
    this.lampGlow.setPosition(this.lamp.x, this.lamp.y);
    this.updateAllBridges();
    const coverage = this.bridges.find(item => !this.crossedBridges.has(item.id))?.shadow?.coverage ?? 0;
    this.soundFX?.updateLampFeedback?.(coverage);
  }

  handleLampPointerMove(pointer) {
    if (this.lampDragPointerId !== pointer.id || this.paused || !this.lampPointer) return;
    if (!pointer.isDown) return this.handlePointerUp(pointer);
    this.projectLampPointer(pointer);
  }

  projectLampPointer(pointer) {
    // HUD and world have different cameras. Always unproject through the world.
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    point.x = Phaser.Math.Clamp(point.x, this.lampBounds.minX, this.lampBounds.maxX);
    point.y = Phaser.Math.Clamp(point.y, this.lampBounds.minY, this.lampBounds.maxY);
    if (Math.abs(this.lamp.x - point.x) + Math.abs(this.lamp.y - point.y) > 0.01) {
      this.moveLampTo(point.x, point.y);
    }
  }

  createKeyboardControls() {
    if (!this.input.keyboard) return;
    this.keys = this.input.keyboard.addKeys({
      leftA: Phaser.Input.Keyboard.KeyCodes.A,
      leftArrow: Phaser.Input.Keyboard.KeyCodes.LEFT,
      rightD: Phaser.Input.Keyboard.KeyCodes.D,
      rightArrow: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      jumpW: Phaser.Input.Keyboard.KeyCodes.W,
      jumpUp: Phaser.Input.Keyboard.KeyCodes.UP,
      jumpSpace: Phaser.Input.Keyboard.KeyCodes.SPACE,
      companion: Phaser.Input.Keyboard.KeyCodes.E
    });
    this.keyboardJumpHandler = event => {
      if (event.repeat || this.dead || this.completed || this.transitioning || this.paused) return;
      if (event.code === "KeyR") return this.restartLevel();
      if (event.code === "KeyL") return this.toggleLampFocus();
      if ([32, 38, 87].includes(event.keyCode)) this.queueJump();
      if ([32, 38, 87].includes(event.keyCode)) this.jumpCutApplied = false;
      if (event.keyCode === Phaser.Input.Keyboard.KeyCodes.E) this.commandPushiAnchor();
    };
    this.input.keyboard.on("keydown", this.keyboardJumpHandler);
    this.keyboardJumpReleaseHandler = event => {
      if ([32, 38, 87].includes(event.keyCode)) this.cutJumpIfReleased();
    };
    this.input.keyboard.on("keyup", this.keyboardJumpReleaseHandler);
    this.keyboardPauseHandler = event => { if (event.key === "Escape" && !event.repeat) { event.preventDefault(); this.togglePause(); } };
    this.input.keyboard.on("keydown", this.keyboardPauseHandler);
    this.keyboardDebugHandler = event => {
      if (event.keyCode === Phaser.Input.Keyboard.KeyCodes.F3) this.toggleHitboxDebug();
    };
    this.input.keyboard.on("keydown", this.keyboardDebugHandler);
  }

  queueJump() {
    this.jumpBufferUntil = this.time.now + JUMP_BUFFER_TIME;
    this.jumpCutApplied = false;
  }

  cutJumpIfReleased() {
    const body = this.player?.body;
    if (!body) return false;
    const result = getJumpReleaseVelocity(body.velocity.y, this.jumpCutApplied);
    if (!result.cut) return false;
    body.setVelocityY(result.velocityY);
    this.jumpCutApplied = true;
    return true;
  }

  createHitboxDebug() {
    this.hitboxDebug = this.add.graphics().setDepth(90).setVisible(false);
    this.hitboxDebugEnabled = false;
  }

  toggleHitboxDebug() {
    this.hitboxDebugEnabled = !this.hitboxDebugEnabled;
    this.hitboxDebug?.setVisible(this.hitboxDebugEnabled);
    if (this.hitboxDebugEnabled) this.drawHitboxDebug();
  }

  drawHitboxDebug() {
    if (!this.hitboxDebugEnabled || !this.hitboxDebug) return;
    const g = this.hitboxDebug;
    g.clear();
    g.lineStyle(2, 0x7dffb2, 0.95);
    for (const platform of this.platforms ?? []) {
      const body = platform.body;
      if (body) g.strokeRect(body.x, body.y, body.width, body.height);
    }
    g.lineStyle(2, 0xffc36b, 0.95);
    for (const obstacle of this.obstacles ?? []) {
      const body = obstacle.physicsBody;
      if (body?.enable) g.strokeRect(body.x, body.y, body.width, body.height);
      if (obstacle.data.type === "crystal") {
        g.lineStyle(1.5, 0xc18cff, 0.95);
        g.strokeRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);
        g.lineStyle(2, 0xffc36b, 0.95);
      }
    }
    g.lineStyle(2, 0x6deaff, 0.95);
    for (const item of this.bridges ?? []) {
      if (item.active) g.strokeRect(item.bridge.body.x, item.bridge.body.y, item.bridge.body.width, item.bridge.body.height);
    }
    const body = this.player?.body;
    if (body) {
      g.lineStyle(2, 0x7dffb2, 1);
      g.strokeRect(body.x, body.y, body.width, body.height);
    }
    if (this.lampBounds) {
      g.lineStyle(1, 0x9b83ff, 0.8);
      g.strokeRect(this.lampBounds.minX, this.lampBounds.minY,
        this.lampBounds.maxX - this.lampBounds.minX, this.lampBounds.maxY - this.lampBounds.minY);
    }
    if (this.lamp) {
      g.lineStyle(2, 0x9b83ff, 1);
      g.strokeCircle(this.lamp.x, this.lamp.y, 46);
    }
    if (this.portalBounds) {
      g.lineStyle(2, 0xffd98a, 1);
      g.strokeRect(this.portalBounds.x, this.portalBounds.y, this.portalBounds.width, this.portalBounds.height);
    }
  }

  createCollisions() {
    this.platformColliders = [];
    for (const platform of this.platforms) {
      this.platformColliders.push(this.physics.add.collider(this.player, platform));
    }
    for (const item of this.bridges) {
      item.collider = this.physics.add.collider(this.player, item.bridge);
    }
    for (const obstacle of this.obstacles) {
      if (obstacle.physicsBody) this.platformColliders.push(this.physics.add.collider(this.player, obstacle.art));
    }
  }

  createSensors() {
    this.sensorObjects = [];
    for (const data of this.level.sensors ?? []) {
      const color = data.color ?? 0x9d83ff;
      const visual = this.add.circle(data.x + data.width / 2, data.y + data.height / 2, Math.min(data.width, data.height) * 0.48, color, 0.18).setStrokeStyle(2, color, 0.85).setDepth(9);
      const ring = this.add.circle(visual.x, visual.y, Math.min(data.width, data.height) * 0.68, color, 0).setStrokeStyle(1, 0xc9baff, 0.45).setDepth(9);
      this.sensorObjects.push({ data, visual, ring, elapsed: 0, activated: false, challengeComplete: false });
    }
  }

  updateSensors(delta) {
    for (const sensor of this.sensorObjects ?? []) {
      if (sensor.activated && !sensor.data.holdToMaintain) continue;
      const sensorRect = { x: sensor.data.x, y: sensor.data.y, width: sensor.data.width, height: sensor.data.height };
      const relayAtSensor = sensor.data.requiresCompanion &&
        this.pushiRelaySensorId === sensor.data.id && this.pushiDiscovered && this.pushi &&
        Phaser.Math.Distance.Between(
          this.pushi.x, this.pushi.y,
          sensor.data.x + sensor.data.width / 2,
          sensor.data.y + sensor.data.height / 2
        ) < 34;
      const covered = sensor.data.requiresCompanion ? Boolean(relayAtSensor) : this.bridges.some(item => {
        if (sensor.data.crystalId && item.obstacleId !== sensor.data.crystalId) return false;
        return ShadowProjection.intersectsRect((item.fixed ? item.liveShadow : item.shadow)?.polygon ?? [], sensorRect);
      });
      sensor.elapsed = covered ? sensor.elapsed + delta : 0;
      const progress = Phaser.Math.Clamp(sensor.elapsed / sensor.data.requiredHold, 0, 1);
      sensor.visual.setFillStyle(sensor.data.color ?? 0x9d83ff, 0.18 + progress * 0.55);
      sensor.ring.setScale(1 + progress * 0.3);

      if (sensor.data.holdToMaintain) {
        const wasActive = sensor.activated;
        sensor.activated = covered && progress >= 1;
        if (sensor.data.requiresJump && sensor.activated && this.player?.body?.velocity.y < -80 &&
            this.player.x >= sensor.data.jumpXMin && this.player.x <= sensor.data.jumpXMax) {
          sensor.challengeComplete = true;
        }
        const target = this.obstacles.find(item => item.data.id === sensor.data.targetObstacleId);
        const open = sensor.challengeComplete || sensor.activated;
        if (target) {
          target.open = open;
          target.art.setAlpha(open ? 0.12 : 1);
          target.core.setAlpha(open ? 0.05 : 0.12);
          target.detail?.setAlpha(open ? 0.12 : 1);
          target.halo.setAlpha(open ? 0.02 : 0.07);
          if (target.physicsBody) target.physicsBody.enable = !open;
        }
        if (sensor.challengeComplete) {
          sensor.visual.setFillStyle(0xffe4a3, 0.9);
          sensor.ring.setStrokeStyle(2, 0xffe4a3, 1);
        } else if (sensor.activated) {
          sensor.visual.setFillStyle(0xffd28a, 0.8);
          sensor.ring.setStrokeStyle(2, 0xffd28a, 0.95);
        } else if (wasActive) {
          sensor.ring.setStrokeStyle(1, 0xc9baff, 0.45);
        }
        continue;
      }

      if (progress >= 1) this.activateSensor(sensor);
    }
  }

  activateSensor(sensor, restoring = false) {
    sensor.activated = true;
    sensor.elapsed = sensor.data.requiredHold;
    if (sensor.data.requiresCompanion && this.pushiRelaySensorId === sensor.data.id) {
      this.pushiRelaySensorId = null;
      this.pushiCommandTarget = null;
      this.showCompanionMessage(t("companion.relayComplete", this.language));
    }
    sensor.visual.setFillStyle(0x76ffd7, 0.85);
    sensor.ring.setStrokeStyle(2, 0x76ffd7, 0.9);
    const target = this.obstacles.find(item => item.data.id === sensor.data.targetObstacleId);
    if (target) {
      target.open = true;
      target.art.setAlpha(0.12);
      target.core.setAlpha(0.05);
      target.detail?.setAlpha(0.12);
      target.halo.setAlpha(0.02);
      if (target.physicsBody) target.physicsBody.enable = false;
    }
    if (!restoring) this.soundFX?.playCrystal?.();
    if (this.level.id === 20 && sensor.data.phase === 1) {
      this.freezeMemoryCrystal();
      this.enterFinalPhase(2, restoring);
    }
  }

  freezeMemoryCrystal() {
    const crystal = this.obstacles.find(item => item.data.id === "memory-crystal");
    if (!crystal || !crystal.data.patrol) return;
    // The patrol is the act-I obstacle. Once memory is awakened, the crystal
    // settles into its cradle and becomes a stable bridge source for act II.
    const anchorX = Number(crystal.data.patrol.start);
    if (Number.isFinite(anchorX)) crystal.x = anchorX;
    crystal.data.x = crystal.x;
    crystal.data.movable = false;
    crystal.data.patrol = null;
    crystal.art.setPosition(crystal.x + crystal.width / 2, crystal.y + crystal.height / 2);
    crystal.detail?.setPosition(crystal.art.x, crystal.art.y);
    crystal.core.setPosition(crystal.art.x, crystal.art.y);
    crystal.halo.setPosition(crystal.art.x, crystal.art.y);
    this.updateAllBridges();
  }

  createFinalActHud() {
    if (this.level.id !== 20) return;
    this.finalActText = this.add.text(this.scale.width / 2, 72, t("level.20.phase1", this.language), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "12px", fontStyle: "900",
      color: "#b9d9ff", stroke: "#11132d", strokeThickness: 3
    }).setOrigin(0.5).setScrollFactor(0).setDepth(55);
  }

  enterFinalPhase(phase, restoring = false) {
    if (this.level.id !== 20 || phase <= (this.finalPhase ?? 1)) return;
    this.finalPhase = phase;
    const language = this.language;
    const labels = [null, t("level.20.phase1", language), t("level.20.phase2", language), t("level.20.phase3", language)];
    this.finalActText?.setText(labels[phase] ?? "");
    this.finalActText?.setColor(phase === 1 ? "#b9d9ff" : phase === 2 ? "#d9b9ff" : "#ffe1a3");
    if (phase === 2) {
      this.finalPaletteOverlay = this.add.graphics().setDepth(-19);
      this.uiCamera?.ignore(this.finalPaletteOverlay);
      this.finalPaletteOverlay.fillGradientStyle(0x24154c, 0x512b70, 0xb77a48, 0x21183f, 0.72);
      this.finalPaletteOverlay.fillRect(0, 0, this.level.world.width, this.level.world.height);
      this.finalPaletteOverlay.setAlpha(0);
      this.tweens.add({ targets: this.finalPaletteOverlay, alpha: 0.82, duration: 1700, ease: "Sine.easeInOut" });
      if (!restoring) {
        this.cameras.main.flash(650, 120, 75, 180);
        this.soundFX?.playBridgeLock?.();
      }
    } else if (phase === 3) {
      this.soundFX?.playCrystal?.();
      this.pushiAura?.setFillStyle(0xffd28a, 0.3);
    }
  }

  updateFinalAct() {
    if (this.level.id !== 20) return;
    const memory = this.sensorObjects?.find(item => item.data.id === this.level.finalSequence.memorySensorId);
    const heart = this.sensorObjects?.find(item => item.data.id === this.level.finalSequence.heartSensorId);
    if (!memory?.activated) return;
    const bothBridgesBuilt = this.bridges.length === 2 && this.bridges.every(item => item.active);
    const bothBridgesCrossed = this.bridges.every(item => this.crossedBridges.has(item.id));
    if (bothBridgesBuilt && bothBridgesCrossed && !heart?.challengeComplete) this.enterFinalPhase(3);
    if (heart?.challengeComplete) this.enterFinalPhase(3);
  }

  ejectPlayerFromBridge(item) {
    const body = this.player?.body;
    if (!body) return;
    const overlapsX = body.right > item.gap.x && body.left < item.gap.x + item.gap.width;
    const bridgeTop = this.worldGroundY;
    const overlapsY = body.bottom > bridgeTop && body.top < this.worldGroundY + 8;
    if (overlapsX && overlapsY && body.velocity.y >= 0) {
      this.player.y -= body.bottom - bridgeTop;
      body.updateFromGameObject();
      body.setVelocityY(0);
      this.wasGrounded = true;
    }
  }

  togglePause() {
    if (this.dead || this.completed || this.transitioning) return;
    if (this.paused) { this.closePause(); return; }
    this.releaseAllInput();
    this.sdk?.gameplayStop?.();
    this.paused = true;
    this.physics.world.pause();
    this.tweens.pauseAll();
    const compact = this.scale.height < 500;
    const panel = this.add.container(this.scale.width / 2, this.scale.height / 2).setScrollFactor(0).setDepth(120);
    this.pauseOverlay = panel;
    this.cameras.main.ignore(panel);
    const width = Math.min(430, this.scale.width - 32);
    const panelHeight = Math.min(430, Math.max(318, this.scale.height - 12));
    panel.panelHeight = panelHeight;
    panel.panelWidth = width;
    panel.setScale(Math.min(1, (this.scale.height - 8) / panelHeight));
    panel.add(this.add.rectangle(0, 0, 6000, 3200, 0x020519, 0.6).setInteractive());
    panel.add(this.add.rectangle(0, 0, width, panelHeight, 0x080b22, 0.985).setStrokeStyle(2, 0x8b7aff, 1));
    panel.add(this.add.text(0, compact ? -144 : -174, t("game.pauseTitle", this.language), { fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: compact ? "21px" : "25px", fontStyle: "900", color: "#e7faff" }).setOrigin(.5));
    const positions = getPauseButtonPositions(this.scale.height);
    const button = (index, label, callback) => this.createPauseButton(panel, 0, positions[index], label, callback, width - 64);
    button(0, t("game.resume", this.language), () => this.closePause());
    button(1, t("game.restartLevel", this.language), () => this.restartLevel());
    button(2, t("game.volumeDown", this.language), () => this.soundFX?.setMasterVolume?.(Math.max(0.03, (this.soundFX.getMasterVolume?.() ?? 0.24) - 0.03)));
    button(3, t("game.volumeUp", this.language), () => this.soundFX?.setMasterVolume?.(Math.min(0.4, (this.soundFX.getMasterVolume?.() ?? 0.24) + 0.03)));
    button(4, t("game.fullscreen", this.language), () => this.scale.toggleFullscreen());
    button(5, t("game.mainMenu", this.language), () => this.returnToMenu());
    button(6, t("game.hitboxes", this.language), () => this.toggleHitboxDebug());
  }

  createPauseButton(parent, x, y, label, callback, width) {
    const graphic = this.add.graphics();
    graphic.fillStyle(0x252d68, 0.98);
    graphic.fillRoundedRect(-width / 2, -18, width, 36, 8);
    graphic.lineStyle(1, 0x7c9cff, 0.8);
    graphic.strokeRoundedRect(-width / 2, -18, width, 36, 8);
    const text = this.add.text(x, y, label, { fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "11px", fontStyle: "900", color: "#effaff" }).setOrigin(.5);
    const zone = this.add.zone(x, y, width, 36).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", callback);
    parent.add([graphic.setPosition(x, y), text, zone]);
  }

  closePause() {
    if (!this.paused) return;
    this.paused = false;
    this.pauseOverlay?.destroy(true);
    this.pauseOverlay = null;
    this.tweens.resumeAll();
    this.physics.world.resume();
    if (!this.transitioning) this.sdk?.gameplayStart?.();
  }

  dismissIntro() {
    if (!this.levelIntroTexts) return;
    this.tweens.killTweensOf(this.levelIntroTexts);
    this.levelIntroTexts.forEach(item => item.destroy());
    this.levelIntroTexts = null;
  }

  createLevelIntro() {
    const width = this.scale.width;
    const height = this.scale.height;
    const title = this.add.text(width / 2, height * 0.225, this.localizedLevel.title.toUpperCase(), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: Math.max(18, Math.min(30, height * 0.055)) + "px", fontStyle: "900", color: "#dffaff",
      shadow: { color: "#648cff", blur: 18, fill: true }
    }).setOrigin(0.5).setScrollFactor(0).setDepth(60);
    const subtitle = this.add.text(width / 2, height * 0.282, this.localizedLevel.subtitle ?? "", {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: Math.max(10, Math.min(15, height * 0.026)) + "px", fontStyle: "800", color: "#9eaddc"
    }).setOrigin(0.5).setScrollFactor(0).setDepth(60);
    const lore = this.add.text(width / 2, height * 0.332, this.localizedLevel.lore ?? "", {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: Math.max(9, Math.min(12, height * 0.021)) + "px",
      fontStyle: "700", color: "#8c9ed0", align: "center", wordWrap: { width: width - 48 }
    }).setOrigin(.5).setScrollFactor(0).setDepth(60);
    for (const item of [title, subtitle, lore]) item.setStroke("#061127", 4);
    lore.setColor("#deebff").setFontSize(14).setWordWrapWidth(Math.min(690, width - 84));
    subtitle.setColor("#bbcfff");
    this.levelIntroTexts = [title, subtitle, lore];
    this.tweens.add({ targets: this.levelIntroTexts, alpha: 0, delay: 2700, duration: 480,
      onComplete: () => { this.levelIntroTexts?.forEach(item => item.destroy()); this.levelIntroTexts = null; } });
  }

  updatePatrols(delta) {
    const seconds = delta / 1000;
    for (const obstacle of this.obstacles) {
      const patrol = obstacle.data.patrol;
      if (!patrol || !obstacle.data.movable || obstacle.heldForCrossing) continue;
      const axis = patrol.axis === "y" ? "y" : "x";
      obstacle[axis] += (Number(patrol.speed) || 0) * seconds * obstacle.direction;
      if (obstacle[axis] >= patrol.max) {
        obstacle[axis] = patrol.max;
        obstacle.direction = -1;
      } else if (obstacle[axis] <= patrol.min) {
        obstacle[axis] = patrol.min;
        obstacle.direction = 1;
      }
      obstacle.art.setPosition(obstacle.x + obstacle.width / 2, obstacle.y + obstacle.height / 2);
      if (obstacle.physicsBody) obstacle.physicsBody.updateFromGameObject();
      obstacle.core.setPosition(obstacle.art.x, obstacle.art.y);
      obstacle.detail?.setPosition(obstacle.art.x, obstacle.art.y);
      obstacle.halo.setPosition(obstacle.art.x, obstacle.art.y);
    }
  }

  updateAllBridges() {
    if (!this.lamp || !this.bridges) return;
    this.shadowGraphics.clear();
    this.rayGraphics.clear();
    for (const item of this.bridges) {
      const obstacle = this.obstacles.find(candidate => candidate.data.id === item.obstacleId);
      if (!obstacle) {
        item.active = false;
        item.bridge.body.enable = false;
        item.bridge.setAlpha(0.06);
        continue;
      }
      const liveShadow = ShadowProjection.calculate({
        lightX: this.lamp.x,
        lightY: this.lamp.y,
        obstacle: { x: obstacle.x, y: obstacle.y, width: obstacle.width, height: obstacle.height },
        groundY: this.worldGroundY,
        gapStart: item.gap.x,
        gapEnd: item.gap.x + item.gap.width
      });
      item.liveShadow = liveShadow;
      const shadow = resolveBridgeShadow(item, this.levelElapsed, liveShadow);
      item.shadow = shadow;
      const color = obstacle.data.color ?? 0x70eaff;
      // A locked bridge stays solid, but the live light still needs to aim at sensors.
      const beam = item.fixed ? liveShadow : shadow;
      if (beam.polygon.length) {
        this.shadowGraphics.fillStyle(color, beam.active ? 0.2 : 0.06);
        this.shadowGraphics.fillPoints(beam.polygon, true);
        this.shadowGraphics.lineStyle(1.5, color, beam.active ? 0.66 : 0.28);
        this.shadowGraphics.strokePoints(beam.polygon, true);
        this.rayGraphics.lineStyle(1.5, 0xffe6a8, 0.7);
        this.rayGraphics.lineBetween(this.lamp.x, this.lamp.y, obstacle.x + obstacle.width / 2, obstacle.y);
      }
      const coverage = Phaser.Math.Clamp(Number(shadow.coverage) || 0, 0, 1);
      const material = shadow.active ? 1 : Phaser.Math.Clamp(coverage * 0.88, 0, 0.88);
      item.material = Phaser.Math.Linear(item.material ?? 0, material, 0.24);
      const wasActive = item.active;
      const canLock = this.gaps.length > 1 && obstacle.data.type === "crystal" && !obstacle.data.patrol;
      if (!item.fixed && canLock && shadow.active) {
        item.fixed = true;
        item.fixedShadow = shadow;
        this.ejectPlayerFromBridge(item);
        this.soundFX?.playBridgeLock?.();
      } else if (!item.fixed && shadow.active && !wasActive) {
        this.ejectPlayerFromBridge(item);
        this.soundFX?.playBridge?.();
      } else if (!item.fixed && !shadow.active && wasActive) {
        this.soundFX?.playBridgeFade?.();
      }
      item.active = item.fixed || shadow.active;
      item.bridge.body.enable = item.active;
      if (!item.active) {
        // A broken projection must not read like solid, walkable stone.
        item.bridge.setAlpha(0);
        item.glow.setAlpha(0);
        const right = shadow.x + shadow.width;
        this.shadowGraphics.lineStyle(3, color, 0.76);
        for (let x = shadow.x; x < right; x += 16) {
          this.shadowGraphics.lineBetween(x, this.worldGroundY + 2, Math.min(x + 9, right), this.worldGroundY + 2);
        }
        continue;
      }
      if (shadow.width > 0 && shadow.polygon.length) {
        const centerX = shadow.x + shadow.width / 2;
        item.bridge.setPosition(centerX, this.worldGroundY + 6);
        item.bridge.setSize(shadow.width, 12);
        item.bridge.body.setSize(shadow.width, 12);
        item.bridge.body.updateFromGameObject();
        item.glow.setPosition(centerX, this.worldGroundY + 6);
        item.glow.setSize(shadow.width, 22);
        item.bridge.setAlpha(0.75 + item.material * 0.25);
        item.bridge.setFillStyle(item.fixed ? 0x9b75ff : 0x69eaff, item.fixed ? 0.72 : 0.1 + item.material * 0.62);
        item.bridge.setStrokeStyle(item.fixed ? 3 : 2, item.fixed ? 0xffd98a : 0x8bf4ff, item.fixed ? 0.98 : 0.12 + item.material * 0.78);
        item.glow.setFillStyle(item.fixed ? 0xb68aff : 0x45dfff, item.fixed ? 0.18 : 0.05);
        item.glow.setAlpha(item.fixed ? 0.42 : 0.035 + item.material * 0.31);
        if (item.active) {
          const ripple = (this.time.now / 520 + item.gap.x * 0.013) % 1;
          this.shadowGraphics.lineStyle(2, 0xc9fbff, 0.55);
          const rippleX = item.gap.x + ripple * item.gap.width;
          this.shadowGraphics.lineBetween(rippleX, this.worldGroundY - 2, rippleX + 18, this.worldGroundY - 2);
        }
      } else {
        item.bridge.setAlpha(0.04);
        item.bridge.setStrokeStyle(1, 0x6deaff, 0.08);
        item.glow.setAlpha(0.02);
      }
    }
  }

  update(time, delta) {
    if (!this.player || this.dead || this.completed || this.transitioning || this.paused) return;
    const safeDelta = Math.min(delta || 16.67, 40);
    this.levelElapsed += safeDelta;
    if (this.checkPushiEncounter()) return;
    if (this.lampPointer) this.handleLampPointerMove(this.lampPointer);
    this.updatePatrols(safeDelta);
    this.updateAllBridges();
    this.updateSensors(safeDelta);
    this.updatePlayerMovement(time);
    this.updateBridgeProgress();
    this.updateCheckpoints();
    this.updateShadowStatus();
    this.updateFinalAct();
    this.updateCharacterVisuals(this.levelElapsed);
    this.updateLightAtmosphere(time);
    this.updateLandingDust(safeDelta);
    this.drawHitboxDebug();
    this.checkDeath();
    this.checkPortal();
  }

  updateShadowStatus() {
    if (!this.shadowStatusText) return;
    const crossed = this.crossedBridges?.size ?? 0;
    const total = this.bridges?.length ?? 0;
    const next = this.bridges.find(item => !this.crossedBridges.has(item.id));
    const ready = next?.active;
    const status = crossed + "/" + total + (ready ? " ready" : "");
    if (status !== this.lastStatus) {
      this.lastStatus = status;
      this.shadowStatusText.setText(t("game.path", this.language, { crossed, total }));
      this.shadowStatusText.setColor(!next || ready ? "#96ffda" : "#c5e1ff");
      if (this.tutorialText) {
        const ru = this.language === "ru";
        const move = this.touchControls.length ? (ru ? "Удерживай ▶" : "Hold ▶") : (ru ? "Удерживай D или →" : "Hold D or →");
        this.tutorialText.setColor(ready || !next ? "#9affdf" : "#ffecae");
        this.tutorialText.setText(!next ? (ru ? "Иди вправо, к порталу" : "Keep going right to the portal")
          : ready ? (ru ? "Мост готов! " : "Bridge ready! ") + move
          : ru ? "Перетащи золотой шар влево, чтобы соединить берега" : "Drag the golden orb left to connect the banks");
      }
    }
    this.tutorialText?.setVisible(this.hintText.alpha < 0.1);
  }

  updatePlayerMovement(time) {
    const body = this.player.body;
    const left = Boolean(this.keys?.leftA.isDown || this.keys?.leftArrow.isDown || this.mobileInput.left);
    const right = Boolean(this.keys?.rightD.isDown || this.keys?.rightArrow.isDown || this.mobileInput.right);
    const direction = (right ? 1 : 0) - (left ? 1 : 0);
    if (direction && this.lampFocusActive) this.toggleLampFocus();
    if (direction && this.levelIntroTexts) this.dismissIntro();
    if (direction !== 0) {
      body.setAccelerationX(direction * PLAYER_ACCELERATION);
      body.setDragX(0);
      this.facing = direction;
    } else {
      body.setAccelerationX(0);
      body.setDragX(PLAYER_DRAG);
    }
    body.setMaxVelocity(PLAYER_SPEED, 950);

    const grounded = body.blocked.down || body.touching.down;
    if (grounded) {
      this.coyoteUntil = time + COYOTE_TIME;
      this.jumpCutApplied = false;
    }
    if (this.jumpBufferUntil >= time && time <= this.coyoteUntil) {
      body.setVelocityY(-JUMP_SPEED);
      this.jumpBufferUntil = 0;
      this.coyoteUntil = 0;
      this.jumpCutApplied = false;
      this.wasGrounded = false;
      this.soundFX?.playJump?.();
    }
    const jumpHeld = Boolean(this.keys?.jumpW.isDown || this.keys?.jumpUp.isDown ||
      this.keys?.jumpSpace.isDown || this.mobileInput.jump);
    if (!jumpHeld) this.cutJumpIfReleased();
  }

  updateBridgeProgress() {
    if (!this.player?.body || !this.bridges?.length) return;
    const playerX = this.player.x;
    for (const item of this.bridges) {
      const gapStart = item.gap.x;
      const gapEnd = item.gap.x + item.gap.width;
      if (item.active && playerX + PLAYER_WIDTH / 2 >= gapStart && playerX - PLAYER_WIDTH / 2 <= gapEnd) {
        this.enteredBridges.add(item.id);
        const movingCrystal = this.obstacles.find(obstacle => obstacle.data.id === item.obstacleId);
        if (movingCrystal?.data.patrol) movingCrystal.heldForCrossing = true;
      }
      if (this.enteredBridges.has(item.id) && playerX >= gapEnd + PLAYER_WIDTH / 2 && this.player.y < this.worldGroundY + 12) {
        this.crossedBridges.add(item.id);
        const movingCrystal = this.obstacles.find(obstacle => obstacle.data.id === item.obstacleId);
        if (movingCrystal) movingCrystal.heldForCrossing = false;
      }
    }
  }

  updateCharacterVisuals(time) {
    const body = this.player.body;
    const grounded = body.blocked.down || body.touching.down;
    const vx = body.velocity.x;
    const moving = grounded && Math.abs(vx) > 18;
    if (moving && time - (this.lastFootstepTime ?? 0) > 250) {
      const currentBridge = this.bridges.find(item => item.active && this.player.x >= item.gap.x && this.player.x <= item.gap.x + item.gap.width);
      this.soundFX?.playRunStep?.(Boolean(currentBridge));
      this.lastFootstepTime = time;
    }
    if (grounded && !this.wasGrounded) {
      this.landSquash = 1;
      this.emitLandingDust();
      this.soundFX?.playLand?.(Math.abs(body.velocity.y));
    }
    this.wasGrounded = grounded;
    this.landSquash = Phaser.Math.Linear(this.landSquash, 0, 0.2);
    const bob = grounded ? (moving ? Math.abs(Math.sin(time / 72)) * 3 : Math.sin(time / 260) * 2) : 0;
    this.arzonBob = bob;
    this.playerVisual.setPosition(this.player.x, this.player.y + bob);
    this.drawMantle(time, moving, !grounded);
    this.playerVisual.setScale(this.facing, 1);
    const speedRatio = Phaser.Math.Clamp(vx / PLAYER_SPEED, -1, 1);
    const sx = grounded ? 1 + this.landSquash * (moving ? 0.12 : 0.18) : 0.82;
    const sy = grounded ? 1 - this.landSquash * (moving ? 0.1 : 0.14) : 1.2;
    this.arzon.setScale(this.arzonBaseScaleX * sx, this.arzonBaseScaleY * sy);
    this.arzon.y = bob * 0.25;
    this.arzon.angle = grounded
      ? (moving ? speedRatio * 3 : Math.sin(time / 310) * 0.5)
      : Phaser.Math.Clamp(speedRatio * 4, -6, 6);
    this.drawArzonLegs(time, grounded, moving);
    this.drawArzonCore(time, moving);
    this.arzonAura.setPosition(this.player.x, this.player.y - 4);
    const shadowHeight = Math.max(0, this.worldGroundY - this.player.y);
    const shadowScale = Phaser.Math.Clamp(1 - shadowHeight / 240, 0.38, 1);
    const arzonSupported = this.hasGroundSupport(this.player.x);
    this.arzonShadow.setPosition(this.player.x, this.worldGroundY + 4);
    this.arzonGroundRim.setPosition(this.player.x, this.worldGroundY + 1);
    this.arzonShadow.setScale(shadowScale, shadowScale);
    this.arzonShadow.setAlpha(arzonSupported ? 0.62 * shadowScale : 0.12 * shadowScale);
    this.arzonGroundRim.setAlpha(arzonSupported ? 0.12 * shadowScale : 0.025);
    const nearestBridge = this.bridges.reduce((nearest, bridge) => {
      const distance = Math.abs((bridge.gap.x + bridge.gap.width / 2) - this.player.x);
      return !nearest || distance < nearest.distance ? { bridge, distance } : nearest;
    }, null);
    const bridgeNear = nearestBridge && nearestBridge.distance < 260 && nearestBridge.bridge.active;
    this.arzonAura.setAlpha(bridgeNear ? 0.15 : 0.065);
    this.arzonAura.setFillStyle(bridgeNear ? 0x9c8bff : 0x53eaff, bridgeNear ? 0.14 : 0.065);

    if (this.pushi && this.pushiDiscovered) {
      const targetX = this.pushiCommandTarget?.x ?? this.player.x - this.facing * 64;
      const targetY = this.pushiCommandTarget?.y ?? this.player.y + (grounded ? 21 : 24);
      this.pushiTarget.set(targetX, targetY);
      const companionMoving = Math.abs(this.pushiTarget.x - this.pushi.x) > 3;
      const companionMotion = getCompanionMotion(time, companionMoving);
      this.pushi.x = Phaser.Math.Linear(this.pushi.x, this.pushiTarget.x, 0.11);
      this.pushi.y = Phaser.Math.Linear(this.pushi.y, this.pushiTarget.y - companionMotion.hop, 0.14);
      this.pushi.flipX = this.pushiTarget.x < this.pushi.x;
      this.pushi.setScale(
        this.pushiBaseScaleX * companionMotion.scaleX,
        this.pushiBaseScaleY * companionMotion.scaleY
      );
      this.pushi.angle = companionMotion.tilt;
      this.drawPushiTail(time, companionMoving);
      this.drawPushiPaws(time, companionMoving);
      this.pushiTailGraphics.setPosition(this.pushi.x, this.pushi.y);
      this.pushiFeet.setPosition(this.pushi.x, this.pushi.y);
      this.pushiAura.setPosition(this.pushi.x, this.pushi.y - 5);
      const pushiSupported = this.hasGroundSupport(this.pushi.x);
      this.pushiShadow.setPosition(this.pushi.x, this.worldGroundY + 4);
      this.pushiShadow.setScale(pushiSupported ? 1 : 0.72, 1);
      this.pushiShadow.setAlpha(pushiSupported ? 0.62 : 0.12);
      this.pushiResonanceBeam?.clear();
      if (this.pushiAnchorBridge && this.pushiAnchorBridge.companionAnchorUntil > this.levelElapsed) {
        const centerX = this.pushiAnchorBridge.gap.x + this.pushiAnchorBridge.gap.width / 2;
        this.pushiResonanceBeam?.lineStyle(2.5, 0xcaa7ff, 0.55 + Math.sin(time / 120) * 0.16);
        this.pushiResonanceBeam?.lineBetween(this.pushi.x, this.pushi.y, centerX, this.worldGroundY - 4);
      } else if (!this.pushiRelaySensorId) {
        this.pushiAnchorBridge = null;
        this.pushiCommandTarget = null;
      }
    }
    if (this.pushi && this.pushiDiscovered) {
      const heartSensor = this.sensorObjects?.find(item => item.data.id === "heart-sensor");
      if (this.level.id === 20 && heartSensor?.activated && !heartSensor.challengeComplete) {
      this.pushiAura.setScale(1.8 + Math.sin(time / 95) * 0.12);
      this.pushiAura.setFillStyle(0xffd28a, 0.24);
      this.pushiResonanceBeam?.lineStyle(3, 0xffd28a, 0.48 + Math.sin(time / 110) * 0.16);
        this.pushiResonanceBeam?.lineBetween(this.pushi.x, this.pushi.y, this.player.x, this.player.y - 8);
      }
      this.pushiDanger = this.bridges.some(item => !item.active && this.player.x > item.gap.x - 82 && this.player.x < item.gap.x + item.gap.width + 82);
      this.pushiAura.setFillStyle(this.pushiDanger ? 0xff668f : (bridgeNear ? 0x72eaff : 0x9b63ff), this.pushiDanger ? 0.2 : 0.1);
      this.pushiAura.setAlpha(this.pushiDanger ? 0.24 : 0.1);
      this.pushi.setTint(this.pushiDanger ? 0xffc4df : 0xffffff);
    }
  }

  updateLightAtmosphere(time) {
    if (!this.lamp || !this.lightDustGraphics) return;
    this.lampGlow.setPosition(this.lamp.x, this.lamp.y);
    this.lampCoreGlow.setPosition(this.lamp.x, this.lamp.y);
    const unstable = this.level.id === 20 ? 0.78 + Math.abs(Math.sin(time / 145)) * 0.32 : 1;
    const pulse = (1 + Math.sin(time / 210) * 0.08) * unstable;
    this.moteGraphics.clear();
    for (const mote of this.motes) {
      const wave = time * mote.speed + mote.phase;
      const x = mote.x + Math.cos(wave) * 15;
      const y = mote.y + Math.sin(wave * 0.65) * 19;
      const alpha = (1 + Math.cos(wave)) * 0.34;
      this.moteGraphics.fillStyle(0xffca79, alpha * 0.2).fillCircle(x, y, 4);
      this.moteGraphics.fillStyle(0xffefb8, alpha).fillCircle(x, y, 1.4);
    }
    this.lampCoreGlow.setScale(pulse * 0.45);
    this.lampCoreGlow.setAlpha(0.65 * unstable);
    this.lamp.setAlpha(this.level.id === 20 ? 0.76 + Math.abs(Math.sin(time / 190)) * 0.24 : 1);
    this.lightDustGraphics.clear();
    for (const dust of this.lightDust) {
      const drift = (time * 0.00006 * dust.speed + dust.phase) % 1;
      const x = this.lamp.x + 28 + drift * 390;
      const y = this.lamp.y + (this.worldGroundY - this.lamp.y) * drift + Math.sin(time * 0.001 + dust.phase) * dust.drift;
      const fade = Math.sin(drift * Math.PI) * 0.36;
      this.lightDustGraphics.fillStyle(0x9cefff, fade);
      this.lightDustGraphics.fillCircle(x, y, dust.radius);
    }
  }

  updateLandingDust(delta) {
    if (!this.landingDustGraphics) return;
    this.landingDustGraphics.clear();
    const step = delta / 1000;
    for (let index = this.landingDust.length - 1; index >= 0; index--) {
      const particle = this.landingDust[index];
      particle.life -= step;
      particle.x += particle.vx * step;
      particle.y += particle.vy * step;
      particle.vy += 90 * step;
      if (particle.life <= 0) {
        this.landingDust.splice(index, 1);
        continue;
      }
      this.landingDustGraphics.fillStyle(0x8feeff, particle.life / particle.maxLife * 0.55);
      this.landingDustGraphics.fillCircle(particle.x, particle.y, particle.size * (particle.life / particle.maxLife));
    }
  }

  emitLandingDust() {
    for (let index = 0; index < 7; index++) {
      const angle = Math.PI + (index / 6) * Math.PI;
      const speed = 24 + (index % 3) * 13;
      this.landingDust.push({
        x: this.player.x + Phaser.Math.Between(-9, 9),
        y: this.player.body.bottom - 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.55,
        life: 0.34, maxLife: 0.34, size: 1.4 + (index % 2) * 0.8
      });
    }
  }

  checkDeath() {
    if (this.player.y > this.worldGroundY + 40) this.killPlayer();
  }

  killPlayer() {
    if (this.dead || this.completed) return;
    this.recordInterruptedAttemptTime();
    this.dead = true;
    this.resetFixedBridges();
    this.player.body.enable = false;
    this.playerVisual.setVisible(false);
    this.releaseAllInput();
    this.pushi?.setAlpha(0.25);
    this.soundFX?.playDeath?.();
    this.cameras.main.shake(260, 0.012);
    const particles = this.add.particles(this.player.x, this.player.y, "arzon", {
      speed: { min: 35, max: 190 }, angle: { min: 0, max: 360 },
      scale: { start: 0.12, end: 0 }, alpha: { start: 0.9, end: 0 },
      lifespan: 650, emitting: false, blendMode: "ADD"
    }).setDepth(35);
    this.uiCamera.ignore(particles);
    particles.explode(18);
    this.time.delayedCall(650, () => particles.destroy());
    this.time.delayedCall(850, () => {
      if (this.scene.isActive()) this.scene.restart({
        levelIndex: this.levelIndex, newCyclePlus: this.newCyclePlus, runTimeMs: this.runTimeMs,
        checkpointX: this.checkpointX, checkpointState: this.checkpointState, language: this.language
      });
    });
  }

  checkPortal() {
    if (this.completed || this.transitioning || this.dead) return;
    const bounds = this.player.body;
    if (Phaser.Geom.Intersects.RectangleToRectangle(bounds, this.portalBounds)) {
      const allBridgesCrossed = this.bridges.length > 0 && this.bridges.every(item => this.crossedBridges.has(item.id));
      const gatesOpen = this.obstacles.filter(item => item.data.type === "barrier" && item.data.sensorId).every(item => item.open);
      const heart = this.sensorObjects?.find(item => item.data.id === "heart-sensor");
      const finalLeapComplete = this.level.id !== 20 || Boolean(heart?.challengeComplete);
      if (allBridgesCrossed && gatesOpen && finalLeapComplete) this.completeLevel();
    }
  }

  completeLevel() {
    if (this.completed) return;
    this.completed = true;
    this.releaseAllInput();
    this.sdk?.gameplayStop?.();
    this.player.setVelocity(0, 0);
    this.player.body.enable = false;
    if (this.level.id === 20) {
      this.finaleCutscene();
      return;
    }
    this.soundFX?.playTeleport?.();
    this.saveProgress();
    this.cameras.main.flash(280, 100, 220, 255);
    this.showCompletionPanel();
  }

  finaleCutscene() {
    if (this.finaleStarted) return;
    this.finaleStarted = true;
    this.transitioning = true;
    this.physics.world.timeScale = 0.35;
    this.soundFX?.stopLampFeedback?.();
    this.soundFX?.playFinale?.();
    this.soundFX?.stopAmbient?.();
    this.player.body.enable = false;
    this.player.setVelocity(0, 0);
    this.cameras.main.stopFollow();
    this.cameras.main.zoomTo(this.cameras.main.zoom * 1.35, 1800);
    this.cameras.main.pan((this.player.x + this.pushi.x) / 2, (this.player.y + this.pushi.y) / 2, 1800, "Sine.easeInOut");
    this.pushi.setDepth(22);
    this.tweens.add({
      targets: [this.pushi, this.pushiAura], x: this.player.x - 8, y: this.player.y - 7,
      duration: 1450, ease: "Cubic.easeInOut"
    });
    for (const crystal of this.obstacles.filter(item => item.data.type === "crystal")) {
      const burst = this.add.particles(crystal.art.x, crystal.art.y, "arzon", {
        speed: { min: 65, max: 280 }, angle: { min: 0, max: 360 },
        scale: { start: 0.22, end: 0 }, alpha: { start: 0.95, end: 0 },
        lifespan: 1450, quantity: 0, blendMode: "ADD"
      }).setDepth(80);
      this.uiCamera.ignore(burst);
      burst.explode(28);
      this.time.delayedCall(1700, () => burst.destroy());
    }
    const dawn = this.add.graphics().setScrollFactor(0).setDepth(85);
    this.cameras.main.ignore(dawn);
    dawn.fillGradientStyle(0x251d62, 0x6b4b9b, 0xffc98b, 0xffe8b5, 0.72);
    dawn.fillRect(0, 0, this.scale.width, this.scale.height);
    dawn.setAlpha(0);
    this.tweens.add({ targets: dawn, alpha: 0.76, duration: 2600, ease: "Sine.easeInOut" });
    const impulse = this.add.circle(this.player.x, this.player.y - 6, 18, 0xffe5ad, 0.88).setDepth(90);
    this.uiCamera.ignore(impulse);
    impulse.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: impulse, scale: 18, alpha: 0, duration: 1050, delay: 1750,
      ease: "Cubic.easeOut", onStart: () => this.cameras.main.flash(520, 255, 226, 170),
      onComplete: () => impulse.destroy()
    });
    this.tweens.add({
      targets: [this.playerVisual, this.pushi, this.arzonAura, this.pushiAura],
      alpha: 0.12, scale: 1.5, duration: 650, delay: 1450, ease: "Cubic.easeOut"
    });
    this.time.delayedCall(4000, () => {
      this.physics.world.timeScale = 1;
      this.transitioning = false;
      this.showEpilogueScreen();
    });
  }

  showEpilogueScreen() {
    this.saveProgress();
    const progress = this.sdk?.progress ?? this.progressData ?? {};
    const stars = Object.values(progress.stars ?? {}).reduce((sum, value) => sum + Math.max(0, Math.min(3, Number(value) || 0)), 0);
    const bestTimesTotal = Object.values(progress.bestTimes ?? {}).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
    const totalTime = Math.max(0, Number(progress.currentRunTime) || bestTimesTotal);
    const attempts = Object.values(progress.attemptsByLevel ?? {}).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
    const panel = this.add.container(this.scale.width / 2, this.scale.height / 2).setScrollFactor(0).setDepth(120);
    this.resultPanel = panel;
    this.cameras.main.ignore(panel);
    const width = Math.min(620, Math.max(540, this.scale.width - 28));
    const height = 460;
    panel.panelWidth = width;
    panel.panelHeight = height;
    panel.setScale(Math.min(1, (this.scale.height - 12) / height, (this.scale.width - 16) / width));
    panel.add(this.add.rectangle(0, 0, 6000, 3200, 0x020519, 0.54).setInteractive());
    panel.add(this.add.rectangle(0, 0, width, height, 0x100e2c, 0.97).setStrokeStyle(2, 0xffd28a, 0.95));
    panel.add(this.add.text(0, -height / 2 + 42, t("game.epilogue.title", this.language), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: this.scale.width < 520 ? "23px" : "31px",
      fontStyle: "900", color: "#ffe2a6", shadow: { color: "#ffb86b", blur: 18, fill: true }
    }).setOrigin(0.5));
    panel.add(this.add.text(0, -height / 2 + 76, t("game.epilogue.hall", this.language), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "10px", fontStyle: "900",
      color: "#bcaeff"
    }).setOrigin(0.5));
    const story = t("game.epilogue.story", this.language);
    panel.add(this.add.text(0, -height / 2 + 116, story, {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: this.scale.width < 520 ? "10px" : "13px",
      fontStyle: "700", color: "#d5d4f2", align: "center", lineSpacing: 8,
      wordWrap: { width: width - 44 }
    }).setOrigin(0.5));
    const timeLabel = Math.floor(totalTime / 60) + " " + t("game.minutes", this.language) + " " + Math.floor(totalTime % 60) + " " + t("game.seconds", this.language);
    panel.add(this.add.text(0, 12, t("game.epilogue.stats", this.language, { stars, time: timeLabel }) + "\n" + t("game.epilogue.attempts", this.language, { attempts }), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "12px", fontStyle: "900",
      color: "#aeeeff", align: "center", lineSpacing: 9
    }).setOrigin(0.5));
    this.createPanelButton(panel, 0, height / 2 - 76, Math.min(260, width - 54), 44, t("game.epilogue.newCycle", this.language), () => this.startNewCyclePlus());
    this.createPanelButton(panel, 0, height / 2 - 25, 170, 30, t("game.epilogue.return", this.language), () => this.returnToMenu(), true);
    const score = Number(progress.currentRunTime ?? totalTime);
    this.sdk?.submitLeaderboardScore?.(score);
    this.sdk?.gameplayStop?.();
  }

  startNewCyclePlus() {
    if (this.transitioning) return;
    this.transitioning = true;
    const progress = this.sdk?.progress ?? {};
    this.sdk?.saveProgress?.({
      newCyclePlus: true,
      cycleRuns: (Number(progress.cycleRuns) || 0) + 1,
      currentRunTime: 0
    });
    this.scene.start("GameScene", { levelIndex: 0, newCyclePlus: true, runTimeMs: 0, language: this.language });
  }

  recordAttempt() {
    const attemptsByLevel = { ...(this.sdk?.progress?.attemptsByLevel ?? {}) };
    attemptsByLevel[this.level.id] = (Number(attemptsByLevel[this.level.id]) || 0) + 1;
    this.sdk?.saveProgress?.({ attemptsByLevel });
  }

  recordInterruptedAttemptTime() {
    if (this.attemptTimeRecorded || this.completed || this.levelElapsed <= 0) return;
    this.attemptTimeRecorded = true;
    const seconds = Number((this.levelElapsed / 1000).toFixed(2));
    this.runTimeMs += this.levelElapsed;
    const currentRunTime = Math.max(0, Number(this.sdk?.progress?.currentRunTime) || 0) + seconds;
    this.sdk?.saveProgress?.({ currentRunTime });
  }

  saveProgress() {
    let previous = {};
    try { previous = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}") ?? {}; } catch {}
    const cloud = this.sdk?.progress ?? {};
    const merged = mergeProgress(cloud, previous);
    const bestTimes = merged.bestTimes;
    const seconds = Number((this.levelElapsed / 1000).toFixed(2));
    if (!bestTimes[this.level.id] || seconds < bestTimes[this.level.id]) bestTimes[this.level.id] = seconds;
    const par = Math.max(1, Number(this.level.parTimeSec) || 60);
    const earnedStars = seconds <= par * 0.72 ? 3 : seconds <= par ? 2 : 1;
    this.earnedStars = earnedStars;
    const stars = merged.stars;
    stars[this.level.id] = Math.max(Number(stars[this.level.id]) || 0, earnedStars);
    const completedLevels = [...new Set([...merged.completedLevels, this.level.id])];
    const attemptsByLevel = mergeNumericMapsMax(cloud.attemptsByLevel, previous.attemptsByLevel);
    const totalTimeByLevel = mergeNumericMapsMax(cloud.totalTimeByLevel, previous.totalTimeByLevel);
    totalTimeByLevel[this.level.id] = Math.max(Number(totalTimeByLevel[this.level.id]) || 0, seconds);
    const totalTime = Object.values(bestTimes).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
    const currentRunTime = (Number(cloud.currentRunTime) || 0) + seconds;
    const record = {
      level: Math.min(LEVELS.length, Math.max(Number(previous.level) || 1, this.level.id + 1)),
      unlockedLevel: Math.min(LEVELS.length, Math.max(merged.unlockedLevel, Number(previous?.level) || 1, this.level.id + 1)),
      lastCompletedLevel: this.level.id,
      pushiDiscovered: Boolean(this.pushiDiscovered || merged.pushiDiscovered),
      completedLevelsList: completedLevels, completedLevels, bestTimes, stars, attemptsByLevel, totalTimeByLevel,
      totalTime, currentRunTime, updatedAt: Date.now()
    };
    this.progressData = record;
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(record)); }
    catch (error) { console.warn("[LOOP] Не удалось сохранить прогресс:", error); }
    this.sdk?.saveProgress?.(record);
    this.runTimeMs += this.levelElapsed;
    return record;
  }

  showCompletionPanel() {
    const finalLevel = this.levelIndex >= LEVELS.length - 1;
    const panel = this.add.container(this.scale.width / 2, this.scale.height / 2).setScrollFactor(0).setDepth(100);
    this.resultPanel = panel;
    this.cameras.main.ignore(panel);
    const panelWidth = Math.min(470, this.scale.width - 36);
    panel.panelHeight = 286;
    panel.panelWidth = panelWidth;
    panel.setScale(Math.min(1, (this.scale.height - 12) / 286));
    panel.add(this.add.rectangle(0, 0, 6000, 3200, 0x020519, 0.54).setInteractive());
    const backdrop = this.add.rectangle(0, 0, panelWidth, 286, 0x090d28, 0.985).setStrokeStyle(2, 0x8b7aff, 1);
    panel.add(backdrop);
    panel.add(this.add.text(0, -83, finalLevel ? t("game.completion.finalTitle", this.language) : t("game.completion.levelTitle", this.language), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "25px", fontStyle: "900", color: "#dffaff"
    }).setOrigin(0.5));
    for (let index = 0; index < 3; index++) {
      const earned = index < this.earnedStars;
      const star = this.add.star((index - 1) * 47, -32, 5, 9.5, 18, earned ? 0xffd57b : 0x1d254e)
        .setStrokeStyle(1.5, earned ? 0xffedb5 : 0x536599);
      panel.add(star);
      if (earned) this.tweens.add({ targets: star, scale: { from: 0.05, to: 1 }, ease: "Back.Out", duration: 330, delay: index * 135 });
    }
    const seconds = (this.levelElapsed / 1000).toFixed(1);
    panel.add(this.add.text(0, 8, t("game.completion.time", this.language, { seconds }), {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: "11px", fontStyle: "900", color: "#78eaff"
    }).setOrigin(0.5));
    const mainLabel = finalLevel ? t("game.completion.return", this.language) : t("game.completion.next", this.language);
    this.createPanelButton(panel, 0, 65, Math.min(250, panelWidth - 48), 42, mainLabel, () => {
      if (finalLevel) this.returnToMenu();
      else this.startLevel(this.levelIndex + 1);
    });
    this.createPanelButton(panel, 0, 119, 160, 32, t("game.completion.retry", this.language), () => this.restartLevel(), true);
    this.cameras.main.fadeIn(180);
  }

  createPanelButton(parent, x, y, width, height, label, callback, secondary = false) {
    const graphic = this.add.graphics();
    graphic.fillStyle(secondary ? 0x20264f : 0x3d48a4, 0.98);
    graphic.fillRoundedRect(-width / 2, -height / 2, width, height, 9);
    graphic.lineStyle(1.5, secondary ? 0x6776b8 : 0x8beeff, 0.85);
    graphic.strokeRoundedRect(-width / 2, -height / 2, width, height, 9);
    const text = this.add.text(x, y, label, {
      fontFamily: "Nunito Variable, Nunito, sans-serif", fontSize: secondary ? "10px" : "13px",
      fontStyle: "900", color: "#f3fcff"
    }).setOrigin(0.5);
    graphic.setPosition(x, y);
    text.setScale(Math.min(1, (width - 7) / text.width));
    const zone = this.add.zone(x, y, width, Math.max(height, 44)).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", pointer => {
      if (pointer.button !== 0 || this.transitioning) return;
      this.unlockAudio();
      callback();
    });
    zone.on("pointerover", () => text.setColor("#83efff"));
    zone.on("pointerout", () => text.setColor("#f3fcff"));
    parent.add([graphic, text, zone]);
  }

  unlockAudio() {
    const result = this.soundFX?.unlock?.();
    if (result?.catch) result.catch(error => console.warn("[LOOP] Audio unlock failed:", error));
  }

  resetFixedBridges() {
    for (const item of this.bridges ?? []) {
      if (!item.fixed) continue;
      item.fixed = false;
      item.fixedShadow = null;
      item.shadow = null;
      item.active = false;
      item.material = 0;
      if (item.bridge?.body) item.bridge.body.enable = false;
      item.bridge?.setFillStyle(0x69eaff, 0.08).setStrokeStyle(2, 0x83f1ff, 0.12).setAlpha(0.06);
      item.glow?.setFillStyle(0x45dfff, 0.05).setAlpha(0.02);
    }
    this.shadowGraphics?.clear();
    this.rayGraphics?.clear();
    this.enteredBridges?.clear();
    this.crossedBridges?.clear();
  }

  restartLevel() {
    this.resetFixedBridges();
    if (this.paused) this.closePause();
    if (this.transitioning) return;
    if (!this.completed) this.recordInterruptedAttemptTime();
    this.transitioning = true;
    this.cameras.main.fadeOut(260, 7, 7, 20);
    this.cameras.main.once("camerafadeoutcomplete", () => this.scene.restart({
      levelIndex: this.levelIndex, newCyclePlus: this.newCyclePlus, runTimeMs: this.runTimeMs,
      language: this.language
    }));
  }

  startLevel(levelIndex) {
    if (this.transitioning) return;
    this.transitioning = true;
    this.cameras.main.fadeOut(380, 7, 7, 20);
    this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("GameScene", {
      levelIndex, newCyclePlus: this.newCyclePlus, runTimeMs: this.runTimeMs,
      language: this.language
    }));
  }

  returnToMenu() {
    if (this.paused) this.closePause();
    if (this.transitioning) return;
    this.transitioning = true;
    this.cameras.main.fadeOut(350, 7, 7, 20);
    this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("MenuScene"));
  }

  handleShutdown() {
    if (this.windowBlurHandler) window.removeEventListener("blur", this.windowBlurHandler);
    if (this.visibilityChangeHandler) document.removeEventListener("visibilitychange", this.visibilityChangeHandler);
    this.windowBlurHandler = null;
    this.visibilityChangeHandler = null;
    this.soundFX?.stopLampFeedback?.();
    this.soundFX?.stopAmbient?.();
    this.sdk?.gameplayStop?.();
    this.landingDust?.splice(0);
    this.lightDust?.splice(0);
    for (const [event, handler] of this.cleanupHandlers) this.input.off(event, handler, this);
    this.cleanupHandlers.length = 0;
    if (this.input.keyboard && this.keyboardJumpHandler) this.input.keyboard.off("keydown", this.keyboardJumpHandler);
    if (this.input.keyboard && this.keyboardJumpReleaseHandler) this.input.keyboard.off("keyup", this.keyboardJumpReleaseHandler);
    if (this.input.keyboard && this.keyboardPauseHandler) this.input.keyboard.off("keydown", this.keyboardPauseHandler);
    if (this.input.keyboard && this.keyboardDebugHandler) this.input.keyboard.off("keydown", this.keyboardDebugHandler);
    this.pushiFeet?.destroy();
    this.pushiTailGraphics?.destroy();
    this.arzonCoreDetail?.destroy();
    this.pushiResonanceBeam?.destroy();
    this.scale.off("resize", this.handleResize, this);
    this.hitboxDebug?.destroy();
    this.pauseOverlay?.destroy(true);
    this.pauseOverlay = null;
    this.pointerOwners.clear();
    // Phaser owns the colliders and shuts down the physics world with the scene.
    this.platformColliders = [];
    this.keys = null;
    this.player = null;
    this.playerVisual = null;
    this.soundFX = null;
    this.sdk = null;
  }
}
