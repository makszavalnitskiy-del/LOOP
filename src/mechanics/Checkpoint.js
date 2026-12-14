export function getCheckpointPositions(level) {
  const platforms = Array.isArray(level?.platforms) ? level.platforms : [];
  return platforms.slice(1, -1)
    .filter(platform => Number.isFinite(platform.x) && Number.isFinite(platform.width) && platform.width > 0)
    .map(platform => platform.x + platform.width / 2);
}

export function resolveCheckpointX(level, requestedX) {
  const x = Number(requestedX);
  if (!Number.isFinite(x)) return null;
  return getCheckpointPositions(level).find(position => Math.abs(position - x) < 0.001) ?? null;
}

export function findReachedCheckpoint(checkpoints, playerX, grounded, activeCheckpointX = null, radius = 30) {
  const x = Number(playerX);
  const reach = Math.max(0, Number(radius) || 0);
  if (!grounded || !Number.isFinite(x) || !Array.isArray(checkpoints)) return null;
  return checkpoints.find(checkpoint =>
    checkpoint && checkpoint.activated !== true &&
    (activeCheckpointX == null || Math.abs(checkpoint.x - activeCheckpointX) > 0.001) &&
    Number.isFinite(checkpoint.x) && Math.abs(x - checkpoint.x) <= reach
  ) ?? null;
}
