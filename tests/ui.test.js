import test from "node:test";
import assert from "node:assert/strict";
import { getHudLayout, getPauseButtonPositions } from "../src/ui/HudLayout.js";

function intervals(layout, width) {
  const items = [
    { center: layout.hintX, width: 88, name: "hint" },
    { center: layout.lampX, width: 76, name: "lamp" },
    { center: layout.statusX, width: 72, name: "status" },
    ...(layout.restartVisible ? [{ center: layout.restartX, width: 76, name: "restart" }] : []),
    ...(layout.menuVisible ? [{ center: layout.menuX, width: 68, name: "menu" }] : []),
    { center: layout.pauseX, width: 76, name: "pause" },
    { center: layout.muteX, width: 72, name: "mute" }
  ].sort((a, b) => a.center - b.center);
  for (const item of items) {
    assert.ok(item.center - item.width / 2 >= 0, `${item.name} extends past the left edge at ${width}px`);
    assert.ok(item.center + item.width / 2 <= width, `${item.name} extends past the right edge at ${width}px`);
  }
  for (let index = 1; index < items.length; index++) {
    const previous = items[index - 1];
    const current = items[index];
    assert.ok(previous.center + previous.width / 2 <= current.center - current.width / 2,
      `${previous.name} overlaps ${current.name} at ${width}px`);
  }
}

test("narrow landscape HUD hides secondary buttons and keeps visible controls separated", () => {
  for (const width of [568, 667, 760, 839, 919]) {
    const layout = getHudLayout(width);
    assert.equal(layout.narrow, true);
    assert.equal(layout.restartVisible, false);
    assert.equal(layout.menuVisible, false);
    assert.equal(layout.statusY, 62);
    intervals(layout, width);
  }
});

test("compact desktop HUD keeps every control inside the viewport without overlap", () => {
  for (const width of [920, 960, 999, 1000, 1280, 1920]) {
    const layout = getHudLayout(width);
    assert.equal(layout.narrow, false);
    assert.equal(layout.restartVisible, true);
    assert.equal(layout.menuVisible, true);
    intervals(layout, width);
  }
});

test("compact pause menu buttons stay inside a 320px landscape viewport", () => {
  const height = 320;
  const panelHalf = (height - 24) / 2;
  const positions = getPauseButtonPositions(height);
  assert.equal(positions.length, 7);
  assert.ok(positions[0] - 18 > -panelHalf);
  assert.ok(positions.at(-1) + 18 < panelHalf);
  for (let index = 1; index < positions.length; index++) {
    assert.ok(positions[index] - positions[index - 1] >= 36);
  }
});
