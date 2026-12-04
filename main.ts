// news-image-20261204: Friday 4 December 2026 world news front page.
// Node 22 standard library only. Deterministic PNG encoder + pixel drawing.
// Writes entry.png to MAKEFUN_OUTPUT_DIR or /output.

import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---------- pixel buffer ----------
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
  }
}

function strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let yy = cy - r; yy <= cy + r; yy++) {
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPx(xx, yy, c);
    }
  }
}

function fillTri(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB): void {
  const minX = Math.min(x1, x2, x3);
  const maxX = Math.max(x1, x2, x3);
  const minY = Math.min(y1, y2, y3);
  const maxY = Math.max(y1, y2, y3);
  const area = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
  if (area === 0) return;
  for (let yy = minY; yy <= maxY; yy++) {
    for (let xx = minX; xx <= maxX; xx++) {
      const w1 = ((x2 - xx) * (y3 - yy) - (x3 - xx) * (y2 - yy)) / area;
      const w2 = ((x3 - xx) * (y1 - yy) - (x1 - xx) * (y3 - yy)) / area;
      const w3 = 1 - w1 - w2;
      if (w1 >= 0 && w2 >= 0 && w3 >= 0) setPx(xx, yy, c);
    }
  }
}

function thickLine(x1: number, y1: number, x2: number, y2: number, t: number, c: RGB): void {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x1 + ((x2 - x1) * i) / steps);
    const y = Math.round(y1 + ((y2 - y1) * i) / steps);
    fillCircle(x, y, Math.max(1, Math.floor(t / 2)), c);
  }
}

// ---------- 5x7 bitmap font ----------
const FONT: Record<string, string[]> = {
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "2": [".###.", "#...#", "....#", "..##.", ".#...", "#....", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  ".": [".....", ".....", ".....", ".....", ".....", ".....", "..#.."],
  ",": [".....", ".....", ".....", ".....", "..#..", "..#..", ".#..."],
  ":": [".....", "..#..", ".....", ".....", ".....", "..#..", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "%": ["##..#", "##.#.", "...#.", "..#..", ".#...", ".#.##", "#..##"],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "..##.", "..#..", ".....", "..#.."],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT["?"];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "#") {
          fillRect(cx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCenter(cx: number, y: number, s: string, scale: number, c: RGB): void {
  drawText(Math.round(cx - textWidth(s, scale) / 2), y, s, scale, c);
}

// ---------- palette ----------
const PAPER: RGB = [247, 243, 232];
const INK: RGB = [17, 17, 17];
const WHITE: RGB = [255, 255, 255];
const RED: RGB = [185, 28, 28];
const NAVY: RGB = [27, 58, 95];
const TEAL: RGB = [13, 110, 110];
const GOLD: RGB = [180, 120, 10];
const PURPLE: RGB = [88, 44, 120];
const GREEN: RGB = [32, 110, 55];
const ORANGE: RGB = [210, 95, 20];
const GREY: RGB = [90, 90, 90];
const LIGHT: RGB = [232, 226, 210];

// ---------- icons ----------
function iconBuilding(x: number, y: number): void {
  // shopping centre block with explosion star
  fillRect(x + 8, y + 30, 84, 62, NAVY);
  fillRect(x + 8, y + 22, 84, 10, INK);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      fillRect(x + 16 + c * 20, y + 40 + r * 16, 12, 9, WHITE);
    }
  }
  fillCircle(x + 78, y + 16, 15, ORANGE);
  fillCircle(x + 78, y + 16, 9, RED);
  thickLine(x + 78, y + 16, x + 98, y - 2, 5, ORANGE);
  thickLine(x + 78, y + 16, x + 60, y - 4, 5, ORANGE);
  thickLine(x + 78, y + 16, x + 96, y + 34, 5, ORANGE);
}

function iconChip(x: number, y: number): void {
  fillRect(x + 25, y + 12, 52, 52, INK);
  fillRect(x + 35, y + 22, 32, 32, GREEN);
  drawTextCenter(x + 51, y + 32, "AI", 2, WHITE);
  for (let i = 0; i < 4; i++) {
    fillRect(x + 31 + i * 13, y + 2, 5, 10, INK);
    fillRect(x + 31 + i * 13, y + 64, 5, 10, INK);
    fillRect(x + 15, y + 18 + i * 13, 10, 5, INK);
    fillRect(x + 77, y + 18 + i * 13, 10, 5, INK);
  }
}

function iconSunWaves(x: number, y: number): void {
  fillCircle(x + 34, y + 26, 17, ORANGE);
  fillCircle(x + 34, y + 26, 11, GOLD);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    thickLine(
      x + 34 + Math.round(Math.cos(a) * 20),
      y + 26 + Math.round(Math.sin(a) * 20),
      x + 34 + Math.round(Math.cos(a) * 27),
      y + 26 + Math.round(Math.sin(a) * 27),
      4,
      ORANGE
    );
  }
  for (let r = 0; r < 3; r++) {
    for (let xx = 0; xx < 92; xx++) {
      const yy = y + 58 + r * 10 + Math.round(Math.sin((xx / 92) * Math.PI * 3 + r) * 3);
      fillRect(x + 4 + xx, yy, 3, 3, TEAL);
    }
  }
}

function iconParliament(x: number, y: number): void {
  fillTri(x + 50, y + 4, x + 14, y + 34, x + 86, y + 34, GOLD);
  fillRect(x + 10, y + 34, 80, 8, INK);
  for (let i = 0; i < 5; i++) fillRect(x + 16 + i * 15, y + 42, 7, 30, INK);
  fillRect(x + 10, y + 72, 80, 8, INK);
  fillCircle(x + 50, y + 12, 4, RED);
}

function iconHandshake(x: number, y: number): void {
  // two blocks joining: coalition
  fillRect(x + 6, y + 24, 38, 44, NAVY);
  fillRect(x + 56, y + 24, 38, 44, TEAL);
  fillRect(x + 40, y + 38, 20, 16, GOLD);
  fillTri(x + 25, y + 10, x + 8, y + 24, x + 42, y + 24, NAVY);
  fillTri(x + 75, y + 10, x + 58, y + 24, x + 92, y + 24, TEAL);
  drawTextCenter(x + 25, y + 40, "61", 2, WHITE);
  drawTextCenter(x + 75, y + 40, "61", 2, WHITE);
}

function iconMountainWave(x: number, y: number): void {
  fillTri(x + 36, y + 6, x + 6, y + 58, x + 66, y + 58, GREY);
  fillTri(x + 36, y + 6, x + 26, y + 24, x + 46, y + 24, WHITE);
  fillTri(x + 72, y + 18, x + 48, y + 58, x + 96, y + 58, GREY);
  for (let xx = 0; xx < 92; xx++) {
    const yy = y + 68 + Math.round(Math.sin((xx / 92) * Math.PI * 4) * 4);
    fillRect(x + 4 + xx, yy, 3, 5, NAVY);
  }
}

function iconPlane(x: number, y: number): void {
  fillTri(x + 90, y + 30, x + 30, y + 18, x + 30, y + 42, NAVY);
  fillTri(x + 48, y + 30, x + 30, y + 52, x + 56, y + 40, NAVY);
  fillTri(x + 48, y + 30, x + 30, y + 8, x + 56, y + 20, NAVY);
  fillRect(x + 22, y + 14, 8, 32, RED);
  for (let i = 0; i < 5; i++) fillCircle(x + 44 + i * 9, y + 30, 2, WHITE);
}

function iconChess(x: number, y: number): void {
  const s = 11;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      fillRect(x + 26 + c * s, y + 14 + r * s, s, s, (r + c) % 2 === 0 ? WHITE : INK);
    }
  }
  strokeRect(x + 26, y + 14, 44, 44, 2, INK);
  // crown piece hint
  fillRect(x + 78, y + 34, 14, 22, GOLD);
  fillTri(x + 78, y + 34, x + 85, y + 22, x + 92, y + 34, GOLD);
}

// ---------- layout ----------
fillRect(0, 0, W, H, PAPER);
strokeRect(6, 6, W - 12, H - 12, 4, INK);

// masthead
fillRect(10, 10, W - 20, 108, INK);
drawTextCenter(W / 2, 24, "FRIDAY 4 DECEMBER 2026", 5, WHITE);
drawTextCenter(W / 2, 72, "WORLD NEWS IN ONE IMAGE", 3, GOLD);
fillRect(10, 118, W - 20, 4, RED);

interface Panel {
  tag: string;
  tagColor: RGB;
  headline: string;
  lines: string[];
  icon: (x: number, y: number) => void;
}

const panels: Panel[] = [
  { tag: "UKRAINE", tagColor: RED, headline: "KYIV MOURNS", lines: ["MALL HIT DEC 3", "5 DEAD 31 HURT"], icon: iconBuilding },
  { tag: "USA CHINA TECH", tagColor: NAVY, headline: "NVIDIA GRILLING", lines: ["HUANG TO SENATE", "CHIPS TO CHINA"], icon: iconChip },
  { tag: "CLIMATE", tagColor: ORANGE, headline: "EL NINO RECORD", lines: ["WMO RECORD SINCE 1950", "PACIFIC +3.7C"], icon: iconSunWaves },
  { tag: "INDIA", tagColor: PURPLE, headline: "INDIA WOMEN VOTE", lines: ["33% SEATS BILL PASSES", "RAJYA SABHA 177-65"], icon: iconParliament },
  { tag: "ISRAEL", tagColor: TEAL, headline: "ISRAEL COALITION", lines: ["EISENKOT + BENNETT", "NETANYAHU AT RISK"], icon: iconHandshake },
  { tag: "NEPAL", tagColor: NAVY, headline: "NEPAL FLOOD DEAD", lines: ["3915 DECLARED DEAD", "TOLL NOW 5366"], icon: iconMountainWave },
];

const gridX = 18;
const gridY = 132;
const colW = 486;
const rowH = 228;
const gap = 8;

panels.forEach((p, idx) => {
  const col = idx % 2;
  const row = Math.floor(idx / 2);
  const x = gridX + col * (colW + gap);
  const y = gridY + row * (rowH + gap);
  fillRect(x, y, colW, rowH, WHITE);
  strokeRect(x, y, colW, rowH, 3, INK);
  // tag strip
  fillRect(x, y, colW, 30, p.tagColor);
  drawText(x + 12, y + 5, p.tag, 3, WHITE);
  // icon left
  p.icon(x + 14, y + 48);
  // headline right of icon
  const hx = x + 128;
  drawText(hx, y + 54, p.headline, 3, INK);
  drawText(hx, y + 92, p.lines[0], 2, INK);
  drawText(hx, y + 118, p.lines[1], 2, INK);
  fillRect(hx, y + 146, 300, 3, p.tagColor);
});

// bottom strip: Venezuela + Chess
const by = gridY + 3 * (rowH + gap) + 2;
fillRect(18, by, W - 36, 118, LIGHT);
strokeRect(18, by, W - 36, 118, 3, INK);
thickLine(W / 2, by + 6, W / 2, by + 112, 3, INK);

drawText(36, by + 12, "VENEZUELA RETURN", 3, INK);
iconPlane(30, by + 44);
drawText(150, by + 56, "GONZALEZ HOME", 3, INK);
drawText(150, by + 84, "FROM EXILE IN SPAIN", 2, INK);

drawText(W / 2 + 24, by + 12, "CHESS GENEVA", 3, INK);
iconChess(W / 2 + 18, by + 42);
drawText(W / 2 + 140, by + 56, "SINDAROV LEADS 5-3", 3, INK);
drawText(W / 2 + 140, by + 84, "GAME 9 TODAY VS GUKESH", 2, INK);

// footer
drawTextCenter(W / 2, H - 28, "4 DEC 2026 KYIV WASHINGTON GENEVA DELHI JERUSALEM KATHMANDU", 2, GREY);

// ---------- PNG encoder ----------
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
}
const idat = deflateSync(raw, { level: 9 });
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;
ihdr[9] = 2;
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", idat),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
