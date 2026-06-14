// Detailed capture for the ~6-min walkthrough. Drives the LIVE app and saves one
// asset per narration beat (clip_NNN.png, plus clip_015.* motion).
// Usage: node capture2.mjs <baseUrl> <loopRunId> <novaId> <atlasId>
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL = (process.argv[2] || 'http://localhost:8787').replace(/\/$/, '');
const LOOP_RUN = process.argv[3];
const NOVA = process.argv[4];
const ATLAS = process.argv[5];
const OUT = path.join(import.meta.dirname, 'clips');
fs.mkdirSync(OUT, { recursive: true });
const VID = path.join(import.meta.dirname, 'vid');
fs.mkdirSync(VID, { recursive: true });

const api = async (p, method = 'GET', body) =>
  (await fetch(`${URL}/api${p}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json();

const workflows = await api('/workflows');
const devwf = workflows.find((w) => w.name === 'Dev Pipeline') || workflows[0];
const shot = async (page, id, full = false) => {
  await page.screenshot({ path: path.join(OUT, `clip_${String(id).padStart(3, '0')}.png`), fullPage: full });
  console.log('shot', id);
};
const settle = (page, ms = 2600) => page.waitForTimeout(ms);
const go = async (page, route) => {
  try { await page.goto(`${URL}${route}`, { waitUntil: 'networkidle', timeout: 30000 }); }
  catch { await page.goto(`${URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 }); }
};

const browser = await chromium.launch();

// ---------- beat 15: motion recording of a live run on the dashboard ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1680, height: 945 }, deviceScaleFactor: 1, recordVideo: { dir: VID, size: { width: 1680, height: 945 } } });
  const page = await ctx.newPage();
  await go(page, '/');
  await settle(page, 1500);
  // start a real run, then watch the dashboard update live
  const task = 'Write a Python function is_palindrome(s) that ignores case, spaces and punctuation, with a docstring and examples.';
  const { runId } = await api(`/workflows/${devwf.id}/run`, 'POST', { input: task });
  console.log('motion run:', runId);
  const deadline = Date.now() + 75000;
  while (Date.now() < deadline) {
    const run = await api(`/runs/${runId}`);
    if (run.status !== 'running') break;
    await page.waitForTimeout(2500);
  }
  await page.waitForTimeout(2500);
  // also grab a mid/post-run still as a fallback for the same beat
  await shot(page, 15);
  await ctx.close(); // finalizes the webm
  const webm = fs.readdirSync(VID).filter((f) => f.endsWith('.webm')).map((f) => path.join(VID, f)).sort()[0];
  if (webm) { fs.copyFileSync(webm, path.join(OUT, '_motion.webm')); console.log('motion webm:', webm); }
}

// ---------- stills ----------
const ctx = await browser.newContext({ viewport: { width: 1680, height: 945 }, deviceScaleFactor: 1.5 });
const page = await ctx.newPage();

// 1 dashboard
await go(page, '/'); await settle(page); await shot(page, 1);
// 2 settings
await go(page, '/settings'); await settle(page); await shot(page, 2);
// 3 agents
await go(page, '/agents'); await settle(page); await shot(page, 3);
// 4 create agent form
await go(page, '/agents/new'); await settle(page); await shot(page, 4);

// 5-11 Nova config tabs (index: identity0 tools1 channels2 schedules3 memory4 skills5 rules6 guardrails7)
const tabBeats = [ [5,0], [6,1], [7,4], [8,3], [9,5], [10,6], [11,7] ];
await go(page, `/agents/${NOVA}`); await settle(page);
for (const [beat, idx] of tabBeats) {
  try { await page.locator('.tabs .tab').nth(idx).click(); } catch (e) { console.log('tab click fail', idx); }
  await settle(page, 1500);
  await shot(page, beat);
}

// 12 run-once on Atlas
await go(page, `/agents/${ATLAS}`); await settle(page);
try {
  await page.locator('textarea').first().fill('Write a Python one-liner that returns the factorial of n using math.factorial, with a docstring.');
  await page.getByRole('button', { name: /Run once/i }).click();
  await page.waitForTimeout(16000);
} catch (e) { console.log('run-once fail', e.message); }
await shot(page, 12, true);

// 13 workflows + templates
await go(page, '/workflows'); await settle(page); await shot(page, 13);
// 14 builder
await go(page, `/workflows/${devwf.id}`); await settle(page, 3500); await shot(page, 14);

// 16-18 the loop run detail
await go(page, `/runs/${LOOP_RUN}`); await settle(page, 3000);
await page.evaluate(() => window.scrollTo(0, 0)); await settle(page, 800); await shot(page, 16);
await page.evaluate(() => window.scrollTo(0, 750)); await settle(page, 800); await shot(page, 17);
await shot(page, 18, true); // full page

// 19 messages
await go(page, '/messages'); await settle(page); await shot(page, 19);
// 20 channels (telegram exchange)
await go(page, '/channels'); await settle(page); await shot(page, 20);
// 21 dashboard again
await go(page, '/'); await settle(page); await shot(page, 21);
// 22 wrap (dashboard)
await shot(page, 22);

await browser.close();
console.log('CAPTURE DONE');
