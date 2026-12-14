import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const arzonSvg = await readFile(new URL("../assets/characters/arzon-premium.svg", import.meta.url), "utf8");

test("Arzon premium artwork is a native layered SVG model, not a flattened raster", () => {
  assert.match(arzonSvg, /^<svg\b/);
  assert.match(arzonSvg, /<linearGradient\b/);
  assert.match(arzonSvg, /<radialGradient\b/);
  assert.match(arzonSvg, /<filter\b/);
  assert.match(arzonSvg, /id="armor"/);
  assert.match(arzonSvg, /id="face"/);
  assert.match(arzonSvg, /id="flame"/);
  assert.doesNotMatch(arzonSvg, /data:image\/(?:webp|png|jpeg);base64,/i);
  assert.doesNotMatch(arzonSvg, /<image\b/i);
});

test("Arzon model keeps the game texture's expected 128 by 192 canvas", () => {
  assert.match(arzonSvg, /width="128"\s+height="192"\s+viewBox="0 0 128 192"/);
  assert.match(arzonSvg, /id="core"/);
  assert.match(arzonSvg, /id="eye"/);
});
