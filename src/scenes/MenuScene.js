import { LEVELS, CHAPTERS } from "../data/levels.js";
import { YandexSDK } from "../platform/YandexSDK.js";
import { t, detectLanguage, normalizeLanguage, getLevelTranslation } from "../i18n/translations.js";

const LEGACY_PROGRESS_KEYS = ["loop_progress_v1", "loop_progress", "loopProgress"];
const MAX_LEVELS = LEVELS.length;

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
    this.starsGraphics = null;
    this.stars = [];
    this.soundFX = null;
    this.sdk = null;
    this.language = "ru";
    this.selectedChapter = 0;
    this.progress = {};
    this.ui = null;
    this.isTransitioning = false;
    this.readyRequested = false;
  }

  create() {
    this.isTransitioning = false;
    this.sdk = this.registry.get("YandexSDK") ?? YandexSDK;
    this.soundFX = this.registry.get("SoundFX") ?? this.registry.get("soundFX") ?? null;
    this.soundFX?.setLevelAtmosphere?.(0);
    this.soundFX?.startAmbient?.();
    this.language = normalizeLanguage(this.sdk?.getLanguage?.() ?? detectLanguage());
    this.progress = this.readProgress();
    this.createBackground(this.scale.width, this.scale.height);
    this.createStarField(this.scale.width, this.scale.height);
    this.renderMenu();
    this.scale.on("resize", this.handleResize, this);
    this.restoreSavedLanguage();

    if (!this.readyRequested) {
      this.readyRequested = true;
      Promise.resolve(this.sdk?.ready?.()).catch(error => console.warn("[LOOP] SDK ready failed:", error));
    }

    this.input.once("pointerdown", () => this.unlockAudio());
    this.cameras.main.fadeIn(350, 7, 7, 20);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.handleResize, this);
      this.stars = [];
      this.starsGraphics = null;
      this.backgroundGraphics = null;
      this.backgroundLine = null;
      this.backgroundGlow = null;
      this.backgroundLowerGlow = null;
      if (this.ui) {
        for (const child of this.ui.list) this.tweens.killTweensOf(child);
        this.ui.destroy(true);
      }
      this.ui = null;
    });
  }

  update(time) {
    this.drawStars(time);
  }

  async restoreSavedLanguage() {
    try {
      const settings = await this.sdk?.loadSettings?.();
      const savedLanguage = settings?.language ? normalizeLanguage(settings.language) : null;
      if (savedLanguage && savedLanguage !== this.language && this.scene.isActive()) {
        this.language = savedLanguage;
        this.renderMenu();
      }
    } catch (error) {
      console.warn("[LOOP] Не удалось загрузить настройки языка:", error);
    }
  }

  createBackground(w, h) {
    this.backgroundGraphics ??= this.add.graphics().setDepth(-3);
    this.backgroundGraphics.clear();
    this.backgroundGraphics.fillGradientStyle(0x070817, 0x101333, 0x171044, 0x080817, 1);
    this.backgroundGraphics.fillRect(0, 0, w, h);

    if (!this.backgroundGlow) {
      this.backgroundGlow = this.add.circle(w / 2, h * 0.39, 210, 0x405cff, 0.075).setDepth(-2);
      this.tweens.add({ targets: this.backgroundGlow, alpha: 0.14, scale: 1.18, duration: 4200, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.backgroundLowerGlow = this.add.circle(w / 2, h * 0.78, 250, 0x8b48ff, 0.035).setDepth(-2);
      this.tweens.add({ targets: this.backgroundLowerGlow, alpha: 0.075, scale: 1.12, duration: 5200, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    }
    this.backgroundGlow.setPosition(w / 2, h * 0.39);
    this.backgroundLowerGlow.setPosition(w / 2, h * 0.78);

    this.backgroundLine ??= this.add.graphics().setDepth(-1);
    this.backgroundLine.clear();
    this.backgroundLine.lineStyle(1, 0x536aff, 0.13);
    this.backgroundLine.lineBetween(0, h * 0.72, w, h * 0.72);
  }

  createStarField(w, h) {
    this.starsGraphics ??= this.add.graphics().setDepth(0);
    this.starsGraphics.clear();
    this.stars = [];
    const count = Phaser.Math.Clamp(Math.round(w * h / 11500), 50, 180);
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Phaser.Math.FloatBetween(12, Math.max(13, w - 12)),
        y: Phaser.Math.FloatBetween(12, Math.max(13, h - 12)),
        radius: Phaser.Math.FloatBetween(0.6, 1.8),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        speed: Phaser.Math.FloatBetween(0.0007, 0.0016),
        alpha: Phaser.Math.FloatBetween(0.18, 0.62),
        color: Phaser.Math.RND.pick([0x8baaff, 0x8deaff, 0xc1a1ff, 0xe1edff])
      });
    }
    this.drawStars(0);
  }

  handleResize(gameSize) {
    const width = Math.max(320, gameSize?.width ?? this.scale.width);
    const height = Math.max(240, gameSize?.height ?? this.scale.height);
    this.createBackground(width, height);
    this.createStarField(width, height);
    this.renderMenu();
  }

  drawStars(time) {
    if (!this.starsGraphics) return;
    this.starsGraphics.clear();
    for (const star of this.stars) {
      const wave = (Math.sin(time * star.speed + star.phase) + 1) / 2;
      this.starsGraphics.fillStyle(star.color, Phaser.Math.Linear(star.alpha * 0.35, star.alpha, wave));
      this.starsGraphics.fillCircle(star.x, star.y, star.radius);
    }
  }

  readProgress() {
    const sdkProgress = this.sdk?.progress && typeof this.sdk.progress === "object" ? this.sdk.progress : {};
    let legacy = {};
    try {
      for (const key of LEGACY_PROGRESS_KEYS) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try { legacy = JSON.parse(raw); } catch { legacy = { unlockedLevel: Number(raw) || 1 }; }
        if (legacy && typeof legacy === "object") break;
      }
    } catch (error) {
      console.warn("[LOOP] Не удалось прочитать локальный прогресс:", error);
    }

    const unlocked = Math.max(
      1,
      Number(sdkProgress.unlockedLevel ?? 1),
      Number(legacy.unlockedLevel ?? legacy.level ?? legacy.currentLevel ?? legacy.lastUnlockedLevel ?? 1)
    );
    const completedLevels = new Set([
      ...(Array.isArray(sdkProgress.completedLevels) ? sdkProgress.completedLevels : []),
      ...(Array.isArray(legacy.completedLevels) ? legacy.completedLevels : []),
      ...(Array.isArray(legacy.completedLevelsList) ? legacy.completedLevelsList : [])
    ].map(Number));
    const stars = { ...(sdkProgress.stars ?? {}), ...(legacy.stars ?? {}) };
    const bestTimes = { ...(sdkProgress.bestTimes ?? {}), ...(legacy.bestTimes ?? {}) };
    for (const [id, time] of Object.entries(sdkProgress.bestTimes ?? {})) {
      const localTime = Number(legacy.bestTimes?.[id]);
      const cloudTime = Number(time);
      const values = [localTime, cloudTime].filter(value => Number.isFinite(value) && value > 0);
      if (values.length) bestTimes[id] = Math.min(...values);
    }
    return {
      unlockedLevel: Math.min(MAX_LEVELS, Math.floor(unlocked)),
      completedLevels,
      stars,
      bestTimes,
      pushiDiscovered: Boolean(sdkProgress.pushiDiscovered || legacy.pushiDiscovered)
    };
  }

  renderMenu() {
    if (this.ui) {
      for (const child of this.ui.list) this.tweens.killTweensOf(child);
      this.ui.destroy(true);
    }
    this.ui = this.add.container(0, 0).setDepth(10);
    const w = this.scale.width;
    const h = this.scale.height;
    const centerX = w / 2;
    const ru = this.language === "ru";
    const scale = Phaser.Math.Clamp(h / 600, 0.62, 1.28);
    const contentWidth = Math.min(Math.max(320, w - 48), 1600);
    const topY = h * 0.055;
    const title = this.add.text(centerX, h * 0.075, "LOOP", {
      fontFamily: "Nunito, sans-serif", fontSize: Math.round(52 * scale) + "px", fontStyle: "bold",
      color: "#eaf9ff", stroke: "#617aff", strokeThickness: 2,
      shadow: { offsetX: 0, offsetY: 0, color: "#5b83ff", blur: 18 * scale, fill: true }
    }).setOrigin(0.5);
    const subtitle = this.add.text(centerX, h * 0.145, ru ? "ПОСЛЕДНИЙ ЦИКЛ" : "THE LAST CYCLE", {
      fontFamily: "Nunito, sans-serif", fontSize: Math.max(8, Math.round(11 * scale)) + "px", fontStyle: "bold", color: "#9aafff"
    }).setOrigin(0.5);
    this.ui.add([title, subtitle]);

    const characterY = h * 0.275;
    const hasPushi = Boolean(this.progress.pushiDiscovered) || Number(this.progress.unlockedLevel ?? 1) > 10;
    const arzonX = hasPushi ? centerX - 105 * scale : centerX;
    const arzonShadow = this.add.ellipse(arzonX, characterY + 28 * scale, 29 * scale, 6 * scale, 0x02040e, 0.52);
    const arzon = this.add.image(arzonX, characterY, "arzon").setDisplaySize(39.3 * scale, 59.3 * scale);
    this.ui.add([arzonShadow, arzon]);
    this.tweens.add({ targets: arzon, y: characterY - 5 * scale, duration: 2200, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    if (hasPushi) {
      const pushiShadow = this.add.ellipse(centerX + 105 * scale, characterY + 25 * scale, 23 * scale, 5 * scale, 0x02040e, 0.48);
      const pushi = this.add.image(centerX + 105 * scale, characterY + 5 * scale, "pushi").setDisplaySize(32.7 * scale, 36 * scale);
      this.ui.add([pushiShadow, pushi]);
      this.tweens.add({ targets: pushi, y: characterY + 7 * scale, angle: { from: -2, to: 2 }, duration: 2800, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    }

    this.addButton(this.ui, w - 68 * scale, topY, 92 * scale, 30 * scale, this.language.toUpperCase(), () => {
      this.language = this.language === "ru" ? "en" : "ru";
      Promise.resolve(this.sdk?.saveSettings?.({ language: this.language })).catch(() => {});
      this.renderMenu();
    }, 0x252b60, 0x4654a2, Math.max(9, Math.round(11 * scale)) + "px");
    this.addButton(this.ui, 68 * scale, topY, 104 * scale, 30 * scale, this.soundLabel(), () => {
      this.unlockAudio();
      this.soundFX?.toggleMute?.();
      this.renderMenu();
    }, 0x252b60, 0x4654a2, Math.max(8, Math.round(9 * scale)) + "px");

    const chapterTitle = this.add.text(centerX, h * 0.425, t("ui.chapter", this.language).toUpperCase() + " · " + t("ui.levelSelect", this.language).toUpperCase(), {
      fontFamily: "Nunito, sans-serif", fontSize: Math.max(9, Math.round(11 * scale)) + "px", fontStyle: "bold", color: "#aebcff"
    }).setOrigin(0.5);
    this.ui.add(chapterTitle);

    const chapterGap = Math.max(8, 12 * scale);
    const chapterWidth = Math.min(320, (contentWidth - chapterGap * 3) / 4);
    const chapterStart = centerX - (chapterWidth * 4 + chapterGap * 3) / 2 + chapterWidth / 2;
    CHAPTERS.forEach((chapter, index) => {
      const selected = index === this.selectedChapter;
      this.addButton(this.ui, chapterStart + index * (chapterWidth + chapterGap), h * 0.505,
        chapterWidth, Math.max(30, 42 * scale), this.chapterName(index),
        () => { this.selectedChapter = index; this.renderMenu(); },
        selected ? 0x39479f : 0x1d234c,
        selected ? 0x5669d4 : 0x343e7c,
        Math.max(8, Math.round(10 * scale)) + "px");
    });

    const chapter = CHAPTERS[this.selectedChapter];
    const levelGap = Math.max(8, 14 * scale);
    const levelWidth = Math.min(260, (contentWidth - levelGap * 4) / 5);
    const levelHeight = Phaser.Math.Clamp(h * 0.18, 70, 126);
    const levelStart = centerX - (levelWidth * 5 + levelGap * 4) / 2 + levelWidth / 2;
    const levelsInChapter = LEVELS.filter(level => level.id >= chapter.firstLevel && level.id <= chapter.lastLevel);
    levelsInChapter.forEach((level, index) => {
      const unlocked = level.id <= this.progress.unlockedLevel;
      const completed = this.progress.completedLevels.has(level.id) || Number(this.progress.stars[level.id] ?? 0) > 0;
      const bestTime = Number(this.progress.bestTimes[level.id]);
      const label = unlocked ? String(level.id).padStart(2, "0") : "🔒 " + String(level.id).padStart(2, "0");
      const card = this.addLevelCard(
        levelStart + index * (levelWidth + levelGap), h * 0.695, levelWidth, levelHeight,
        label, getLevelTranslation(level.id, this.language).title || level.title,
        this.getStars(level),
        Number.isFinite(bestTime) && bestTime > 0 ? bestTime : null,
        completed, unlocked
      );
      if (unlocked) card.zone.on("pointerdown", () => {
        if (!this.isTransitioning) this.startGame(level.id);
      });
    });

    const continueLevel = Math.max(1, Math.min(MAX_LEVELS, this.progress.unlockedLevel));
    const continueText = t("ui.continue", this.language).toUpperCase() + " · " + t("ui.chapter", this.language) + " " + Math.ceil(continueLevel / 5);
    this.addButton(this.ui, centerX, h * 0.88, Math.min(420, w * 0.38), Math.max(34, 44 * scale),
      continueText, () => this.startGame(continueLevel), 0x353f9d, 0x5364d1,
      Math.max(10, Math.round(13 * scale)) + "px");

    const footer = this.add.text(centerX, h * 0.975, ru ? "ИГРА О СВЕТЕ, ТЕНЯХ И ПАМЯТИ" : "A GAME ABOUT LIGHT, SHADOWS AND MEMORY", {
      fontFamily: "Nunito, sans-serif", fontSize: Math.max(8, Math.round(9 * scale)) + "px", fontStyle: "bold", color: "#8995c7"
    }).setOrigin(0.5);
    this.ui.add(footer);
  }

  chapterName(index) {
    const ruNames = ["ПРОБУЖДЕНИЕ", "ЭХО ПРОШЛОГО", "РАЗЛОМ ЦИКЛА", "ПОСЛЕДНИЙ ЦИКЛ"];
    const enNames = ["AWAKENING", "ECHOES", "CYCLE FRACTURE", "THE LAST CYCLE"];
    return (this.language === "ru" ? ruNames : enNames)[index];
  }

  getStars(level) {
    const stored = Number(this.progress.stars[level.id] ?? 0);
    if (stored > 0) return Phaser.Math.Clamp(Math.floor(stored), 1, 3);
    if (!this.progress.completedLevels.has(level.id)) return 0;
    const best = Number(this.progress.bestTimes[level.id]);
    if (!Number.isFinite(best) || best <= 0) return 1;
    if (best <= level.parTimeSec * 0.72) return 3;
    if (best <= level.parTimeSec) return 2;
    return 1;
  }

  addLevelCard(x, y, width, height, idLabel, levelName, stars, bestTime, completed, unlocked) {
    const graphics = this.add.graphics();
    const fill = !unlocked ? 0x13172e : completed ? 0x202c55 : 0x1d244b;
    graphics.fillStyle(fill, 0.98);
    graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 12);
    graphics.lineStyle(1.4, completed ? 0x8c83ff : 0x718aff, completed ? 0.78 : 0.4);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 12);
    const compactScale = Phaser.Math.Clamp(height / 108, 0.66, 1.15);
    const id = this.add.text(x, y - height * 0.29, idLabel, {
      fontFamily: "Nunito, sans-serif", fontSize: Math.max(12, Math.round(17 * compactScale)) + "px", fontStyle: "bold",
      color: unlocked ? "#e9f8ff" : "#70789e"
    }).setOrigin(0.5);
    const name = this.add.text(x, y - height * 0.075, levelName, {
      fontFamily: "Nunito, sans-serif", fontSize: Math.max(8, Math.round(9 * compactScale)) + "px", fontStyle: "bold",
      color: unlocked ? "#b9caff" : "#666e91", align: "center",
      wordWrap: { width: width - 12 }, maxLines: 2
    }).setOrigin(0.5);
    const starText = this.add.text(x, y + height * 0.17, stars ? "★".repeat(stars) + "☆".repeat(3 - stars) : "☆☆☆", {
      fontFamily: "Nunito, sans-serif", fontSize: Math.max(11, Math.round(15 * compactScale)) + "px", color: stars ? "#ffd98a" : "#555d83"
    }).setOrigin(0.5);
    const timeText = this.add.text(x, y + height * 0.35, bestTime ? bestTime.toFixed(1) + "s" : (unlocked ? "—" : "LOCKED"), {
      fontFamily: "Nunito, sans-serif", fontSize: Math.max(8, Math.round(9 * compactScale)) + "px", fontStyle: "bold", color: "#7f91c7"
    }).setOrigin(0.5);
    const zone = this.add.zone(x, y, width, height).setInteractive({ useHandCursor: unlocked });
    if (unlocked) {
      zone.on("pointerover", () => graphics.setAlpha(1).setBlendMode(Phaser.BlendModes.ADD));
      zone.on("pointerout", () => graphics.setAlpha(1).setBlendMode(Phaser.BlendModes.NORMAL));
    }
    this.ui.add([graphics, id, name, starText, timeText, zone]);
    return { zone };
  }

  addButton(container, x, y, width, height, label, action, fill = 0x303b87, hover = 0x4655ad, fontSize = "12px") {
    const graphics = this.add.graphics();
    const draw = color => {
      graphics.clear();
      graphics.fillStyle(color, 1);
      graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 10);
      graphics.lineStyle(1.2, 0x9bdfff, 0.62);
      graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 10);
    };
    draw(fill);
    const text = this.add.text(x, y, label, {
      fontFamily: "Nunito, sans-serif", fontSize, fontStyle: "bold",
      color: "#f4fbff", align: "center", wordWrap: { width: width - 12 }, maxLines: 2
    }).setOrigin(0.5);
    const zone = this.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
    zone.on("pointerover", () => { if (!this.isTransitioning) draw(hover); });
    zone.on("pointerout", () => draw(fill));
    zone.on("pointerdown", () => {
      if (this.isTransitioning) return;
      this.unlockAudio();
      action();
    });
    container.add([graphics, text, zone]);
    return { graphics, text, zone };
  }

  soundLabel() {
    const muted = this.soundFX?.isMuted?.() ?? false;
    return (this.language === "ru" ? "ЗВУК " : "SOUND ") + (muted ? "OFF" : "ON");
  }

  unlockAudio() {
    try {
      const result = this.soundFX?.unlock?.();
      if (result?.catch) result.catch(error => console.warn("[LOOP] Audio unlock failed:", error));
    } catch (error) {
      console.warn("[LOOP] Audio unlock failed:", error);
    }
  }

  startGame(levelId) {
    if (this.isTransitioning) return;
    const safeLevel = Phaser.Math.Clamp(Math.floor(Number(levelId) || 1), 1, MAX_LEVELS);
    if (safeLevel > this.progress.unlockedLevel) return;
    this.isTransitioning = true;
    this.registry.set("requestedLevelId", safeLevel);
    this.sdk?.gameplayStart?.();
    this.cameras.main.fadeOut(420, 7, 7, 20);
    this.cameras.main.once("camerafadeoutcomplete", () => {
      this.scene.start("GameScene", { levelIndex: safeLevel - 1, language: this.language });
    });
  }
}
