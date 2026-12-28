// The game rotates inside the frame in portrait. Keep the short side at 1080.
export function pixels(w, h) {
  w = Math.max(1,w);
  h = Math.max(1,h);
  const scale = Math.min(1080/Math.min(w,h),3840/Math.max(w,h));
  return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}
export function insets(style,w,h) {
  const amount = (css, size) => Math.min(.25,Math.max(0,parseFloat(css)||0)/Math.max(size,1));
  return [amount(style.paddingLeft,w),amount(style.paddingRight,w),
    amount(style.paddingBottom,h),amount(style.paddingTop,h)];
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
