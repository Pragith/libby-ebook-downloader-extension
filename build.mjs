import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const files = ["background.js", "export.js", "content.js", "popup.js", "popup.html", "icon16.png", "icon48.png", "icon128.png"];

function buildTarget(name, manifest) {
  const target = path.join(root, name);
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  for (const file of files) fs.copyFileSync(path.join(root, file), path.join(target, file));
  fs.copyFileSync(path.join(root, manifest), path.join(target, "manifest.json"));
  return target;
}

const chrome = buildTarget("dist-chrome", "manifest.json");
const firefox = buildTarget("dist-firefox", "manifest.firefox.json");
console.log(`Built ${chrome}`);
console.log(`Built ${firefox}`);
