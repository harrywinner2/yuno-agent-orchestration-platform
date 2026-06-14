// Drives the LIVE Yuno app with headless Chromium and saves one screenshot per
// narration beat (clip_001.png ...), matched by id to demo/audio/manifest.json.
// Usage: node capture.mjs <baseUrl>
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL = (process.argv[2] || process.env.URL || 'http://localhost:8787').replace(/\/$/, '');
const OUT = path.join(import.meta.dirname, 'clips');
fs.mkdirSync(OUT, { recursive: true });

const api = async (p) => (await fetch(`${URL}/api${p}`)).json();

const agents = await api('/agents');
const workflows = await api('/workflows');
const runs = await api('/runs');
const atlas = agents.find((a) => a.name === 'Atlas') || agents[0];
const devwf = workflows.find((w) => w.name === 'Dev Pipeline') || workflows[0];
const lastRun = runs.find((r) => r.status === 'done') || runs[0];

console.log('atlas:', atlas?.id, 'wf:', devwf?.id, 'run:', lastRun?.id);

// beat id -> route (mirrors demo/script.md ordering)
const beats = [
  { id: 1, route: '/' },
  { id: 2, route: '/agents' },
  { id: 3, route: `/agents/${atlas?.id}` },
  { id: 4, route: `/workflows/${devwf?.id}` },
  { id: 5, route: `/workflows/${devwf?.id}` },
  { id: 6, route: `/runs/${lastRun?.id}` },
  { id: 7, route: `/runs/${lastRun?.id}`, full: true },
  { id: 8, route: '/channels' },
  { id: 9, route: '/messages' },
  { id: 10, route: '/' },
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1680, height: 945 }, deviceScaleFactor: 1.5 });
const page = await ctx.newPage();

for (const b of beats) {
  const url = `${URL}${b.route}`;
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
  } catch {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  }
  await page.waitForTimeout(2800); // let data + animations settle
  const file = path.join(OUT, `clip_${String(b.id).padStart(3, '0')}.png`);
  await page.screenshot({ path: file, fullPage: !!b.full });
  console.log('shot', b.id, b.route, '->', path.basename(file));
}

await browser.close();
console.log('done');
