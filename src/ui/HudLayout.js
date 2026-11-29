export function getHudLayout(width) {
  const safeWidth = Math.max(320, Number(width) || 960);
  if (safeWidth < 920) {
    return {
      narrow: true,
      hintX: safeWidth / 2 - 130,
      lampX: safeWidth / 2 - 30,
      statusX: safeWidth / 2 + 80,
      statusY: 62,
      restartX: safeWidth - 270,
      menuX: safeWidth - 190,
      pauseX: safeWidth - 130,
      muteX: safeWidth - 42,
      restartVisible: false,
      menuVisible: false
    };
  }
  const compact = safeWidth < 1000;
  return {
    narrow: false,
    hintX: safeWidth / 2 - 150,
    lampX: safeWidth / 2 - 48,
    statusX: safeWidth / 2 + 74,
    statusY: 30,
    restartX: safeWidth - (compact ? 300 : 310),
    menuX: safeWidth - (compact ? 210 : 222),
    pauseX: safeWidth - (compact ? 120 : 140),
    muteX: safeWidth - (compact ? 38 : 54),
    restartVisible: true,
    menuVisible: true
  };
}

export function getPauseButtonPositions(height) {
  return Number(height) < 500
    ? [-108, -68, -28, 12, 52, 88, 124]
    : [-112, -62, -12, 34, 82, 132, 178];
}
