import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const source = await loadImage(
  await readFile("public/brand/readon-power.webp"),
);
const directory = "public/icons";
await mkdir(directory, { recursive: true });

const variants = [
  ["readon-power-32.png", 32],
  ["readon-power-180.png", 180],
  ["readon-power-192.png", 192],
  ["readon-power-512.png", 512],
  ["readon-power-maskable-512.png", 512],
];

for (const [name, size] of variants) {
  const canvas = createCanvas(size, size);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, size, size);
  await writeFile(join(directory, name), canvas.toBuffer("image/png"));
}
