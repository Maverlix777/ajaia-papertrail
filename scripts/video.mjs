import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { beats } from './video-narration.mjs';
import { chromeDnsArgs } from './public-dns.mjs';
import { capture, height, mux, probe, run, verifyVideo, width } from './video-media.mjs';

const scripts = dirname(fileURLToPath(import.meta.url));
const root = dirname(scripts);
const evidence = join(root, 'evidence');
const chrome = '/usr/bin/google-chrome';
const voiceDir = join(homedir(), '.local/share/ajaia-docs');
const python = process.env.PIPER_PYTHON || join(voiceDir, 'piper-venv/bin/python');
const model = process.env.PIPER_MODEL || join(voiceDir, 'en_US-lessac-medium.onnx');
const base = new URL(process.env.BASE_URL || 'https://docs.kolobovdjp.org');
// Restrict recording and its write/cleanup workflow to explicitly approved demo origins.
const approved = ['http://localhost:3487', 'http://127.0.0.1:3487', 'https://docs.kolobovdjp.org'];
if (process.env.VIDEO_ALLOW_ORIGIN) {
  const allowed = new URL(process.env.VIDEO_ALLOW_ORIGIN);
  if (allowed.protocol !== 'https:' || allowed.origin !== process.env.VIDEO_ALLOW_ORIGIN) throw new Error('VIDEO_ALLOW_ORIGIN must be an https origin without a path.');
  approved.push(allowed.origin);
}
if (base.href !== `${base.origin}/` || !approved.includes(base.origin)) {
  throw new Error('BASE_URL must be a local origin, the practice origin, or the https origin named in VIDEO_ALLOW_ORIGIN.');
}

const chromeArgs = await chromeDnsArgs(base.origin);
const suffix = randomBytes(3).toString('hex');
const original = `Harbor Light Notes · ${suffix}`;
const imported = `Harbor Briefing · ${suffix}`;
const work = await (async () => {
  await access(chrome, constants.X_OK);
  await access(python, constants.X_OK).catch(() => { throw new Error('Install local Piper or set PIPER_PYTHON; see scripts/video-README.md.'); });
  await Promise.all([access(model), access(`${model}.json`)]).catch(() => { throw new Error('Install the local English voice or set PIPER_MODEL; see scripts/video-README.md.'); });
  await run('ffmpeg', ['-version']);
  await mkdir(evidence, { recursive: true });
  return mkdtemp(join(evidence, '.video-'));
})();

const button = (page, name) => page.getByRole('button', { name, exact: true });
const title = (page) => page.getByLabel('Document title', { exact: true });
const editor = (page) => page.locator('.tiptap');
const exact = (page, text) => page.getByText(text, { exact: true });
const timing = { timeout: 8000 };

async function openDocument(page, name) {
  await button(page, name).click();
  await expect(title(page)).toHaveValue(name, timing);
}

async function refreshDocument(page, name) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(title(page).or(button(page, name)).first()).toBeVisible(timing);
  if (!(await title(page).isVisible()) || await title(page).inputValue() !== name) await openDocument(page, name);
  await expect(title(page)).toHaveValue(name, timing);
}

async function attachContext(browser) {
  const context = await browser.newContext({
    baseURL: base.origin, viewport: { width, height }, deviceScaleFactor: 1,
    acceptDownloads: true, serviceWorkers: 'block',
  });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base.origin) await route.continue();
    else await route.abort('blockedbyclient');
  });
  await context.addInitScript(({ titles }) => {
    // Actual controls and fixture contents are unmodified. Mask any unrelated document titles in the recording.
    const makeStyle = () => {
      const style = document.createElement('style');
      style.textContent = `.doc-row${titles.map((title) => `:not([aria-label="${CSS.escape(title)}"])`).join('')} .doc-row-title { filter: blur(6px); user-select: none; }`;
      document.head.append(style);
    };
    if (document.head) makeStyle();
    else document.addEventListener('DOMContentLoaded', makeStyle, { once: true });
    document.addEventListener('pointerdown', (event) => {
      const ring = document.createElement('div');
      Object.assign(ring.style, {
        position: 'fixed', zIndex: 2147483647, pointerEvents: 'none', border: '3px solid #059669',
        borderRadius: '50%', width: '20px', height: '20px', left: `${event.clientX - 10}px`, top: `${event.clientY - 10}px`,
      });
      document.body.append(ring);
      ring.animate([{ opacity: 0.9, transform: 'scale(0.75)' }, { opacity: 0, transform: 'scale(2)' }], { duration: 585 })
        .finished.finally(() => ring.remove());
    }, true);
  }, { titles: [original, imported] });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  return { context, page, cdp };
}

function trackCreated(page) {
  const ids = new Set();
  const jobs = [];
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (url.origin !== base.origin || !/^\/api\/documents(?:\/import)?\/?$/.test(url.pathname) ||
      response.request().method() !== 'POST' || !response.ok()) return;
    const job = response.json().then((data) => {
      const id = (data.document ?? data).id;
      assert(typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id), 'Creation returned no safe ID for cleanup.');
      ids.add(id);
    });
    jobs.push(job);
    void job.catch(() => {});
  });
  return {
    async check() { await Promise.all(jobs); assert.equal(ids.size, 2, 'Exactly two new documents were created.'); },
    async clean() {
      const parsed = await Promise.allSettled(jobs);
      const removed = await Promise.allSettled([...ids].map(async (id) => {
        const path = `/api/documents/${encodeURIComponent(id)}`;
        const [deleted, checked] = await page.evaluate(async (target) => {
          const options = { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000) };
          const first = await fetch(target, { ...options, method: 'DELETE' });
          const second = await fetch(target, options);
          return [first.status, second.status];
        }, path);
        assert([204, 404].includes(deleted), 'Owner failed to clean up a generated demo document.');
        assert.equal(checked, 404, 'Demo document remained after cleanup.');
      }));
      assert([...parsed, ...removed].every((item) => item.status === 'fulfilled'), 'One or more captured document IDs could not be cleaned up.');
    },
  };
}

const stageActions = (a, b, release) => {
  const alice = a.page;
  const bob = b.page;
  return {
    intro: [a],
    signin: [a, async (at) => {
      await at(5, () => button(alice, 'Continue as Alice').click());
      await expect(button(alice, 'New document')).toBeVisible(timing);
    }],
    create: [a, async (at) => {
      await at(2.2, () => button(alice, 'New document').click());
      await at(4.2, async () => {
        await title(alice).click();
        await title(alice).press('Control+a');
        await title(alice).pressSequentially(original, { delay: 48 });
      });
      await at(9.1, () => editor(alice).pressSequentially('Crew update: ', { delay: 75 }));
    }],
    format: [a, async (at) => {
      await at(4.2, () => button(alice, 'Bold').click());
      await at(6.5, () => editor(alice).pressSequentially('East pier', { delay: 122 }));
      await expect(editor(alice).locator('strong')).toHaveText('East pier', timing);
    }],
    save: [a, async (at) => {
      await at(2.3, () => button(alice, 'Save').click());
      await expect(exact(alice, 'Saved')).toBeVisible(timing);
    }],
    reload: [a, async (at) => {
      await at(2.1, () => refreshDocument(alice, original), { navigation: true });
      await expect(editor(alice)).toHaveText('Crew update: East pier', timing);
      await expect(editor(alice).locator('strong')).toHaveText('East pier', timing);
    }],
    import: [a, async (at) => {
      await at(3, async () => {
        await alice.locator('input[type=file]').setInputFiles({
          name: `${imported}.docx`, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          buffer: await readFile(join(root, 'samples/harbor-briefing.docx')),
        });
      });
      await expect(title(alice)).toHaveValue(imported, timing);
      await expect(editor(alice).getByRole('heading', { name: 'Harbor Light briefing', exact: true })).toBeVisible(timing);
      await expect(editor(alice).locator('strong')).toContainText('Friday tide watch.', timing);
      await release.check();
    }],
    inspect: [a, async (at) => {
      await at(4.5, () => button(alice, original).hover());
      await at(9, () => button(alice, imported).hover());
      await expect(editor(alice)).toContainText('Bring the paper tide chart', timing);
    }],
    chooser: [a, async (at) => {
      await at(2, () => button(alice, 'Share').click());
      const dialog = alice.getByRole('dialog');
      await expect(dialog).toBeVisible(timing);
      await at(5.0, () => dialog.getByLabel('Collaborator').selectOption('bob'));
      await at(7.5, () => dialog.getByLabel('Access level').selectOption('viewer'));
    }],
    grant: [a, async (at) => {
      await at(3, () => button(alice, 'Grant access').click());
      const accessList = alice.getByRole('dialog').getByRole('region', { name: 'People with access' });
      await expect(accessList.getByText('Can view', { exact: true })).toBeVisible(timing);
    }],
    bobSignIn: [b, async (at) => {
      await at(2.8, () => button(bob, 'Continue as Bob').click());
      await expect(bob.getByRole('heading', { name: 'Shared with me', exact: true })).toBeVisible(timing);
      await expect(button(bob, imported)).toBeVisible(timing);
      await expect(button(bob, original)).toHaveCount(0, timing);
    }],
    viewer: [b, async (at) => {
      await at(2.7, () => openDocument(bob, imported));
      await expect(editor(bob)).toHaveAttribute('contenteditable', 'false', timing);
      await expect(title(bob)).not.toBeEditable(timing);
      await expect(editor(bob)).toContainText('Meet at the east pier at nine.', timing);
    }],
    export: [b, async (at) => {
      await at(4, async () => {
        const pending = bob.waitForEvent('download');
        await bob.getByRole('button', { name: 'Export text', exact: true })
          .or(bob.getByRole('link', { name: 'Export text', exact: true })).click();
        const download = await pending;
        const text = await readFile(await download.path(), 'utf8');
        assert.match(download.suggestedFilename(), /\.txt$/i);
        assert(text.includes('Harbor Light briefing') && text.includes('Meet at the east pier at nine.'));
        assert(!/<\/?(?:p|h1|strong)\b/i.test(text));
      });
    }],
    // The share dialog stays open while the role model is described, then closes for the next beat.
    design: [a, async (at, { seconds }) => {
      await at(Math.max(4, seconds - 2), () => alice.keyboard.press('Escape'));
      await expect(editor(alice)).toHaveAttribute('contenteditable', 'true', timing);
    }],
    // Reopen the earlier draft and return to the briefing: two separate documents, no edits made.
    decisions: [a, async (at, { seconds }) => {
      await at(Math.max(3, seconds * 0.3), () => openDocument(alice, original));
      await at(Math.max(8, seconds * 0.65), () => openDocument(alice, imported));
      await expect(editor(alice)).toHaveAttribute('contenteditable', 'true', timing);
    }],
    scope: [a],
    qa: [b, async (at) => {
      await at(3.5, () => refreshDocument(bob, imported), { navigation: true });
      await expect(editor(bob)).toHaveAttribute('contenteditable', 'false', timing);
      await expect(editor(bob)).toContainText('Bring the paper tide chart', timing);
    }],
    ai: [b],
  };
};

async function prepareNarration() {
  await writeFile(join(work, 'narration.json'), JSON.stringify(Object.fromEntries(Object.entries(beats).map(([key, [, , , lines]]) => [key, lines]))));
  await run(python, [join(scripts, 'video-narrate.py'), resolve(model), work]);
  const stages = [];
  for (const [key, [chapter, headline, note, lines]] of Object.entries(beats)) {
    const lead = 0.55;
    const gap = 0.28;
    const tail = 0.85;
    let clock = lead;
    const captions = [];
    const inputs = [];
    const filters = [`anullsrc=r=48000:cl=mono:d=${lead}[lead]`];
    let concat = '[lead]';
    for (const [index, text] of lines.entries()) {
      const path = join(work, `${key}-${index}.wav`);
      const duration = Number((await probe(path)).format.duration);
      assert(duration > 0.2 && Number.isFinite(duration), 'Invalid Piper clip duration.');
      inputs.push('-i', path);
      filters.push(`[${index}:a]aresample=48000,aformat=channel_layouts=mono[a${index}]`);
      if (index) {
        filters.push(`anullsrc=r=48000:cl=mono:d=${gap}[g${index}]`);
        concat += `[g${index}]`;
        clock += gap;
      }
      concat += `[a${index}]`;
      captions.push({ start: clock, end: clock + duration, text });
      clock += duration;
    }
    const seconds = Math.ceil((clock + tail) * 8) / 8;
    filters.push(`${concat}concat=n=${lines.length * 2}:v=0:a=1,apad[a]`);
    await run('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...inputs,
      '-filter_complex', filters.join(';'), '-map', '[a]', '-t', String(seconds), '-c:a', 'pcm_s16le', join(work, `${key}.wav`)]);
    stages.push({ key, seconds, captions, chapter, headline, note });
  }
  const total = stages.reduce((acc, item) => acc + item.seconds, 0);
  assert(total >= 180 && total <= 299, `Narration and stage padding produce ${total}s; expected 180–299s before mux.`);
  return { stages, total };
}

try {
  const { stages, total } = await prepareNarration();
  console.log(`Narration ready; recording ${stages.length} real Chrome stages (${total}s) at ${base.origin}`);
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: chromeArgs });
  let release;
  try {
    const [alice, bob] = await Promise.all([attachContext(browser), attachContext(browser)]);
    release = trackCreated(alice.page);
    const health = await alice.page.goto('/api/health', { timeout: 10_000 });
    assert(health?.ok() && (await health.json()).ok === true, 'The demo app did not pass /api/health.');
    await Promise.all([alice.page.goto('/'), bob.page.goto('/')]);
    await expect(button(alice.page, 'Continue as Alice')).toBeVisible(timing);
    await expect(button(bob.page, 'Continue as Bob')).toBeVisible(timing);
    const actions = stageActions(alice, bob, release);
    for (const stage of stages) {
      const [active, act] = actions[stage.key];
      await active.page.bringToFront();
      console.log(`${stage.key}: ${stage.seconds}s`);
      Object.assign(stage, await capture(active.cdp, work, stage.key, stage.seconds, act && ((at) => act(at, stage))));
    }
    await release.check();
  } finally {
    try { await release?.clean(); } finally { await browser.close(); }
  }

  console.log('Encoding and fully decoding the finished mux…');
  const output = join(work, 'walkthrough.mp4');
  await mux(work, stages, output);
  const verified = await verifyVideo(output, total);
  await writeFile(join(work, 'walkthrough.json'), JSON.stringify({
    application: 'Papertrail', origin: base.origin,
    capture: 'Playwright / system Google Chrome / CDP', narration: 'Piper en_US; synthesized',
    verified, stages: stages.map(({ captions, ...stage }) => stage),
  }, null, 2) + '\n');
  await rename(output, join(evidence, 'walkthrough.mp4'));
  await rename(join(work, 'walkthrough.json'), join(evidence, 'walkthrough.json'));
  console.log(`evidence/walkthrough.mp4 • ${verified.duration.toFixed(1)}s • H.264 / AAC • ${verified.width}x${verified.height}`);
} finally {
  await rm(work, { recursive: true, force: true });
}
