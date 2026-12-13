import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const from = fileURLToPath(new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url));
const to = fileURLToPath(new URL('../apps/client/public/accessories/wasm/', import.meta.url));
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from)) copyFileSync(`${from}/${file}`, `${to}/${file}`);
