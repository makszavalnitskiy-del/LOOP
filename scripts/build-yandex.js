import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const archive = path.join(root, "loop-yandex.zip");
const phaserSource = path.join(root, "node_modules", "phaser", "dist", "phaser.min.js");
const phaserTarget = path.join(root, "vendor", "phaser.min.js");
const nunitoPackage = path.join(root, "node_modules", "@fontsource-variable", "nunito");
const nunitoTarget = path.join(root, "assets", "fonts", "fontsource");
if (!fs.existsSync(path.join(nunitoTarget, "wght.css")) && fs.existsSync(path.join(nunitoPackage, "wght.css"))) {
  fs.mkdirSync(nunitoTarget, { recursive: true });
  fs.copyFileSync(path.join(nunitoPackage, "wght.css"), path.join(nunitoTarget, "wght.css"));
  fs.cpSync(path.join(nunitoPackage, "files"), path.join(nunitoTarget, "files"), { recursive: true });
}
if (!fs.existsSync(phaserTarget) && fs.existsSync(phaserSource)) {
  fs.mkdirSync(path.dirname(phaserTarget), { recursive: true });
  fs.copyFileSync(phaserSource, phaserTarget);
}
const required = [
  "index.html", "site.webmanifest", "assets/app-icon.svg", "style.css", "src",
  "assets/world/title.webp", "assets/world/valley.webp", "assets/world/stone.webp",
  "assets", "vendor/phaser.min.js", "assets/fonts/fontsource/wght.css"
];
const excluded = new Set([".git", "node_modules", "tests", "README.md", "package.json", "package-lock.json", "dist", "loop-yandex.zip"]);

function exists(relative) { return fs.existsSync(path.join(root, relative)); }

function copyTree(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (excluded.has(entry.name)) continue;
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) fs.copyFileSync(from, to);
  }
}

function inspectTree(directory) {
  let totalBytes = 0;
  const files = [];
  const visit = current => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      const relative = path.relative(directory, absolute).split(path.sep).join("/");
      if (/[\s\u0400-\u04ff]/u.test(relative)) {
        throw new Error("Archive path contains spaces or Cyrillic characters: " + relative);
      }
      if (entry.isDirectory()) visit(absolute);
      else if (entry.isFile()) {
        totalBytes += fs.statSync(absolute).size;
        files.push(relative);
      }
    }
  };
  visit(directory);
  return { totalBytes, files };
}

const missing = required.filter(item => !exists(item));
if (missing.length) {
  console.error("Yandex build stopped. Required local files are missing:");
  for (const item of missing) console.error(" - " + item);
  console.error("Run npm install to fetch the pinned Phaser 3.80.1 and Nunito 5.3.0 packages, then run npm run build:yandex again.");
  process.exitCode = 1;
} else {
  fs.rmSync(dist, { recursive: true, force: true });
  fs.rmSync(archive, { force: true });
  fs.mkdirSync(dist, { recursive: true });
  for (const item of ["index.html", "site.webmanifest", "style.css", "src", "assets", "vendor"]) {
    const source = path.join(root, item);
    const target = path.join(dist, item);
    if (fs.statSync(source).isDirectory()) copyTree(source, target);
    else fs.copyFileSync(source, target);
  }

  if (!fs.existsSync(path.join(dist, "index.html"))) throw new Error("Archive root must contain index.html.");
  const { totalBytes, files } = inspectTree(dist);
  if (totalBytes > 100 * 1024 * 1024) throw new Error("Uncompressed Yandex archive exceeds 100 MB.");
  if (!files.length || !files.includes("index.html")) throw new Error("Yandex archive is missing its root index.html.");

  // Ignore vendor bundles and SVG namespace/license URLs: they are not runtime network dependencies.
  const textFiles = files.filter(file => !file.startsWith("vendor/") && /\.(?:html|css|js|mjs|webmanifest)$/i.test(file));
  const external = new Set();
  for (const file of textFiles) {
    const content = fs.readFileSync(path.join(dist, file), "utf8");
    const urls = content.match(/https?:\/\/[A-Za-z0-9.-]+/gi) ?? [];
    for (const url of urls) if (!/^https?:\/\/yandex\.ru(?:\/|$)/i.test(url)) external.add(url);
  }
  if (external.size) throw new Error("External CDN/URL references found in build: " + [...external].join(", "));

  const zip = spawnSync("zip", ["-qr", archive, "."], { cwd: dist, encoding: "utf8" });
  if (zip.status !== 0) {
    throw new Error("Could not create ZIP archive. Install the zip utility before building.");
  }
  console.log("Yandex build created:");
  console.log(" - dist/");
  console.log(" - loop-yandex.zip");
  console.log(" - uncompressed size: " + (totalBytes / (1024 * 1024)).toFixed(2) + " MB");
  console.log(" - files: " + files.length);
}
