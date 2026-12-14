export function getCompanionMotion(time, moving) {
  const safeTime = Number.isFinite(Number(time)) ? Number(time) : 0;
  const phase = safeTime / 105;
  const stride = moving ? Math.sin(phase) : 0;
  const landingCompression = moving && Math.cos(phase) > 0.82 ? 0.055 : 0;
  return {
    hop: moving ? Math.max(0, Math.sin(phase)) * 4.5 : Math.sin(safeTime / 420) * 0.7,
    tilt: moving ? stride * 2.4 : Math.sin(safeTime / 600) * 0.5,
    scaleX: 1 + landingCompression,
    scaleY: 1 - landingCompression * 0.72,
    pawStride: moving ? Math.sin(safeTime / 78) : 0
  };
}
