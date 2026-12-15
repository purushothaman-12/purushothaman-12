import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG_PATH = resolve(__dirname, 'config.json');
const DATA_PATH = resolve(__dirname, 'data', 'github.json');
const CARDS_DIR = resolve(__dirname, 'cards');
const README_PATH = resolve(ROOT, 'README.md');

const FONT_REG_PATH = resolve(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_BOLD_PATH = resolve(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

const LOOP_SECONDS = 12;

// 5x7 bitmap font for the header pixel-square display
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortHash(text) {
  return createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex([r, g, b]) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex([
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]);
}

function buildAvatarShades(theme, mode) {
  // 0 = empty background square, 1..7 = 7 portrait shades flipped between light & dark
  const empty = theme.squares[0];
  if (mode === 'light') {
    // Light mode: light blush highlights (1) -> deep crimson/maroon shadows (7)
    return [
      empty,
      mixHex(theme.squares[1], theme.squares[0], 0.35),
      theme.squares[1],
      mixHex(theme.squares[1], theme.squares[2], 0.6),
      theme.squares[2],
      theme.squares[3],
      theme.squares[4],
      mixHex(theme.squares[4], '#2A0204', 0.45),
    ];
  }
  // Dark mode: deep muted shadows (1) -> bright glowing coral-red highlights (7)
  return [
    empty,
    mixHex(theme.squares[0], theme.squares[1], 0.55),
    theme.squares[1],
    mixHex(theme.squares[1], theme.squares[2], 0.55),
    theme.squares[2],
    theme.squares[3],
    theme.squares[4],
    mixHex(theme.squares[4], '#FFD0D2', 0.4),
  ];
}

function wrapText(text, maxChars) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function getIconMarkup(iconKey, color, size = 24) {
  const si = simpleIcons[iconKey];
  if (si && si.path) {
    return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}"><path d="${si.path}"/></svg>`;
  }
  // Fallback crisp line icons for icons missing from simple-icons (e.g. LinkedIn)
  if (iconKey === 'linkedin') {
    return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="4"/>
      <line x1="8" y1="11" x2="8" y2="16.5"/>
      <line x1="8" y1="7.5" x2="8.01" y2="7.5"/>
      <path d="M12 16.5v-5.5m0 2.2c0-1.5 1.1-2.4 2.4-2.4s2.1.9 2.1 2.4v3.3"/>
    </svg>`;
  }
  if (iconKey === 'email' || iconKey === 'mail') {
    return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2"/>
      <polyline points="3 7 12 13 21 7"/>
    </svg>`;
  }
  return `<svg x="0" y="0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <rect x="4" y="4" width="16" height="16" rx="3"/>
    <path d="M9 9h6v6H9z"/>
  </svg>`;
}

function buildSampleData(config) {
  const days = [];
  const rand = seeded(20261215);
  const endDate = new Date('2026-12-14T00:00:00Z');
  const totalDays = 53 * 7;
  const startDate = new Date(endDate.getTime() - (totalDays - 1) * 86400000);

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDate.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    // Craft realistic sample activity with a clear 14-day longest streak and active current streak
    let count = 0;
    if (i >= 210 && i <= 223) {
      count = 3 + Math.floor(rand() * 7);
    } else if (i >= totalDays - 6) {
      count = 2 + Math.floor(rand() * 5);
    } else if (rand() > 0.42) {
      count = 1 + Math.floor(rand() * 6);
    }
    const level =
      count === 0
        ? 'NONE'
        : count <= 2
          ? 'FIRST_QUARTILE'
          : count <= 4
            ? 'SECOND_QUARTILE'
            : count <= 6
              ? 'THIRD_QUARTILE'
              : 'FOURTH_QUARTILE';
    days.push({ date: iso, contributionCount: count, contributionLevel: level });
  }

  const weeks = [];
  for (let w = 0; w < 53; w++) {
    weeks.push(days.slice(w * 7, w * 7 + 7));
  }

  const longestDates = days.slice(210, 224).map((d) => d.date);
  return {
    isSample: true,
    username: config.username,
    stats: {
      commits: 418,
      prs: 29,
      issues: 16,
      stars: 14,
      repos: 8,
      followers: 19,
    },
    languages: [
      { name: 'TypeScript', size: 42000 },
      { name: 'JavaScript', size: 28000 },
      { name: 'Python', size: 17000 },
      { name: 'CSS', size: 8000 },
      { name: 'C', size: 5000 },
    ],
    calendar: {
      totalContributions: days.reduce((s, d) => s + d.contributionCount, 0),
      weeks,
      streaks: {
        current: {
          count: 6,
          start: days[totalDays - 6].date,
          end: days[totalDays - 1].date,
        },
        longest: {
          count: 14,
          start: longestDates[0],
          end: longestDates[longestDates.length - 1],
          dates: longestDates,
        },
      },
    },
  };
}

function levelToIndex(level, count) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    case 'NONE':
      return 0;
    default:
      if (!count) return 0;
      if (count <= 2) return 1;
      if (count <= 5) return 2;
      if (count <= 9) return 3;
      return 4;
  }
}

async function processAvatarGrid(config) {
  const imgPath = resolve(ROOT, config.avatar?.path ?? 'profile/avatar.jpg');
  const cropCfg = config.avatar?.crop ?? { top: 0.03, bottom: 0.72, left: 0.16, right: 0.84 };

  const meta = await sharp(imgPath).metadata();
  const w = meta.width;
  const h = meta.height;

  const left = Math.max(0, Math.round(w * cropCfg.left));
  const top = Math.max(0, Math.round(h * cropCfg.top));
  const extractW = Math.min(w - left, Math.round(w * (cropCfg.right - cropCfg.left)));
  const extractH = Math.min(h - top, Math.round(h * (cropCfg.bottom - cropCfg.top)));

  const { data } = await sharp(imgPath)
    .extract({ left, top, width: extractW, height: extractH })
    .resize(40, 40, { fit: 'cover' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Sample border ring (top row + left/right top-half edges) to detect plain background RGB
  const bgSamples = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const isTop = y <= 1;
      const isUpperSide = y < 24 && (x <= 1 || x >= 38);
      if (!isTop && !isUpperSide) continue;
      const idx = (y * 40 + x) * 3;
      bgSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  }

  const medianChannel = (ch) => {
    const arr = bgSamples.map((p) => p[ch]).sort((a, b) => a - b);
    return arr[Math.floor(arr.length / 2)];
  };
  const bg = [medianChannel(0), medianChannel(1), medianChannel(2)];

  const fgLuminances = [];
  const pixels = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const idx = (y * 40 + x) * 3;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const dist = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isCoolBackdrop = bg[2] - bg[0] > 8 && b - r > 10 && lum > 70;
      const isBg = dist < 36 || isCoolBackdrop;
      pixels.push({ x, y, lum, isBg });
      if (!isBg) fgLuminances.push(lum);
    }
  }

  fgLuminances.sort((a, b) => a - b);
  const lowLum = fgLuminances[Math.floor(fgLuminances.length * 0.03)] ?? 10;
  const highLum = fgLuminances[Math.floor(fgLuminances.length * 0.97)] ?? 230;
  const span = Math.max(1, highLum - lowLum);

  const grid = Array.from({ length: 40 }, () => Array(40).fill(0));
  for (const p of pixels) {
    if (p.isBg) {
      grid[p.y][p.x] = 0;
      continue;
    }
    // 0..1 where 0 = darkest, 1 = brightest
    const norm = Math.max(0, Math.min(1, (p.lum - lowLum) / span));
    // Light mode wants dark features -> shade 7, light skin -> shade 1
    // Dark mode wants bright skin -> shade 7, dark hair -> shade 1
    const lightShade = 1 + Math.round((1 - norm) * 6);
    const darkShade = 1 + Math.round(norm * 6);
    grid[p.y][p.x] = { light: lightShade, dark: darkShade };
  }
  return grid;
}

class FontEmbedder {
  constructor(regBuf, boldBuf) {
    this.regBuf = regBuf;
    this.boldBuf = boldBuf;
  }

  async cssForText(text) {
    const uniqueChars = [...new Set((' 0123456789.,:-+/>()$@#%·' + text).split(''))].join('');
    const [regSub, boldSub] = await Promise.all([
      subsetFont(this.regBuf, uniqueChars, { targetFormat: 'woff2' }),
      subsetFont(this.boldBuf, uniqueChars, { targetFormat: 'woff2' }),
    ]);
    return `
      @font-face {
        font-family: 'JetBrains Mono';
        font-style: normal;
        font-weight: 400;
        src: url(data:font/woff2;base64,${regSub.toString('base64')}) format('woff2');
      }
      @font-face {
        font-family: 'JetBrains Mono';
        font-style: normal;
        font-weight: 700;
        src: url(data:font/woff2;base64,${boldSub.toString('base64')}) format('woff2');
      }
    `;
  }
}

function makeBucketKeyframes(prefix, count, maxStartPct, holdEndPct = 86, clearEndPct = 94, kind = 'pop') {
  const rules = [];
  for (let i = 0; i < count; i++) {
    const s = Number(((i / Math.max(1, count - 1)) * maxStartPct).toFixed(2));
    const mid = Number((s + 2.2).toFixed(2));
    const end = Number((s + 4.2).toFixed(2));
    if (kind === 'drop') {
      rules.push(`
        @keyframes ${prefix}${i} {
          0%, ${s}% { opacity: 0; transform: translateY(-20px) scale(0.75); }
          ${mid}% { opacity: 1; transform: translateY(2px) scale(1.04); }
          ${end}%, ${holdEndPct}% { opacity: 1; transform: translateY(0) scale(1); }
          ${clearEndPct}%, 100% { opacity: 0; transform: translateY(10px) scale(0.5); }
        }
        .${prefix}${i} { animation: ${prefix}${i} ${LOOP_SECONDS}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      `);
    } else if (kind === 'flip') {
      rules.push(`
        @keyframes ${prefix}${i} {
          0%, ${s}% { opacity: 0; transform: scaleX(0.05) scaleY(0.9); }
          ${mid}% { opacity: 1; transform: scaleX(1.06) scaleY(1); }
          ${end}%, ${holdEndPct}% { opacity: 1; transform: scaleX(1) scaleY(1); }
          ${clearEndPct}%, 100% { opacity: 0; transform: scaleX(0.05) scaleY(0.9); }
        }
        .${prefix}${i} { animation: ${prefix}${i} ${LOOP_SECONDS}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      `);
    } else {
      rules.push(`
        @keyframes ${prefix}${i} {
          0%, ${s}% { opacity: 0; transform: scale(0.3); }
          ${mid}% { opacity: 1; transform: scale(1.12); }
          ${end}%, ${holdEndPct}% { opacity: 1; transform: scale(1); }
          ${clearEndPct}%, 100% { opacity: 0; transform: scale(0.3); }
        }
        .${prefix}${i} { animation: ${prefix}${i} ${LOOP_SECONDS}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
      `);
    }
  }
  return rules.join('\n');
}

function wrapSvg({ width, height, theme, fontCss, extraCss, body }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <style>
    ${fontCss}
    svg {
      font-family: 'JetBrains Mono', monospace;
    }
    .t { font-family: 'JetBrains Mono', monospace; fill: ${theme.text}; }
    .s { font-family: 'JetBrains Mono', monospace; fill: ${theme.secondary}; }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        opacity: 1 !important;
        transform: none !important;
        stroke-dashoffset: 0 !important;
      }
    }
  </style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function sampleBadge(theme, x, y, isSample) {
  if (!isSample) return { svg: '', text: '' };
  const label = 'Sample data';
  return {
    text: label,
    svg: `
      <g class="meta-fade">
        <rect x="${x}" y="${y}" width="88" height="22" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${x + 44}" y="${y + 14.5}" text-anchor="middle" font-size="10.5" font-weight="400" class="s">${label}</text>
      </g>
    `,
  };
}

async function renderHeaderCard(config, theme, mode, avatarGrid, fonts) {
  const W = 1280;
  const H = 420;
  const shades = buildAvatarShades(theme, mode);
  const nameUpper = (config.headerName || 'USER').toUpperCase().slice(0, 8);
  const roleText = config.role || 'Developer';
  const locText = config.location || '';
  const handleText = `@${config.username}`;
  const subtitle = locText ? `${roleText}  ·  ${locText}  ·  ${handleText}` : `${roleText}  ·  ${handleText}`;

  // 40x40 avatar squares on the left
  const sq = 7.2;
  const gap = 1.6;
  const step = sq + gap; // 8.8
  const gridPx = 40 * step - gap; // ~350.4
  const avX = 44;
  const avY = Math.round((H - gridPx) / 2);

  const avRects = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const cell = avatarGrid[y][x];
      const shadeIdx = cell === 0 ? 0 : cell[mode];
      const fill = shades[shadeIdx];
      const bucket = Math.min(27, Math.floor(((x + y) / 78) * 28));
      const rx = Number((avX + x * step).toFixed(1));
      const ry = Number((avY + y * step).toFixed(1));
      avRects.push(`<rect x="${rx}" y="${ry}" width="${sq}" height="${sq}" rx="1.6" fill="${fill}" class="p${bucket}"/>`);
    }
  }

  // Right side: 5x7 pixel font on a contribution square grid
  const letterCols = nameUpper.length * 5 + Math.max(0, nameUpper.length - 1);
  const cols = Math.max(35, letterCols + 4);
  const rows = 11;
  const startCol = Math.floor((cols - letterCols) / 2);
  const startRow = 2;

  const isNameCell = Array.from({ length: rows }, () => Array(cols).fill(false));
  for (let ci = 0; ci < nameUpper.length; ci++) {
    const glyph = FONT_5X7[nameUpper[ci]] ?? FONT_5X7[' '];
    const colBase = startCol + ci * 6;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (glyph[r][c] === '1') {
          isNameCell[startRow + r][colBase + c] = true;
        }
      }
    }
  }

  const rightX = 446;
  const rightW = W - rightX - 44; // 790
  const cellStep = Math.floor(rightW / cols);
  const cellSize = cellStep - 4;
  const gridTotalW = cols * cellStep - 4;
  const gridLeft = rightX + Math.round((rightW - gridTotalW) / 2);
  const gridTop = 58;

  const rand = seeded(90421);
  const bgRects = [];
  const nameRects = [];
  const activeColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];
  const sweepColor = mode === 'dark' ? '#FFFFFF' : theme.squares[4];
  const mutedGraphColor = theme.squares[1];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rx = gridLeft + c * cellStep;
      const ry = gridTop + r * cellStep;
      const rndLvl = rand() > 0.7 ? (rand() > 0.5 ? 2 : 1) : 0;
      const bgFill = theme.squares[rndLvl];
      if (isNameCell[r][c]) {
        const colBucket = Math.min(23, Math.floor((c / Math.max(1, cols - 1)) * 24));
        nameRects.push(
          `<rect x="${rx}" y="${ry}" width="${cellSize}" height="${cellSize}" rx="3.2" fill="${activeColor}" class="nl${colBucket}"/>`
        );
      } else {
        const b = Math.min(27, Math.floor(((c + r) / (cols + rows - 2)) * 28));
        bgRects.push(
          `<rect x="${rx}" y="${ry}" width="${cellSize}" height="${cellSize}" rx="3.2" fill="${bgFill}" class="p${b}"/>`
        );
      }
    }
  }

  // Build left-to-right name reveal + soft light sweep keyframes
  const nameKeyframes = [];
  for (let i = 0; i < 24; i++) {
    const startPct = Number((10 + (i / 23) * 16).toFixed(2));
    const litPct = Number((startPct + 3.2).toFixed(2));
    const sweepPeak = Number((30 + (i / 23) * 12).toFixed(2));
    const sweepEnd = Number((sweepPeak + 4.5).toFixed(2));
    nameKeyframes.push(`
      @keyframes nl${i} {
        0% { opacity: 0; fill: ${mutedGraphColor}; transform: scale(0.35); }
        6% { opacity: 1; fill: ${mutedGraphColor}; transform: scale(1); }
        ${startPct}% { opacity: 1; fill: ${mutedGraphColor}; transform: scale(1); }
        ${litPct}% { opacity: 1; fill: ${activeColor}; transform: scale(1.12); }
        ${(litPct + 2).toFixed(2)}% { opacity: 1; fill: ${activeColor}; transform: scale(1); }
        ${sweepPeak}% { opacity: 1; fill: ${sweepColor}; transform: scale(1.06); }
        ${sweepEnd}%, 86% { opacity: 1; fill: ${activeColor}; transform: scale(1); }
        94%, 100% { opacity: 0; fill: ${mutedGraphColor}; transform: scale(0.35); }
      }
      .nl${i} { animation: nl${i} ${LOOP_SECONDS}s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
    `);
  }

  const infoY = gridTop + rows * cellStep + 42;
  const extraCss = `
    ${makeBucketKeyframes('p', 28, 22, 86, 94, 'pop')}
    ${nameKeyframes.join('\n')}
    @keyframes txtFade {
      0%, 24% { opacity: 0; transform: translateY(6px); }
      32%, 86% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(4px); }
    }
    .txt-in { animation: txtFade ${LOOP_SECONDS}s ease-out infinite; }
  `;

  const allText = `${roleText} ${locText} ${handleText} ${subtitle}`;
  const fontCss = await fonts.cssForText(allText);

  const body = `
    <rect x="${avX - 10}" y="${avY - 10}" width="${Math.round(gridPx + 20)}" height="${Math.round(gridPx + 20)}" rx="12" fill="none" stroke="${theme.border}" stroke-width="1"/>
    ${avRects.join('\n    ')}
    ${bgRects.join('\n    ')}
    ${nameRects.join('\n    ')}
    <g class="txt-in">
      <text x="${gridLeft}" y="${infoY}" font-size="22" font-weight="700" class="t">${esc(roleText)}</text>
      <text x="${gridLeft}" y="${infoY + 34}" font-size="14.5" font-weight="400" class="s">${esc((locText ? locText + '  ·  ' : '') + handleText)}</text>
    </g>
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderAboutCard(config, theme, mode, fonts) {
  const W = 1280;
  const commits = (config.about ?? []).slice(0, 5);
  const rowH = 48;
  const H = 88 + commits.length * rowH + 16;

  const lineStartY = 92;
  const lineEndY = lineStartY + (commits.length - 1) * rowH;
  const lineLen = Math.max(10, lineEndY - lineStartY);

  const rows = commits.map((c, idx) => {
    const y = lineStartY + idx * rowH;
    const hash = shortHash(`${c.message}|${c.date}|${idx}`);
    const isHead = idx === 0;
    const msgX = isHead ? 286 : 162;
    const bucket = idx * 4;
    const nodeColor = isHead ? theme.squares[4] : theme.squares[3];
    const headPill = isHead
      ? `<rect x="160" y="${y - 14}" width="116" height="22" rx="6" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1"/>
         <text x="218" y="${y + 1}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${theme.squares[4]}">(HEAD -&gt; main)</text>`
      : '';

    return `
      <g class="ab${bucket}">
        <rect x="64" y="${y - 7}" width="14" height="14" rx="3" fill="${nodeColor}" stroke="${theme.card}" stroke-width="2"/>
        <text x="92" y="${y + 4}" font-size="13.5" font-weight="700" fill="${theme.squares[mode === 'dark' ? 4 : 3]}">${hash}</text>
        ${headPill}
        <text x="${msgX}" y="${y + 4}" font-size="14.5" font-weight="400" class="t">${esc(c.message)}</text>
        <text x="${W - 44}" y="${y + 4}" text-anchor="end" font-size="13" font-weight="400" class="s">${esc(c.date)}</text>
      </g>
    `;
  });

  const extraCss = `
    ${makeBucketKeyframes('ab', 18, 22, 86, 94, 'pop')}
    @keyframes branchDraw {
      0%, 2% { stroke-dashoffset: ${lineLen}; opacity: 0.3; }
      24%, 86% { stroke-dashoffset: 0; opacity: 1; }
      94%, 100% { stroke-dashoffset: ${lineLen}; opacity: 0; }
    }
    .branch-line {
      stroke-dasharray: ${lineLen};
      animation: branchDraw ${LOOP_SECONDS}s ease-in-out infinite;
    }
  `;

  const allText =
    'ABOUT git log --graph (HEAD -> main) ' +
    commits.map((c, idx) => `${shortHash(`${c.message}|${c.date}|${idx}`)} ${c.message} ${c.date}`).join(' ');
  const fontCss = await fonts.cssForText(allText);

  const body = `
    <rect x="36" y="28" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
    <text x="60" y="40" font-size="14" font-weight="700" class="t">ABOUT</text>
    <text x="122" y="40" font-size="13" font-weight="400" class="s">git log --graph --oneline</text>
    <line x1="71" y1="${lineStartY}" x2="71" y2="${lineEndY}" stroke="${theme.squares[2]}" stroke-width="3" stroke-linecap="round" class="branch-line"/>
    ${rows.join('\n')}
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderStackCard(config, theme, mode, fonts) {
  const W = 1280;
  const tools = (config.stack ?? []).slice(0, 16);
  const cols = 8;
  const rowsCount = Math.ceil(tools.length / cols);
  const tileW = 140;
  const tileH = 112;
  const gapX = 14;
  const gapY = 14;
  const startX = Math.round((W - (cols * tileW + (cols - 1) * gapX)) / 2);
  const startY = 70;
  const H = startY + rowsCount * tileH + (rowsCount - 1) * gapY + 30;

  const iconColor = mode === 'dark' ? theme.text : theme.squares[4];
  const tiles = tools.map((tool, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = startX + col * (tileW + gapX);
    const y = startY + row * (tileH + gapY);
    const iconSvg = getIconMarkup(tool.icon, iconColor, 30);

    return `
      <g class="st${i}">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
        <rect x="${x + (tileW - 48) / 2}" y="${y + 18}" width="48" height="48" rx="10" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
        <g transform="translate(${x + (tileW - 30) / 2}, ${y + 27})">
          ${iconSvg}
        </g>
        <text x="${x + tileW / 2}" y="${y + 92}" text-anchor="middle" font-size="12.5" font-weight="700" class="t">${esc(tool.name)}</text>
      </g>
    `;
  });

  const extraCss = makeBucketKeyframes('st', Math.max(1, tools.length), 24, 86, 94, 'flip');
  const allText = `STACK ${tools.length} tools ` + tools.map((t) => t.name).join(' ');
  const fontCss = await fonts.cssForText(allText);

  const body = `
    <rect x="36" y="28" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
    <text x="60" y="40" font-size="14" font-weight="700" class="t">STACK</text>
    <text x="${W - 36}" y="40" text-anchor="end" font-size="12.5" font-weight="400" class="s">${tools.length} tools</text>
    ${tiles.join('\n')}
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderStatsCard(data, theme, mode, fonts) {
  const W = 630;
  const H = 360;
  const s = data.stats;
  const items = [
    { label: 'Commits', val: s.commits ?? 0 },
    { label: 'PRs', val: s.prs ?? 0 },
    { label: 'Issues', val: s.issues ?? 0 },
    { label: 'Stars', val: s.stars ?? 0 },
    { label: 'Repos', val: s.repos ?? 0 },
  ];

  const maxBlocks = 12;
  const baseY = 304;
  const blockW = 64;
  const blockH = 14;
  const blockGap = 4;
  const stepY = blockH + blockGap;
  const colSpan = (W - 88) / items.length;

  // Log scale so small numbers still show clearly while larger numbers stack taller
  const maxLog = Math.max(
    1,
    ...items.map((it) => Math.log10(Math.max(0, it.val) + 1))
  );

  const towers = [];
  let bucketIdx = 0;

  items.forEach((it, idx) => {
    const cx = Math.round(44 + colSpan * (idx + 0.5));
    const x = Math.round(cx - blockW / 2);
    const ratio = Math.log10(Math.max(0, it.val) + 1) / maxLog;
    const blocks = it.val === 0 ? 1 : Math.max(2, Math.min(maxBlocks, Math.round(ratio * maxBlocks)));

    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * stepY;
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 4));
      const fill = it.val === 0 ? theme.squares[0] : theme.squares[shadeIdx];
      const delayBucket = Math.min(24, idx * 3 + b);
      towers.push(
        `<rect x="${x}" y="${by}" width="${blockW}" height="${blockH}" rx="3.5" fill="${fill}" class="dr${delayBucket}"/>`
      );
      bucketIdx++;
    }

    const topY = baseY - blocks * stepY - 12;
    towers.push(
      `<text x="${cx}" y="${topY}" text-anchor="middle" font-size="15" font-weight="700" class="t dr${Math.min(24, idx * 3 + blocks)}">${it.val}</text>`
    );
    towers.push(
      `<text x="${cx}" y="${baseY + 24}" text-anchor="middle" font-size="12.5" font-weight="400" class="s">${it.label}</text>`
    );
  });

  const badge = sampleBadge(theme, W - 124, 24, Boolean(data.isSample));
  const subtitle = `${s.followers ?? 0} followers`;
  const allText =
    `GITHUB STATS ${subtitle} ` +
    items.map((i) => `${i.label} ${i.val}`).join(' ') +
    ' ' +
    badge.text;
  const fontCss = await fonts.cssForText(allText);
  const extraCss = `
    ${makeBucketKeyframes('dr', 25, 24, 86, 94, 'drop')}
    @keyframes metaFade { 0%, 10% { opacity: 0; } 20%, 88% { opacity: 1; } 96%, 100% { opacity: 0; } }
    .meta-fade { animation: metaFade ${LOOP_SECONDS}s ease-out infinite; }
  `;

  const body = `
    <rect x="30" y="28" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
    <text x="54" y="40" font-size="14" font-weight="700" class="t">STATS</text>
    <text x="112" y="40" font-size="12" font-weight="400" class="s">${esc(subtitle)}</text>
    ${badge.svg}
    <line x1="36" y1="${baseY + 4}" x2="${W - 36}" y2="${baseY + 4}" stroke="${theme.border}" stroke-width="1"/>
    ${towers.join('\n    ')}
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderLanguagesCard(data, theme, mode, fonts) {
  const W = 630;
  const H = 360;
  const rawLangs = (data.languages ?? []).filter((l) => l.size > 0);
  const totalSize = Math.max(1, rawLangs.reduce((s, l) => s + l.size, 0));

  const top = rawLangs.slice(0, 4);
  const otherSize = rawLangs.slice(4).reduce((s, l) => s + l.size, 0);
  if (otherSize > 0) {
    top.push({ name: 'Other', size: otherSize });
  }

  // Allocate exactly 100 squares (largest remainder method)
  const exact = top.map((l) => (l.size / totalSize) * 100);
  const counts = exact.map((v) => Math.floor(v));
  let remainder = 100 - counts.reduce((s, c) => s + c, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - counts[i] }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder && k < order.length; k++) {
    counts[order[k].i] += 1;
  }

  const palette =
    mode === 'dark'
      ? [theme.squares[4], theme.squares[3], theme.squares[2], theme.squares[1], theme.secondary]
      : [theme.squares[3], theme.squares[4], theme.squares[2], theme.squares[1], theme.secondary];

  const langCells = [];
  top.forEach((lang, idx) => {
    for (let c = 0; c < counts[idx]; c++) {
      langCells.push(palette[idx % palette.length]);
    }
  });
  while (langCells.length < 100) langCells.push(theme.squares[0]);

  const gridX = 36;
  const gridY = 74;
  const sq = 22;
  const gap = 4;
  const step = sq + gap;

  const rects = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * step;
    const y = gridY + r * step;
    const bucket = Math.min(24, Math.floor((i / 99) * 25));
    rects.push(
      `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="4" fill="${langCells[i]}" class="lg${bucket}"/>`
    );
  }

  const legX = 326;
  const legY = 88;
  const legendItems = top.map((lang, idx) => {
    const y = legY + idx * 46;
    const pct = counts[idx];
    const color = palette[idx % palette.length];
    return `
      <g class="lg${Math.min(24, idx * 4 + 4)}">
        <rect x="${legX}" y="${y}" width="16" height="16" rx="4" fill="${color}"/>
        <text x="${legX + 26}" y="${y + 13}" font-size="13.5" font-weight="700" class="t">${esc(lang.name)}</text>
        <text x="${W - 36}" y="${y + 13}" text-anchor="end" font-size="13.5" font-weight="400" class="s">${pct}%</text>
        <rect x="${legX + 26}" y="${y + 24}" width="${W - 36 - (legX + 26)}" height="4" rx="2" fill="${theme.squares[0]}"/>
        <rect x="${legX + 26}" y="${y + 24}" width="${Math.max(4, Math.round(((W - 36 - (legX + 26)) * pct) / 100))}" height="4" rx="2" fill="${color}"/>
      </g>
    `;
  });

  const badge = sampleBadge(theme, W - 124, 24, Boolean(data.isSample));
  const allText = `LANGUAGES 10x10 grid ` + top.map((l, i) => `${l.name} ${counts[i]}%`).join(' ') + ' ' + badge.text;
  const fontCss = await fonts.cssForText(allText);
  const extraCss = `
    ${makeBucketKeyframes('lg', 25, 24, 86, 94, 'pop')}
    @keyframes metaFade { 0%, 10% { opacity: 0; } 20%, 88% { opacity: 1; } 96%, 100% { opacity: 0; } }
    .meta-fade { animation: metaFade ${LOOP_SECONDS}s ease-out infinite; }
  `;

  const body = `
    <rect x="30" y="28" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
    <text x="54" y="40" font-size="14" font-weight="700" class="t">LANGUAGES</text>
    <text x="148" y="40" font-size="12" font-weight="400" class="s">1 square = 1%</text>
    ${badge.svg}
    ${rects.join('\n    ')}
    ${legendItems.join('\n    ')}
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderStreakCard(data, theme, mode, fonts) {
  const W = 1280;
  const H = 310;
  const cal = data.calendar;
  const weeks = cal.weeks ?? [];
  const longestDates = cal.streaks?.longest?.dates ?? [];
  const longestMap = new Map(longestDates.map((d, i) => [d, i]));

  const graphX = 40;
  const graphY = 102;
  const sq = 13.5;
  const gap = 3.5;
  const step = sq + gap; // 17

  const cells = [];
  const streakHighlightColor = mode === 'dark' ? '#FFFFFF' : '#4A0508';
  const streakBaseColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];

  weeks.forEach((week, wIdx) => {
    week.forEach((day, dIdx) => {
      const x = Number((graphX + wIdx * step).toFixed(1));
      const y = Number((graphY + dIdx * step).toFixed(1));
      const lvl = levelToIndex(day.contributionLevel, day.contributionCount);
      const fill = theme.squares[lvl];
      const streakPos = longestMap.get(day.date);

      if (streakPos !== undefined) {
        const idx = Math.min(23, Math.floor((streakPos / Math.max(1, longestDates.length - 1)) * 24));
        cells.push(
          `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${streakBaseColor}" class="sk${idx}"/>`
        );
      } else {
        const b = Math.min(24, Math.floor((wIdx / Math.max(1, weeks.length - 1)) * 25));
        cells.push(
          `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${fill}" class="cal${b}"/>`
        );
      }
    });
  });

  // Keyframes for longest streak lighting up one day at a time after the graph builds
  const streakKeyframes = [];
  for (let i = 0; i < 24; i++) {
    const popPct = Number((10 + (i / 23) * 8).toFixed(2));
    const litStart = Number((28 + (i / 23) * 18).toFixed(2));
    const litPeak = Number((litStart + 2.5).toFixed(2));
    const litSettle = Number((litPeak + 3.5).toFixed(2));
    streakKeyframes.push(`
      @keyframes sk${i} {
        0%, 6% { opacity: 0; transform: scale(0.3); fill: ${theme.squares[2]}; }
        ${popPct}% { opacity: 1; transform: scale(1); fill: ${theme.squares[2]}; }
        ${litStart}% { opacity: 1; transform: scale(1); fill: ${theme.squares[2]}; }
        ${litPeak}% { opacity: 1; transform: scale(1.24); fill: ${streakHighlightColor}; }
        ${litSettle}%, 86% { opacity: 1; transform: scale(1); fill: ${streakBaseColor}; }
        94%, 100% { opacity: 0; transform: scale(0.3); fill: ${theme.squares[2]}; }
      }
      .sk${i} { animation: sk${i} ${LOOP_SECONDS}s ease-out infinite; transform-box: fill-box; transform-origin: center; }
    `);
  }

  const panelX = 964;
  const total = cal.totalContributions ?? 0;
  const cur = cal.streaks?.current ?? { count: 0, start: '-', end: '-' };
  const lng = cal.streaks?.longest ?? { count: 0, start: '-', end: '-' };

  const formatRange = (a, b) => (a && b ? `${a} → ${b}` : 'No active days');
  const firstDay = weeks[0]?.[0]?.date ?? '';
  const lastWeek = weeks[weeks.length - 1] ?? [];
  const lastDay = lastWeek[lastWeek.length - 1]?.date ?? '';

  const badge = sampleBadge(theme, 256, 24, Boolean(data.isSample));
  const allText =
    `STREAK & CALENDAR Less More Total contributions ${total} Current streak ${cur.count} days Longest streak ${lng.count} days ` +
    `${formatRange(firstDay, lastDay)} ${formatRange(cur.start, cur.end)} ${formatRange(lng.start, lng.end)} ${badge.text}`;
  const fontCss = await fonts.cssForText(allText);

  const legendY = graphY + 7 * step + 18;
  const legendSquares = theme.squares
    .map(
      (c, idx) =>
        `<rect x="${graphX + 46 + idx * 17}" y="${legendY - 10}" width="12" height="12" rx="2.5" fill="${c}"/>`
    )
    .join('\n    ');

  const extraCss = `
    ${makeBucketKeyframes('cal', 25, 22, 86, 94, 'pop')}
    ${streakKeyframes.join('\n')}
    @keyframes metaFade { 0%, 10% { opacity: 0; } 20%, 88% { opacity: 1; } 96%, 100% { opacity: 0; } }
    .meta-fade { animation: metaFade ${LOOP_SECONDS}s ease-out infinite; }
  `;

  const body = `
    <rect x="36" y="28" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
    <text x="60" y="40" font-size="14" font-weight="700" class="t">STREAK &amp; CALENDAR</text>
    ${badge.svg}
    <text x="40" y="82" font-size="12" font-weight="400" class="s">${esc(formatRange(firstDay, lastDay))}</text>
    ${cells.join('\n    ')}
    <g class="meta-fade">
      <text x="${graphX}" y="${legendY}" font-size="11" font-weight="400" class="s">Less</text>
      ${legendSquares}
      <text x="${graphX + 46 + 5 * 17 + 6}" y="${legendY}" font-size="11" font-weight="400" class="s">More</text>
    </g>
    <g class="meta-fade">
      <rect x="${panelX}" y="50" width="280" height="72" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${panelX + 18}" y="76" font-size="11.5" font-weight="400" class="s">TOTAL CONTRIBUTIONS</text>
      <text x="${panelX + 18}" y="106" font-size="24" font-weight="700" class="t">${total}</text>

      <rect x="${panelX}" y="134" width="280" height="72" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <text x="${panelX + 18}" y="158" font-size="11.5" font-weight="400" class="s">CURRENT STREAK</text>
      <text x="${panelX + 18}" y="186" font-size="21" font-weight="700" class="t">${cur.count} days</text>
      <text x="${panelX + 264}" y="186" text-anchor="end" font-size="10.5" font-weight="400" class="s">${esc(cur.start ?? '-')}</text>

      <rect x="${panelX}" y="218" width="280" height="72" rx="10" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1.2"/>
      <text x="${panelX + 18}" y="242" font-size="11.5" font-weight="700" fill="${theme.squares[mode === 'dark' ? 4 : 3]}">LONGEST STREAK</text>
      <text x="${panelX + 18}" y="270" font-size="21" font-weight="700" class="t">${lng.count} days</text>
      <text x="${panelX + 264}" y="270" text-anchor="end" font-size="10.5" font-weight="400" class="s">${esc(formatRange(lng.start, lng.end))}</text>
    </g>
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderProjectsHeadingCard(config, theme, fonts) {
  const W = 1280;
  const H = 76;
  const count = (config.projects ?? []).length;
  const fontCss = await fonts.cssForText(`PROJECTS ${count} repositories`);
  const extraCss = makeBucketKeyframes('ph', 8, 18, 86, 94, 'pop');

  const blocks = Array.from({ length: 8 }, (_, i) => {
    const shade = theme.squares[1 + (i % 4)];
    return `<rect x="${W - 36 - (8 - i) * 18}" y="30" width="12" height="12" rx="2.5" fill="${shade}" class="ph${i}"/>`;
  }).join('\n  ');

  const body = `
    <rect x="36" y="30" width="16" height="16" rx="3.5" fill="${theme.squares[3]}" class="ph0"/>
    <text x="64" y="43" font-size="15" font-weight="700" class="t">PROJECTS</text>
    <text x="158" y="43" font-size="13" font-weight="400" class="s">${count} repositories</text>
    ${blocks}
  `;
  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderProjectCard(project, index, theme, mode, fonts) {
  const W = 630;
  const H = 216;
  const lines = wrapText(project.description, 52).slice(0, 2);
  const tags = (project.tags ?? []).slice(0, 3);

  const cornerSquares = [0, 1, 2, 3].map((i) => {
    const x = W - 96 + i * 16;
    return `<rect x="${x}" y="28" width="12" height="12" rx="2.5" fill="${theme.squares[i + 1]}" class="pr${i}"/>`;
  });

  let tagX = 34;
  const tagNodes = tags.map((tag, i) => {
    const tw = Math.max(58, tag.length * 8.4 + 22);
    const node = `
      <g class="pr${Math.min(7, i + 4)}">
        <rect x="${tagX}" y="160" width="${tw}" height="26" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${tagX + tw / 2}" y="177" text-anchor="middle" font-size="11.5" font-weight="400" class="s">${esc(tag)}</text>
      </g>
    `;
    tagX += tw + 10;
    return node;
  });

  const allText = `${project.name} ${lines.join(' ')} ${project.language} ${tags.join(' ')} ->`;
  const fontCss = await fonts.cssForText(allText);
  const extraCss = `
    ${makeBucketKeyframes('pr', 8, 22, 86, 94, 'pop')}
    @keyframes prCardIn { 0%, 4% { opacity: 0; transform: translateY(6px); } 16%, 86% { opacity: 1; transform: translateY(0); } 94%, 100% { opacity: 0; transform: translateY(4px); } }
    .pr-body { animation: prCardIn ${LOOP_SECONDS}s ease-out infinite; }
  `;

  const body = `
    ${cornerSquares.join('\n    ')}
    <g class="pr-body">
      <rect x="34" y="28" width="14" height="14" rx="3" fill="${theme.squares[mode === 'dark' ? 4 : 3]}"/>
      <text x="58" y="41" font-size="18" font-weight="700" class="t">${esc(project.name)}</text>
      ${lines
        .map(
          (ln, li) =>
            `<text x="34" y="${80 + li * 23}" font-size="13.5" font-weight="400" class="s">${esc(ln)}</text>`
        )
        .join('\n      ')}
      <rect x="34" y="136" width="10" height="10" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="52" y="145" font-size="12.5" font-weight="700" class="t">${esc(project.language)}</text>
      ${tagNodes.join('\n      ')}
      <text x="${W - 34}" y="178" text-anchor="end" font-size="14" font-weight="700" fill="${theme.squares[mode === 'dark' ? 4 : 3]}">-&gt;</text>
    </g>
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderLinkCard(link, index, theme, mode, fonts) {
  const W = 305;
  const H = 96;
  const iconColor = mode === 'dark' ? theme.text : theme.squares[4];
  const iconSvg = getIconMarkup(link.icon, iconColor, 26);

  const fontCss = await fonts.cssForText(`${link.label} ${link.handle}`);
  const extraCss = `
    ${makeBucketKeyframes('lk', 6, 20, 86, 94, 'pop')}
  `;

  const handleShort =
    link.handle.length > 21 ? link.handle.slice(0, 19) + '..' : link.handle;

  const body = `
    <g class="lk${index}">
      <rect x="18" y="22" width="52" height="52" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
      <g transform="translate(31, 35)">
        ${iconSvg}
      </g>
      <text x="84" y="44" font-size="15.5" font-weight="700" class="t">${esc(link.label)}</text>
      <text x="84" y="65" font-size="11.5" font-weight="400" class="s">${esc(handleShort)}</text>
      <rect x="${W - 26}" y="20" width="8" height="8" rx="2" fill="${theme.squares[3]}"/>
    </g>
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

async function renderFooterCard(theme, mode, fonts) {
  const W = 1280;
  const H = 104;
  const barCount = 32;
  const barStartX = 296;
  const sq = 16;
  const gap = 5;
  const step = sq + gap;

  const squares = Array.from({ length: barCount }, (_, i) => {
    const x = barStartX + i * step;
    const shade = theme.squares[1 + (i % 4)];
    return `<rect x="${x}" y="44" width="${sq}" height="${sq}" rx="3.5" fill="${shade}" class="ft${i}"/>`;
  }).join('\n  ');

  const doneColor = theme.squares[mode === 'dark' ? 4 : 3];
  const allText = '$ git push origin main Everything up-to-date';
  const fontCss = await fonts.cssForText(allText);
  const extraCss = `
    ${makeBucketKeyframes('ft', barCount, 28, 86, 94, 'pop')}
    @keyframes ftDone {
      0%, 28% { opacity: 0; transform: translateX(-6px); }
      35%, 86% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(4px); }
    }
    .ft-done { animation: ftDone ${LOOP_SECONDS}s ease-out infinite; }
  `;

  const body = `
    <text x="38" y="57" font-size="14.5" font-weight="700" class="t">$ git push origin main</text>
    ${squares}
    <text x="${W - 38}" y="57" text-anchor="end" font-size="14" font-weight="700" fill="${doneColor}" class="ft-done">Everything up-to-date</text>
  `;

  return wrapSvg({ width: W, height: H, theme, fontCss, extraCss, body });
}

function buildPicture(name, alt, widthAttr) {
  return `<picture>
    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">
    <img src="profile/cards/${name}-light.svg" alt="${esc(alt)}" width="${widthAttr}">
  </picture>`;
}

function buildReadme(config) {
  const projects = config.projects ?? [];
  const links = config.links ?? [];

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const row = projects
      .slice(i, i + 2)
      .map(
        (p, offset) =>
          `<a href="${esc(p.url)}">${buildPicture(`project-${i + offset}`, `${p.name} — ${p.description}`, '49%')}</a>`
      )
      .join('\n  ');
    projectRows.push(`<p align="center">\n  ${row}\n</p>`);
  }

  const linkRow = links
    .map(
      (l, i) =>
        `<a href="${esc(l.url)}">${buildPicture(`link-${i}`, `${l.label}: ${l.handle}`, '23%')}</a>`
    )
    .join('\n  ');

  return `<p align="center">
  ${buildPicture('header', `${config.headerName} (${config.username}) — ${config.role} in ${config.location}`, '100%')}
</p>

<p align="center">
  ${buildPicture('about', `About ${config.username} as a git log graph`, '100%')}
</p>

<p align="center">
  ${buildPicture('stack', `Tech stack used by ${config.username}`, '100%')}
</p>

<p align="center">
  ${buildPicture('stats', `GitHub stats for ${config.username}`, '49%')}
  ${buildPicture('languages', `Language breakdown for ${config.username}`, '49%')}
</p>

<p align="center">
  ${buildPicture('streak', `Contribution calendar and streak for ${config.username}`, '100%')}
</p>

<p align="center">
  ${buildPicture('projects-heading', `Featured projects by ${config.username}`, '100%')}
</p>

${projectRows.join('\n\n')}

<p align="center">
  ${linkRow}
</p>

<p align="center">
  ${buildPicture('footer', `git push origin main — Everything up-to-date`, '100%')}
</p>
`;
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));

  let data;
  if (existsSync(DATA_PATH)) {
    data = JSON.parse(await readFile(DATA_PATH, 'utf8'));
    data.isSample = false;
    console.log('Loaded live GitHub data from profile/data/github.json');
  } else {
    data = buildSampleData(config);
    console.log('No profile/data/github.json found; rendering with Sample data.');
  }

  const [regBuf, boldBuf, avatarGrid] = await Promise.all([
    readFile(FONT_REG_PATH),
    readFile(FONT_BOLD_PATH),
    processAvatarGrid(config),
  ]);
  const fonts = new FontEmbedder(regBuf, boldBuf);

  await mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const mode of ['light', 'dark']) {
    const theme = config.colors[mode];
    outputs.push([`header-${mode}.svg`, await renderHeaderCard(config, theme, mode, avatarGrid, fonts)]);
    outputs.push([`about-${mode}.svg`, await renderAboutCard(config, theme, mode, fonts)]);
    outputs.push([`stack-${mode}.svg`, await renderStackCard(config, theme, mode, fonts)]);
    outputs.push([`stats-${mode}.svg`, await renderStatsCard(data, theme, mode, fonts)]);
    outputs.push([`languages-${mode}.svg`, await renderLanguagesCard(data, theme, mode, fonts)]);
    outputs.push([`streak-${mode}.svg`, await renderStreakCard(data, theme, mode, fonts)]);
    outputs.push([`projects-heading-${mode}.svg`, await renderProjectsHeadingCard(config, theme, fonts)]);

    for (let i = 0; i < (config.projects ?? []).length; i++) {
      outputs.push([`project-${i}-${mode}.svg`, await renderProjectCard(config.projects[i], i, theme, mode, fonts)]);
    }
    for (let i = 0; i < (config.links ?? []).length; i++) {
      outputs.push([`link-${i}-${mode}.svg`, await renderLinkCard(config.links[i], i, theme, mode, fonts)]);
    }
    outputs.push([`footer-${mode}.svg`, await renderFooterCard(theme, mode, fonts)]);
  }

  await Promise.all(
    outputs.map(([file, svg]) => writeFile(resolve(CARDS_DIR, file), svg, 'utf8'))
  );

  await writeFile(README_PATH, buildReadme(config), 'utf8');
  console.log(`Rendered ${outputs.length} SVG cards to profile/cards/ and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
