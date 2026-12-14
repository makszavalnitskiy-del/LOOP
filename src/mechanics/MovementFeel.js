export const JUMP_RELEASE_THRESHOLD = -140;
export const JUMP_RELEASE_MULTIPLIER = 0.52;

export function getJumpReleaseVelocity(verticalVelocity, alreadyCut = false) {
  const velocityY = Number(verticalVelocity);
  if (!Number.isFinite(velocityY) || alreadyCut || velocityY >= JUMP_RELEASE_THRESHOLD) {
    return { velocityY: Number.isFinite(velocityY) ? velocityY : 0, cut: false };
  }
  return {
    velocityY: velocityY * JUMP_RELEASE_MULTIPLIER,
    cut: true
  };
}
