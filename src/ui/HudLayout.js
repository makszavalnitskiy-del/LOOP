export function getHudLayout(width) {
  const safeWidth = Math.max(320, Number(width) || 960);
  if (safeWidth < 840) {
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
    restartX: safeWidth - (compact ? 270 : 310),
    menuX: safeWidth - (compact ? 190 : 222),
    pauseX: safeWidth - (compact ? 112 : 140),
    muteX: safeWidth - (compact ? 42 : 54),
    restartVisible: true,
    menuVisible: true
  };
}
