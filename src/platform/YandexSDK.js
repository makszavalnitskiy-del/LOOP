const STORAGE_KEY = "loop-progress-v1";
const LEADERBOARD_NAME = "loop_total_time";
const INTERSTITIAL_COOLDOWN_MS = 90_000;

function getStorage() {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {}
  return null;
}

function parseJSON(value, fallback) {
  try { return value ? JSON.parse(value) : fallback; } catch { return fallback; }
}

function clone(value) {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export function withTimeout(value, timeoutMs, message = "Request timed out") {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), Math.max(1, Number(timeoutMs) || 1));
  });
  return Promise.race([Promise.resolve(value), timeout]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

export function mergeNumericMapsMax(...maps) {
  const merged = {};
  for (const map of maps) {
    if (!map || typeof map !== "object" || Array.isArray(map)) continue;
    for (const [key, rawValue] of Object.entries(map)) {
      const value = Number(rawValue);
      if (!Number.isFinite(value) || value < 0) continue;
      merged[key] = Math.max(Number(merged[key]) || 0, value);
    }
  }
  return merged;
}

export function mergeProgress(localData = {}, cloudData = {}) {
  const local = localData && typeof localData === "object" ? localData : {};
  const cloud = cloudData && typeof cloudData === "object" ? cloudData : {};
  const levelIds = record => [record.completedLevels, record.completedLevelsList]
    .filter(Array.isArray).flat().map(Number).filter(n => Number.isInteger(n) && n > 0);
  const completed = new Set([...levelIds(local), ...levelIds(cloud)]);
  const stars = { ...(cloud.stars ?? {}), ...(local.stars ?? {}) };
  for (const [level, value] of Object.entries(cloud.stars ?? {})) {
    stars[level] = Math.max(Number(local.stars?.[level] ?? 0), Number(value ?? 0));
  }
  for (const [level, value] of Object.entries(local.stars ?? {})) {
    stars[level] = Math.max(Number(value ?? 0), Number(cloud.stars?.[level] ?? 0));
  }
  const bestTimes = { ...(cloud.bestTimes ?? {}), ...(local.bestTimes ?? {}) };
  for (const [level, value] of Object.entries({ ...(cloud.bestTimes ?? {}), ...(local.bestTimes ?? {}) })) {
    const a = Number(local.bestTimes?.[level]);
    const b = Number(cloud.bestTimes?.[level]);
    const valid = [a, b].filter(time => Number.isFinite(time) && time > 0);
    if (valid.length) bestTimes[level] = Math.min(...valid);
    else delete bestTimes[level];
  }
  return {
    ...cloud,
    ...local,
    pushiDiscovered: Boolean(local.pushiDiscovered || cloud.pushiDiscovered),
    completedLevels: [...completed].sort((a, b) => Number(a) - Number(b)),
    stars,
    bestTimes,
    attemptsByLevel: mergeNumericMapsMax(local.attemptsByLevel, cloud.attemptsByLevel),
    totalTimeByLevel: mergeNumericMapsMax(local.totalTimeByLevel, cloud.totalTimeByLevel),
    unlockedLevel: Math.max(1, Number(local.unlockedLevel) || 1, Number(cloud.unlockedLevel) || 1),
    totalTime: Math.max(0, Number(local.totalTime ?? 0), Number(cloud.totalTime ?? 0))
  };
}

// Yandex embeds its player. The standalone build shouldn't load the SDK and
// wait for a parent window that does not exist.
export function needsPlatformScript(host) {
  if (!host || host.YaGames?.init) return false;
  if (host.YandexGamesSDKEnvironment) return true;
  return host.parent !== host && !/(^|\.)(github\.io|chatgpt\.site|localhost|127\.0\.0\.1)$/.test(host.location?.hostname ?? "");
}

function loadPlatformScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://yandex.ru/games/sdk/v2";
    script.onload = resolve;
    script.onerror = () => reject(new Error("SDK script unavailable"));
    document.head.append(script);
  });
}

export class YandexSDKManager {
  constructor() {
    this.sdk = null;
    this.player = null;
    this.leaderboards = null;
    this.initialized = false;
    this.mock = true;
    this.readyCalled = false;
    this.lastInterstitialAt = 0;
    this.interstitialPromise = null;
    this.gameplayActive = false;
    this.audioPauseHandler = null;
    this.audioResumeHandler = null;
    this.lifecyclePauseHandler = null;
    this.lifecycleResumeHandler = null;
    this.platformPaused = false;
    this.platformEventsBound = false;
    this.platformEventUnsubscribers = [];
    this.progress = {};
  }

  async init() {
    if (this.initialized) return this;
    try {
      const host = typeof window !== "undefined" ? window : null;
      if (needsPlatformScript(host)) {
        await withTimeout(loadPlatformScript(), 3500, "Yandex SDK script timed out");
      }
      if (host?.YaGames?.init) {
        this.sdk = await withTimeout(host.YaGames.init(), 4500, "Yandex Games SDK initialization timed out");
        this.mock = false;
        this.bindPlatformEvents();
        try { this.player = await withTimeout(this.sdk.getPlayer({ scopes: false }), 3000, "Yandex player initialization timed out"); } catch { this.player = null; }
        this.leaderboards = this.sdk.leaderboards ?? null;
      }
    } catch (error) {
      this.sdk = null;
      this.player = null;
      this.leaderboards = null;
      this.mock = true;
      if (typeof console !== "undefined") console.warn("[LOOP] Yandex SDK unavailable; local Mock mode enabled.", error);
    }
    this.initialized = true;
    this.requestLandscapeOrientation();
    await this.loadProgress();
    return this;
  }

  bindPlatformEvents() {
    if (this.platformEventsBound || typeof this.sdk?.on !== "function") return false;
    this.platformEventsBound = true;
    const subscribe = (eventName, handler) => {
      const unsubscribe = this.sdk.on(eventName, handler);
      if (typeof unsubscribe === "function") {
        this.platformEventUnsubscribers.push(unsubscribe);
      } else if (typeof this.sdk.off === "function") {
        this.platformEventUnsubscribers.push(() => this.sdk?.off?.(eventName, handler));
      }
    };
    subscribe("game_api_pause", () => this.pauseForPlatform());
    subscribe("game_api_resume", () => this.resumeFromPlatform());
    return true;
  }

  pauseForPlatform() {
    if (this.platformPaused) return false;
    this.platformPaused = true;
    this.audioPauseHandler?.();
    this.lifecyclePauseHandler?.();
    return true;
  }

  resumeFromPlatform() {
    if (!this.platformPaused) return false;
    this.platformPaused = false;
    this.audioResumeHandler?.();
    this.lifecycleResumeHandler?.();
    return true;
  }

  setAudioHandlers(pause, resume) {
    this.audioPauseHandler = typeof pause === "function" ? pause : null;
    this.audioResumeHandler = typeof resume === "function" ? resume : null;
    if (this.platformPaused) this.audioPauseHandler?.();
  }

  setLifecycleHandlers(pause, resume) {
    this.lifecyclePauseHandler = typeof pause === "function" ? pause : null;
    this.lifecycleResumeHandler = typeof resume === "function" ? resume : null;
    if (this.platformPaused) this.lifecyclePauseHandler?.();
  }

  destroy() {
    for (const unsubscribe of this.platformEventUnsubscribers.splice(0)) {
      try { unsubscribe(); } catch {}
    }
    this.platformEventsBound = false;
    this.audioPauseHandler = null;
    this.audioResumeHandler = null;
    this.lifecyclePauseHandler = null;
    this.lifecycleResumeHandler = null;
  }

  requestLandscapeOrientation() {
    try {
      const orientation = this.sdk?.screen?.orientation;
      const result = orientation?.set?.("landscape");
      if (result?.catch) result.catch(() => {});
    } catch {}
    const host = typeof window !== "undefined" ? window : null;
    const requestBrowserLock = () => {
      try {
        const result = host?.screen?.orientation?.lock?.("landscape");
        if (result?.catch) result.catch(() => {});
      } catch {}
    };
    requestBrowserLock();
    host?.addEventListener?.("pointerdown", requestBrowserLock, { once: true, passive: true });
    host?.addEventListener?.("keydown", requestBrowserLock, { once: true });
  }

  async ready() {
    if (this.readyCalled) return false;
    this.readyCalled = true;
    try { await this.sdk?.features?.LoadingAPI?.ready?.(); } catch (error) {
      if (typeof console !== "undefined") console.warn("[LOOP] LoadingAPI.ready failed.", error);
    }
    return true;
  }

  async gameplayStart() {
    if (this.gameplayActive) return false;
    this.gameplayActive = true;
    try { await this.sdk?.features?.GameplayAPI?.start?.(); } catch {}
    return true;
  }

  async gameplayStop() {
    if (!this.gameplayActive) return false;
    this.gameplayActive = false;
    try { await this.sdk?.features?.GameplayAPI?.stop?.(); } catch {}
    return true;
  }

  async showInterstitial(reason = "level-transition", options = {}) {
    if (this.mock || !this.sdk?.adv?.showFullscreenAdv) return false;
    if (this.interstitialPromise) return this.interstitialPromise;
    if (!options.force && Date.now() - this.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) return false;
    this.lastInterstitialAt = Date.now();
    const resumeGameplay = this.gameplayActive;
    await this.gameplayStop();
    this.pauseForPlatform();
    this.interstitialPromise = new Promise(resolve => {
      let finished = false;
      const finish = shown => {
        if (finished) return;
        finished = true;
        this.resumeFromPlatform();
        this.interstitialPromise = null;
        if (resumeGameplay && reason !== "gameplay-ended") this.gameplayStart();
        resolve(Boolean(shown));
      };
      try {
        this.sdk.adv.showFullscreenAdv({
          callbacks: {
            onOpen: () => this.pauseForPlatform(),
            onClose: () => finish(true),
            onError: () => finish(false)
          }
        });
      } catch { finish(false); }
    });
    return this.interstitialPromise;
  }

  async showRewarded(onReward) {
    if (this.mock || !this.sdk?.adv?.showRewardedVideo) {
      if (typeof onReward === "function") onReward();
      return true;
    }
    const resumeGameplay = this.gameplayActive;
    await this.gameplayStop();
    this.pauseForPlatform();
    return new Promise(resolve => {
      let rewarded = false;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        this.resumeFromPlatform();
        if (resumeGameplay) this.gameplayStart();
        resolve(rewarded);
      };
      try {
        this.sdk.adv.showRewardedVideo({
          callbacks: {
            onOpen: () => this.pauseForPlatform(),
            onRewarded: () => {
              if (rewarded) return;
              rewarded = true;
              if (typeof onReward === "function") onReward();
            },
            onClose: finish,
            onError: finish
          }
        });
      } catch { finish(); }
    });
  }

  async loadProgress() {
    const storage = getStorage();
    let local = {};
    try { local = parseJSON(storage?.getItem(STORAGE_KEY), {}); } catch {}
    let cloud = {};
    if (this.player?.getData) {
      try {
        const response = await withTimeout(this.player.getData([STORAGE_KEY], { scopes: false }), 3000, "Yandex cloud progress request timed out");
        cloud = response?.[STORAGE_KEY] ?? {};
      } catch {}
    }
    this.progress = mergeProgress(local, cloud);
    return clone(this.progress);
  }

  async saveProgress(data = {}) {
    const merged = mergeProgress(data, this.progress);
    this.progress = merged;
    try { getStorage()?.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch {}
    if (this.player?.setData) {
      try { await this.player.setData({ [STORAGE_KEY]: merged }, true); } catch {}
    }
    return clone(merged);
  }

  async loadSettings() {
    const settings = parseJSON(getStorage()?.getItem("loop-settings-v1"), {});
    return settings && typeof settings === "object" ? clone(settings) : {};
  }

  async saveSettings(settings = {}) {
    const safeSettings = settings && typeof settings === "object" ? settings : {};
    try { getStorage()?.setItem("loop-settings-v1", JSON.stringify(safeSettings)); } catch {}
    return clone(safeSettings);
  }

  async submitLeaderboardScore(totalTimeSeconds) {
    const score = Math.max(0, Math.round(Number(totalTimeSeconds) || 0));
    if (this.mock || !this.leaderboards?.setScore) return false;
    try {
      await this.leaderboards.setScore(LEADERBOARD_NAME, score);
      return true;
    } catch { return false; }
  }

  async canReview() {
    try { return Boolean(await this.sdk?.feedback?.canReview?.()); } catch { return false; }
  }

  async requestReview() {
    try {
      if (!this.sdk?.feedback?.requestReview) return false;
      await this.sdk.feedback.requestReview();
      return true;
    } catch { return false; }
  }

  getLanguage() {
    return this.sdk?.environment?.i18n?.lang ?? this.sdk?.environment?.i18n?.tld ?? null;
  }

  get isMock() {
    return this.mock;
  }
}

export const YandexSDK = new YandexSDKManager();
export default YandexSDK;
