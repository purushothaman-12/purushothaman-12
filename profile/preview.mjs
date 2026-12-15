import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CARDS_DIR = resolve(__dirname, 'cards');
const PORT = Number(process.env.PORT || 4173);

export async function validateAllSvgs() {
  const files = (await readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg')).sort();
  if (files.length === 0) {
    throw new Error('No SVG files found in profile/cards/. Run node profile/render.mjs first.');
  }

  const results = [];
  for (const file of files) {
    const full = resolve(CARDS_DIR, file);
    const content = await readFile(full, 'utf8');

    if (!content.includes('<svg') || !content.includes('</svg>')) {
      throw new Error(`${file}: missing <svg> root`);
    }
    if (/<script\b/i.test(content)) {
      throw new Error(`${file}: contains forbidden <script> tag`);
    }
    if (/https?:\/\//i.test(content.replace('http://www.w3.org/2000/svg', ''))) {
      throw new Error(`${file}: contains external URL reference`);
    }
    if (!content.includes('data:font/woff2;base64,')) {
      throw new Error(`${file}: missing embedded base64 woff2 font`);
    }
    if (!content.includes('prefers-reduced-motion')) {
      throw new Error(`${file}: missing prefers-reduced-motion media query`);
    }

    // Parse & rasterize with sharp (librsvg) to verify valid SVG rendering
    const meta = await sharp(Buffer.from(content)).metadata();
    if (!meta.width || !meta.height) {
      throw new Error(`${file}: invalid SVG dimensions`);
    }
    results.push({ file, width: meta.width, height: meta.height, bytes: Buffer.byteLength(content) });
  }
  return results;
}

function renderHtml(mode = 'both') {
  const section = (m, title, bg, border, fg) => `
    <div class="col" style="background:${bg};border:1px solid ${border};color:${fg};">
      <div class="col-head">
        <span>${title}</span>
        <span class="meta">GitHub README width (896px)</span>
      </div>
      <div class="readme">
        <div class="row"><img src="/profile/cards/header-${m}.svg" style="width:100%" alt="Header"></div>
        <div class="row"><img src="/profile/cards/about-${m}.svg" style="width:100%" alt="About"></div>
        <div class="row"><img src="/profile/cards/stack-${m}.svg" style="width:100%" alt="Stack"></div>
        <div class="row pair">
          <img src="/profile/cards/stats-${m}.svg" style="width:49%" alt="Stats">
          <img src="/profile/cards/languages-${m}.svg" style="width:49%" alt="Languages">
        </div>
        <div class="row"><img src="/profile/cards/streak-${m}.svg" style="width:100%" alt="Streak"></div>
        <div class="row"><img src="/profile/cards/projects-heading-${m}.svg" style="width:100%" alt="Projects heading"></div>
        <div class="row pair">
          <img src="/profile/cards/project-0-${m}.svg" style="width:49%" alt="Project 0">
          <img src="/profile/cards/project-1-${m}.svg" style="width:49%" alt="Project 1">
        </div>
        <div class="row pair">
          <img src="/profile/cards/project-2-${m}.svg" style="width:49%" alt="Project 2">
          <img src="/profile/cards/project-3-${m}.svg" style="width:49%" alt="Project 3">
        </div>
        <div class="row links">
          <img src="/profile/cards/link-0-${m}.svg" style="width:23%" alt="Link 0">
          <img src="/profile/cards/link-1-${m}.svg" style="width:23%" alt="Link 1">
          <img src="/profile/cards/link-2-${m}.svg" style="width:23%" alt="Link 2">
          <img src="/profile/cards/link-3-${m}.svg" style="width:23%" alt="Link 3">
        </div>
        <div class="row"><img src="/profile/cards/footer-${m}.svg" style="width:100%" alt="Footer"></div>
      </div>
    </div>
  `;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>GitHub Profile Cards Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #0d1117;
      color: #e6edf3;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      max-width: 1840px;
      margin: 0 auto 20px;
      gap: 12px;
      flex-wrap: wrap;
    }
    .tabs { display: flex; gap: 8px; }
    .tabs button {
      background: #21262d;
      color: #e6edf3;
      border: 1px solid #30363d;
      padding: 8px 14px;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 600;
    }
    .tabs button.active { background: #E1141A; border-color: #E1141A; color: #fff; }
    .grid {
      display: grid;
      grid-template-columns: ${mode === 'both' ? 'repeat(auto-fit, minmax(560px, 1fr))' : '1fr'};
      gap: 24px;
      max-width: ${mode === 'both' ? '1840px' : '944px'};
      margin: 0 auto;
    }
    .col {
      border-radius: 12px;
      padding: 20px;
      overflow: hidden;
    }
    .col-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      font-weight: 700;
      font-size: 14px;
    }
    .meta { opacity: 0.7; font-weight: 500; font-size: 12px; }
    .readme { max-width: 896px; margin: 0 auto; }
    .row { margin-bottom: 12px; text-align: center; }
    .row.pair, .row.links { display: flex; justify-content: space-between; align-items: center; }
    img { display: block; height: auto; }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>purushothaman-12</strong> — Profile README SVG Preview</div>
    <div class="tabs">
      <button onclick="setMode('both')" class="${mode === 'both' ? 'active' : ''}">Side-by-Side</button>
      <button onclick="setMode('dark')" class="${mode === 'dark' ? 'active' : ''}">Dark Mode</button>
      <button onclick="setMode('light')" class="${mode === 'light' ? 'active' : ''}">Light Mode</button>
    </div>
  </div>
  <div class="grid">
    ${mode === 'dark' ? '' : section('light', 'GitHub Light Mode', '#ffffff', '#d0d7de', '#1f2328')}
    ${mode === 'light' ? '' : section('dark', 'GitHub Dark Mode', '#0d1117', '#30363d', '#e6edf3')}
  </div>
  <script>
    function setMode(m) { location.search = '?mode=' + m; }
  </script>
</body>
</html>`;
}

async function start() {
  const results = await validateAllSvgs();
  console.log(`Validated ${results.length} SVG cards successfully.`);

  if (process.argv.includes('--validate-only')) {
    for (const r of results) {
      console.log(`  OK ${r.file} (${r.width}x${r.height}, ${(r.bytes / 1024).toFixed(1)} KB)`);
    }
    return;
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (url.pathname === '/') {
      const mode = url.searchParams.get('mode') || 'both';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtml(['light', 'dark', 'both'].includes(mode) ? mode : 'both'));
      return;
    }

    if (url.pathname.startsWith('/profile/cards/') && extname(url.pathname) === '.svg') {
      const safeName = url.pathname.replace('/profile/cards/', '').replace(/[^a-zA-Z0-9._-]/g, '');
      try {
        const svg = await readFile(resolve(CARDS_DIR, safeName), 'utf8');
        res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
        res.end(svg);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Preview server running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
