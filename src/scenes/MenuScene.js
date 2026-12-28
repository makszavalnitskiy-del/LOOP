import { LEVELS, CHAPTERS } from "../data/levels.js";
import { YandexSDK, mergeProgress } from "../platform/YandexSDK.js";
import { t, detectLanguage, normalizeLanguage, getLevelTranslation } from "../i18n/translations.js";

const LEGACY_PROGRESS_KEYS = ["loop_progress_v1", "loop_progress", "loopProgress"];
const numerals = ["I", "II", "III", "IV"];
const icons = {
  play: '<path fill="currentColor" stroke="none" d="M5 4Q5 1 8 3L21 11Q23 12 21 13L8 21Q5 23 5 20Z"/>',
  map: '<path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  muted: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6M22 9l-6 6"/>',
  help: '<path d="M7.5 8a4.5 4.5 0 1 1 7 3.75C12.8 13 12 13 12 15M12 19v.6" stroke-width="2.6"/>',
  star: '<path d="M12 1L15.3 8L23 9L17.4 14.5L19 22L12 18.3L5 22L6.6 14.5L1 9L8.7 8Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/>',
  close: '<path d="M5 5l14 14M5 19L19 5"/>',
  lamp: '<circle cx="12" cy="12" r="6"/><path d="M12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.5 1.5M18.5 18.5L20 20M4 20l1.5-1.5M18.5 5.5L20 4"/>'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${icons[name]}</svg>`;
const logo = `<svg class="loop-mark" viewBox="0 0 426 136" role="img" aria-label="LOOP">
  <defs><linearGradient id="moonlight" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#afecff"/></linearGradient>
  <linearGradient id="link"><stop stop-color="#7ffbff"/><stop offset=".48" stop-color="#f2ffff"/><stop offset="1" stop-color="#ac9eff"/></linearGradient></defs>
  <g fill="none" stroke-width="14">
    <path d="M15 14V118H84M330 125V20H377A33 33 0 0 1 377 86H330" stroke="url(#moonlight)"/>
    <path d="M197 68C175 36 161 17 135 17a51 51 0 1 0 0 102c26 0 40-19 62-51s36-51 62-51a51 51 0 1 1 0 102c-26 0-40-19-62-51Z" stroke="url(#link)"/>
    <path d="M173 100L220 36" stroke="#151938" stroke-width="21" opacity=".8"/>
    <path d="M166 107C179 96 186 84 197 68S216 40 228 29" stroke="#e1feff"/>
  </g>
  <path fill="#fff5c3" d="M135 51L138 65L151 68L138 71L135 85L132 71L119 68L132 65Z"/>
</svg>`;

export class MenuScene extends Phaser.Scene {
  constructor() {
    super("MenuScene");
  }

  create() {
    this.isTransitioning = false;
    this.sdk = this.registry.get("YandexSDK") ?? YandexSDK;
    this.soundFX = this.registry.get("SoundFX");
    this.soundFX?.setLevelAtmosphere?.(0);
    this.soundFX?.startAmbient?.();
    this.language = normalizeLanguage(this.sdk?.getLanguage?.() ?? detectLanguage());
    this.progress = this.readProgress();
    this.current = Math.min(LEVELS.length, Math.max(1, Math.floor(this.progress.unlockedLevel)));
    this.selectedChapter = Math.floor((this.current - 1) / 5);
    this.page = "home";
    this.root = document.getElementById("menu-screen");
    this.root.hidden = false;
    this.root.classList.remove("leaving");
    this.renderMenu();
    this.root.onclick = event => {
      const button = event.target.closest("button");
      if (!button || button.disabled || this.isTransitioning || !this.scene.isActive()) return;
      this.soundFX?.unlock?.().catch(() => {});
      const { action, chapter, level } = button.dataset;
      if (level) return this.startGame(Number(level));
      if (chapter) this.selectedChapter = Number(chapter) - 1;
      if (action === "language") {
        this.language = this.language === "ru" ? "en" : "ru";
        this.sdk?.saveSettings?.({ language: this.language });
      } else if (action === "sound") this.soundFX?.toggleMute();
      else if (action) this.page = action;
      this.renderMenu();
      if (event.detail === 0) {
        const focus = chapter ? `[data-chapter="${chapter}"]` :
          ["language", "sound"].includes(action) ? `[data-action="${action}"]` :
          this.page === "home" ? "[data-level]" : '[data-action="home"]';
        this.root.querySelector(focus)?.focus();
      }
    };
    const shortcuts = event => {
      if (event.repeat || this.isTransitioning || !this.scene.isActive()) return;
      if (event.key === "Escape" && this.page !== "home") {
        this.page = "home";
        this.renderMenu();
      } else if (event.key === "Enter" && this.page === "home" && !this.root.contains(document.activeElement)) {
        this.startGame(this.current);
      }
    };
    window.addEventListener("keydown", shortcuts);
    this.sdk?.loadSettings?.().then(settings => {
      if (settings?.language && this.scene.isActive() && !this.isTransitioning) {
        this.language = normalizeLanguage(settings.language);
        this.renderMenu();
      }
    }).catch(() => {});
    this.sdk?.ready?.();
    this.events.once("shutdown", () => {
      window.removeEventListener("keydown", shortcuts);
      this.root.onclick = null;
      this.root.hidden = true;
      this.root.replaceChildren();
    });
  }

  readProgress() {
    let progress = this.sdk?.progress ?? {};
    for (const key of LEGACY_PROGRESS_KEYS) {
      try {
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        if (saved == null) continue;
        const legacy = typeof saved === "object" ? saved : { level: Number(saved) };
        progress = mergeProgress(progress, {
          ...legacy, unlockedLevel: legacy.unlockedLevel ?? legacy.level ?? legacy.currentLevel ?? legacy.lastUnlockedLevel
        });
        break;
      } catch { /* Ignore unusable legacy data. */ }
    }
    return mergeProgress(progress);
  }

  getStars(level) {
    const stored = Number(this.progress.stars[level.id] ?? 0);
    if (stored > 0) return Math.min(3, Math.floor(stored));
    if (!this.progress.completedLevels.includes(level.id)) return 0;
    const best = Number(this.progress.bestTimes[level.id]);
    if (!Number.isFinite(best) || best <= 0) return 1;
    return best <= level.parTimeSec * 0.72 ? 3 : best <= level.parTimeSec ? 2 : 1;
  }

  renderMenu() {
    const ru = this.language === "ru";
    document.documentElement.lang = this.language;
    const muted = this.soundFX?.isMuted() ?? false;
    const sound = muted ? (ru ? "Включить звук" : "Enable sound") : (ru ? "Выключить звук" : "Mute sound");
    const help = ru ? "Как играть" : "How to play";
    const count = LEVELS.reduce((n, level) => n + this.getStars(level), 0);
    const toolbar = `<nav class="menu-tools">
      <button data-action="sound" aria-label="${sound}" title="${sound}">${icon(muted ? "muted" : "sound")}</button>
      <button data-action="language" aria-label="${ru ? "Switch to English" : "Перейти на русский"}">${this.language.toUpperCase()}</button>
      <button data-action="help" aria-label="${help}" title="${help}">${icon("help")}</button>
    </nav>`;
    const close = `<button class="menu-close" data-action="home" aria-label="${t("ui.back", this.language)}">${icon("close")}</button>`;
    const stars = `<span class="star-count">${icon("star")} ${count}<span>/ 60</span></span>`;
    this.root.dataset.page = this.page;
    if (this.page === "levels") {
      this.root.innerHTML = close + this.levelsMarkup(stars);
      return;
    }
    if (this.page === "help") {
      const rows = ru ? [
        ["Свет", "Перетащи золотой шар. Когда тень соединит оба берега, мост засветится."],
        ["Движение", "Иди кнопками внизу экрана или клавишами A и D. Для прыжка нажми ↑ или пробел."],
        ["Пуши", "С 10-го уровня нажми «Пуши» или E, чтобы удержать подвижную тень или послать Пуши к резонатору."]
      ] : [
        ["Light", "Drag the golden orb. A bridge lights up when its shadow spans the entire gap."],
        ["Movement", "Use the on-screen controls or A and D to move. Jump with ↑ or Space."],
        ["Pushi", "From level 10, press Pushi or E to hold a moving shadow or send Pushi to a resonator."]
      ];
      this.root.innerHTML = close + `<section class="guide"><h1>${help}</h1>${rows.map(([title,text]) =>
        `<div><b>${title}</b><p>${text}</p></div>`).join("")}</section>`;
      return;
    }
    const resume = this.current > 1 || this.progress.attemptsByLevel[1];
    const play = resume ? t("ui.continue", this.language) : (ru ? "Играть" : "Play");
    const chapter = numerals[Math.floor((this.current - 1) / 5)];
    const levelName = getLevelTranslation(this.current, this.language).title;
    this.root.innerHTML = `${toolbar}
      <div class="embers" aria-hidden="true">${Array.from({ length: 17 }, (_, n) =>
        `<i style="left:${(n * 47 + 4) % 97}%;bottom:${(n * 23 + 3) % 70}%;animation-delay:-${n * 1.8}s"></i>`).join("")}</div>
      <section class="title-menu">
        <div class="wordmark">${logo}
          <div class="subtitle">${ru ? "Последний цикл" : "The last cycle"}</div>
        </div>
        <div class="menu-actions">
          <button class="menu-play" data-level="${this.current}">${icon("play")}${play}</button>
          <button class="menu-levels" data-action="levels">${icon("map")}${t("ui.levelSelect", this.language)}</button>
        </div>
      </section>
      <div class="menu-progress">
        <span>${t("ui.chapter", this.language)} ${chapter}<i></i>${levelName}</span>${stars}
      </div>`;
  }

  levelsMarkup(stars) {
    const ru = this.language === "ru";
    const names = ru ? ["Пробуждение", "Эхо прошлого", "Разлом цикла", "Последний цикл"] :
      ["Awakening", "Echoes", "Cycle fracture", "The last cycle"];
    const chapter = CHAPTERS[this.selectedChapter];
    const levels = LEVELS.slice(chapter.firstLevel - 1, chapter.lastLevel);
    const tabs = names.map((name, i) => `<button data-chapter="${i + 1}" aria-pressed="${i === this.selectedChapter}">
      <small>${numerals[i]}</small>${name}</button>`).join("");
    const nodes = levels.map(level => {
      const unlocked = level.id <= this.current;
      const best = Number(this.progress.bestTimes[level.id]);
      const rating = this.getStars(level);
      const name = getLevelTranslation(level.id, this.language).title;
      const score = [0, 1, 2].map(n => `<i class="${n < rating ? "earned" : ""}">${icon("star")}</i>`).join("");
      return `<button class="stage-node" data-level="${level.id}" ${unlocked ? "" : "disabled"}
        aria-label="${level.id}. ${name} · ${unlocked ? rating + '/3' : t('ui.locked', this.language)}">
        <span class="stage-orb">${unlocked ? String(level.id).padStart(2, "0") : icon("lock")}</span>
        <strong>${unlocked ? name : level.id + " · " + name}</strong>
        <span class="rating">${unlocked ? score : ""}</span>
        <small>${best > 0 ? best.toFixed(1) + (ru ? " с" : " s") : ""}</small>
      </button>`;
    }).join("");
    return `<section class="chapters"><header><h1>${t("ui.levelSelect", this.language)}</h1>${stars}</header>
      <nav class="chapter-nav">${tabs}</nav>
      <div class="stage-path">${nodes}</div></section>`;
  }

  startGame(levelId) {
    if (this.isTransitioning || !Number.isInteger(levelId) || levelId < 1 || levelId > this.current) return;
    this.isTransitioning = true;
    this.root.classList.add("leaving");
    this.registry.set("requestedLevelId", levelId);
    this.time.delayedCall(210, () => {
      this.scene.start("GameScene", { levelIndex: levelId - 1, language: this.language });
    });
  }
}
