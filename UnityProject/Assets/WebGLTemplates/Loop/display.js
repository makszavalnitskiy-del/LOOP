// CSS sizes are independent of the WebGL framebuffer. Keep the vertical field of view.
export function pixels(w, h) {
  const ratio = Math.max(0.25, w / Math.max(1, h));
  const height = Math.min(1080, Math.floor(3840 / ratio));
  return [Math.max(1, Math.round(height * ratio)), Math.max(1, height)];
}
export function legacy(storage) {
  const progress = {unlocked: 1, stars: {}};
  for (const key of ["loop-progress-v1", "loop_progress_v1", "loopProgress", "loop_progress"]) {
    try {
      const data = JSON.parse(storage.getItem(key));
      if (!data) continue;
      const n = Number(data.unlockedLevel ?? data.level ?? data.currentLevel ?? data.lastUnlockedLevel ?? data);
      if (Number.isInteger(n) && n > 0) progress.unlocked = Math.max(progress.unlocked,Math.min(20,n));
      for (let i=1;i<=20;i++) {
        const stars = Number(data.stars?.[i]);
        if (Number.isInteger(stars) && stars > 0) progress.stars[i]=Math.max(progress.stars[i]||0,Math.min(stars,3));
      }
    } catch { /* Preserve existing Unity progress on restricted storage. */ }
  }
  return progress;
}
