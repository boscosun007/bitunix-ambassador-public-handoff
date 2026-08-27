import { createRequire } from "node:module";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const communities = [
  ["telegram-latam.svg", "https://t.me/+R-xUrC9Pi5pkODY1"],
  ["telegram-philippines.svg", "https://t.me/+mTSUdOH-M9QxNTdl"],
  ["telegram-thailand.svg", "https://t.me/+wkrkXOrZgzQ2YWVl"],
  ["telegram-india.svg", "https://t.me/+hJthuhINHJdiOWU1"],
];

const qrCodeCandidates = [
  "/opt/homebrew/lib/node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode/index.js",
  "/usr/local/lib/node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode/index.js",
];
const errorLevelCandidates = [
  "/opt/homebrew/lib/node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js",
  "/usr/local/lib/node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js",
];

const qrCodePath = qrCodeCandidates.find(existsSync);
const errorLevelPath = errorLevelCandidates.find(existsSync);
if (!qrCodePath || !errorLevelPath) {
  throw new Error("Unable to find the QR encoder bundled with the local npm installation.");
}

const QRCode = require(qrCodePath);
const QRErrorCorrectLevel = require(errorLevelPath);
const outputDirectory = join(process.cwd(), "public/assets/community");
mkdirSync(outputDirectory, { recursive: true });

for (const [fileName, url] of communities) {
  const qrCode = new QRCode(-1, QRErrorCorrectLevel.M);
  qrCode.addData(url);
  qrCode.make();

  // Keep a compact two-module quiet zone. The QR remains isolated from the
  // surrounding card while using substantially more of the visible frame.
  const quietZone = 2;
  const moduleCount = qrCode.getModuleCount();
  const size = moduleCount + quietZone * 2;
  const path = [];

  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      if (qrCode.isDark(row, column)) {
        path.push(`M${column + quietZone} ${row + quietZone}h1v1h-1z`);
      }
    }
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="Telegram QR code">`,
    `<rect width="${size}" height="${size}" fill="#fff"/>`,
    `<path d="${path.join("")}" fill="#050806"/>`,
    "</svg>",
  ].join("");

  writeFileSync(join(outputDirectory, fileName), svg);
  console.log(`Generated ${fileName}`);
}
