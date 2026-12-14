import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const pushiSvg = await readFile(new URL("../assets/characters/pushi-premium.svg", import.meta.url), "utf8");

test("Pushi uses native layered vector artwork with dimensional fur and lighting", () => {
  assert.match(pushiSvg, /^<svg\\b/);
  assert.match(pushiSvg, /<linearGradient\\b/);
  assert.match(pushiSvg, /<radialGradient\\b/);
  assert.match(pushiSvg, /<filter\\b/);
  assert.match(pushiSvg, /id="fur"/);
  assert.match(pushiSvg, /id="ear"/);
  assert.match(pushiSvg, /id="eye"/);
  assert.match(pushiSvg, /id="chest"/);
  assert.doesNotMatch(pushiSvg, /data:image\\/(?:webp|png|jpeg);base64,/i);
  assert.doesNotMatch(pushiSvg, /<image\\b/i);
});

test("Pushi artwork preserves the texture dimensions used by the game scene", () => {
  assert.match(pushiSvg, /width="112"\\s+height="123"\\s+viewBox="0 0 112 123"/);
});
