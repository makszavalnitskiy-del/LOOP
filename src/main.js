import { BootScene } from "./scenes/BootScene.js";
import { MenuScene } from "./scenes/MenuScene.js";
import { AwakeningScene } from "./scenes/AwakeningScene.js";
import { GameScene } from "./scenes/GameScene.js";
import { YandexSDK } from "./platform/YandexSDK.js";
import { SoundFX } from "./audio/SoundFX.js";

const GAME_WIDTH = 960;
const GAME_HEIGHT = 600;
const loadingScreen = document.getElementById("loading-screen");
const loadingProgress = document.getElementById("loading-progress");
const loadingLabel = document.getElementById("loading-label");

function updateLoadingProgress(value) {
  if (loadingProgress) loadingProgress.style.width = `${Math.max(0, Math.min(1, value)) * 100}%`;
}
function setLoadingLabel(value) {
  if (loadingLabel) loadingLabel.textContent = value;
}
function waitForFonts() {
  if (!document.fonts?.ready) return Promise.resolve();
  // Load both alphabet subsets before Phaser measures the first canvas text.
  return Promise.all([
    document.fonts.load('900 16px "Nunito Variable"', "LOOP Арзон"),
    document.fonts.load('700 14px "Nunito Variable"', "Light Свет"),
    document.fonts.ready
  ]).catch(error => console.warn("[LOOP] Font loading failed; using fallback fonts.", error));
}

function createGame(soundFX) {
  if (typeof Phaser === "undefined") {
    setLoadingLabel("ОШИБКА ЗАГРУЗКИ PHASER");
    throw new Error("Phaser 3.80.1 не был загружен.");
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#09091b",
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
      expandParent: true
    },
    render: {
      antialias: true,
      pixelArt: false,
      roundPixels: false,
      powerPreference: "high-performance",
      clearBeforeRender: true
    },
    input: { activePointers: 3, smoothFactor: 0 },
    physics: {
      default: "arcade",
      arcade: { debug: false, gravity: { x: 0, y: 0 }, fps: 60, fixedStep: true }
    },
    fps: { target: 60, forceSetTimeOut: false, smoothStep: true },
    audio: { disableWebAudio: true },
    scene: [BootScene, MenuScene, AwakeningScene, GameScene]
  });

  let resizeQueued = false;
  const refreshGameViewport = () => {
    if (resizeQueued || !game.scale) return;
    resizeQueued = true;
    window.requestAnimationFrame(() => {
      resizeQueued = false;
      game.scale.refresh();
    });
  };
  if (typeof ResizeObserver !== "undefined") {
    const viewportObserver = new ResizeObserver(refreshGameViewport);
    viewportObserver.observe(document.getElementById("game-shell"));
    game.events.once("destroy", () => viewportObserver.disconnect());
  }
  window.visualViewport?.addEventListener("resize", refreshGameViewport, { passive: true });
  window.addEventListener("orientationchange", refreshGameViewport, { passive: true });
  window.addEventListener("resize", refreshGameViewport, { passive: true });
  game.events.once("destroy", () => {
    window.visualViewport?.removeEventListener("resize", refreshGameViewport);
    window.removeEventListener("orientationchange", refreshGameViewport);
    window.removeEventListener("resize", refreshGameViewport);
    YandexSDK.destroy?.();
  });
  refreshGameViewport();

  game.registry.set("YandexSDK", YandexSDK);
  game.registry.set("SoundFX", soundFX);
  game.registry.set("soundFX", soundFX);

  const pausedSceneKeys = new Set();
  const pauseActiveScenes = () => {
    for (const scene of game.scene.getScenes(true)) {
      const key = scene?.sys?.settings?.key;
      if (!key || pausedSceneKeys.has(key)) continue;
      pausedSceneKeys.add(key);
      game.scene.pause(key);
    }
  };
  const resumePlatformPausedScenes = () => {
    for (const key of pausedSceneKeys) game.scene.resume(key);
    pausedSceneKeys.clear();
  };
  YandexSDK.setAudioHandlers(
    () => soundFX.setFocusGain(0),
    () => soundFX.setFocusGain(document.hidden ? 0 : 1)
  );
  YandexSDK.setLifecycleHandlers(pauseActiveScenes, resumePlatformPausedScenes);

  game.events.once("ready", () => {
    updateLoadingProgress(1);
    setLoadingLabel("МИР ГОТОВ");
    // The platform may pause the game for its launch ad before Phaser has
    // finished booting. Re-apply the pause after the first scenes are active.
    if (YandexSDK.platformPaused) pauseActiveScenes();
  });
  window.addEventListener("error", event => {
    if (event.error) console.error("[LOOP] Runtime error:", event.error);
  });
  window.addEventListener("unhandledrejection", event => {
    console.error("[LOOP] Unhandled promise rejection:", event.reason);
  });
  return game;
}

async function boot() {
  try {
    updateLoadingProgress(0.08);
    setLoadingLabel("ЗАГРУЗКА ШРИФТОВ И ИГРОВОГО SDK...");
    const [, sdk] = await Promise.all([waitForFonts(), YandexSDK.init()]);
    updateLoadingProgress(0.55);
    setLoadingLabel("ЗАПУСК ИГРОВОГО ДВИЖКА...");
    const soundFX = new SoundFX();
    const game = createGame(soundFX);
    game.registry.set("YandexSDK", sdk);
    updateLoadingProgress(0.72);
  } catch (error) {
    console.error("[LOOP] Failed to initialize:", error);
    setLoadingLabel("НЕ УДАЛОСЬ ЗАПУСТИТЬ ИГРУ");
  }
}

boot();
