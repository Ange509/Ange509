// Usage :
//   node render.js stills <outDir> t1 t2 ...      -> captures PNG à des instants précis
//   node render.js video <outDir> [fps] [workers]  -> segments vidéo quasi sans perte
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const page_url = 'file://' + path.join(__dirname, process.env.PAGE || 'video.html');

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('PAGE ERROR', e.message));
  await page.goto(page_url);
  await page.evaluate(() => document.fonts.ready);
  if (process.env.VO_TIMING) await page.evaluate(v => { window.VO_TIMING = v; }, JSON.parse(fs.readFileSync(process.env.VO_TIMING, 'utf8')));
  return page;
}

async function stills(outDir, times) {
  const browser = await chromium.launch();
  const page = await openPage(browser);
  for (const t of times) {
    await page.evaluate(t => window.renderAt(t), +t);
    await page.screenshot({ path: path.join(outDir, `s_${String(t).padStart(6, '0')}.png`) });
  }
  await browser.close();
}

async function worker(browser, outFile, f0, f1, fps) {
  const page = await openPage(browser);
  // pré-construit toutes les scènes déjà vues pour un état cohérent
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-pix_fmt', 'yuv444p', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let f = f0; f < f1; f++) {
    await page.evaluate(t => window.renderAt(t), f / fps);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f - f0) % 150 === 0) console.log(`${path.basename(outFile)} ${f - f0}/${f1 - f0}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await page.close();
}

async function video(outDir, fps = 30, workers = 4) {
  const browser = await chromium.launch();
  const tmp = await browser.newPage(); await tmp.goto(page_url);
  const total = await tmp.evaluate(() => window.TOTAL); await tmp.close();
  const N = Math.round(total * fps);
  const per = Math.ceil(N / workers);
  const jobs = [], list = [];
  for (let w = 0; w < workers; w++) {
    const f0 = w * per, f1 = Math.min(N, f0 + per);
    const out = path.join(outDir, `seg${w}.mp4`); list.push(`file '${out}'`);
    jobs.push(worker(browser, out, f0, f1, fps));
  }
  await Promise.all(jobs);
  fs.writeFileSync(path.join(outDir, 'segs.txt'), list.join('\n'));
  await browser.close();
  console.log('frames', N, 'duration', total);
}

const [mode, outDir, ...rest] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
if (mode === 'stills') stills(outDir, rest).catch(e => { console.error(e); process.exit(1); });
else video(outDir, +(rest[0] || 30), +(rest[1] || 4)).catch(e => { console.error(e); process.exit(1); });
