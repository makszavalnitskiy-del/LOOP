export const PUSHI_ANCHOR_DURATION_MS = 5200;
export const PUSHI_ANCHOR_COOLDOWN_MS = 6500;

export function anchorShadowBridge(bridge, now, duration = PUSHI_ANCHOR_DURATION_MS) {
  if (!bridge || bridge.fixed || !bridge.active || !bridge.shadow?.active) return false;
  bridge.companionShadow = bridge.shadow;
  bridge.companionAnchorUntil = now + duration;
  return true;
}

export function resolveBridgeShadow(bridge, now, liveShadow) {
  if (bridge?.fixed && bridge.fixedShadow) return bridge.fixedShadow;
  if (bridge?.companionShadow && Number(bridge.companionAnchorUntil) > now) {
    return bridge.companionShadow;
  }
  if (bridge) {
    bridge.companionShadow = null;
    bridge.companionAnchorUntil = 0;
  }
  return liveShadow;
}

export function shouldShowPushiRescue(levelId, progress = {}) {
  return Number(levelId) === 10 && !Boolean(progress?.pushiDiscovered);
}
