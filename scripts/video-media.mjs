import { spawn } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const fps = 8;
export const width = 1440;
export const height = 800;
const outputHeight = 1000;

export function run(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], ...options });
    const stdout = [];
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolve(Buffer.concat(stdout).toString());
      else reject(new Error(`${cmd} failed: ${signal || code}`));
    });
  });
}

export async function capture(cdp, work, key, seconds, action, pace = 1) {
  await mkdir(join(work, key));
  const frameCount = Math.round(seconds * fps);
  const tick = 1000 / fps;
  const start = performance.now();
  let failure;
  let navigating = false;
  let pendingScreenshot;
  const on = (seconds, callback, { navigation = false } = {}) =>
    sleep(Math.max(0, start + 1000 * seconds * pace - performance.now())).then(async () => {
      if (!navigation) return callback();
      // Screenshot RPCs can stall if requested during a page reload. Hold the last frame briefly.
      navigating = true;
      try { return await callback(); } finally { navigating = false; }
    });
  const actions = Promise.resolve().then(() => action?.(on)).catch((error) => { failure = error; });
  const path = (index) => join(work, key, `frame-${String(index).padStart(5, '0')}.jpg`);
  let samples = 0;
  let i = 0;
  let drifted = false;
  try {
    while (i < frameCount && !failure) {
      await sleep(Math.max(0, start + i * tick - performance.now()));
      // Preserve real wall-clock timing: a delayed sample holds the existing frame instead of accelerating footage.
      const slot = Math.min(frameCount - 1, Math.floor((performance.now() - start) / tick));
      if (i > 0 && slot > i) {
        const previous = path(i - 1);
        for (; i < slot; i++) await copyFile(previous, path(i));
        drifted = true;
      }
      try {
        if (!navigating && !pendingScreenshot) {
          pendingScreenshot = cdp.send('Page.captureScreenshot', {
            format: 'jpeg', quality: 88, fromSurface: true, captureBeyondViewport: false,
          }).finally(() => { pendingScreenshot = undefined; });
        }
        const sampled = !navigating && pendingScreenshot ? await Promise.race([
          pendingScreenshot,
          sleep(i ? 250 : 1500).then(() => undefined),
        ]) : undefined;
        if (!sampled) {
          if (!i) throw new Error('Chrome did not produce the first frame.');
          await copyFile(path(i - 1), path(i));
          drifted = true;
        } else {
          await writeFile(path(i), Buffer.from(sampled.data, 'base64'));
          samples++;
        }
      } catch (error) {
        if (!i || !/unable to capture screenshot|no frame has been received/i.test(error.message)) throw error;
        await copyFile(path(i - 1), path(i));
        drifted = true;
      }
      i++;
    }
  } finally {
    await actions;
  }
  if (failure) throw failure;
  if (samples < frameCount * 0.8) throw new Error(`CDP missed too many frame deadlines during ${key}.`);
  return { frameCount, samples, drifted };
}

const assTime = (seconds) => {
  const cs = Math.round(seconds * 100);
  const part = (i) => String(i).padStart(2, '0');
  return `${Math.floor(cs / 360000)}:${part(Math.floor(cs / 6000) % 60)}:${part(Math.floor(cs / 100) % 60)}.${part(cs % 100)}`;
};
const assText = (text) => text.replace(/[{}\\]/g, ' ').replaceAll('\n', '\\N');
const dialogue = (style, start, end, body) => `Dialogue: 0,${assTime(start)},${assTime(end)},${style},,0,0,0,,${assText(body)}`;

const style = (name, size, color, bold, align, left, right, vertical) =>
  `Style: ${name},DejaVu Sans,${size},${color},${color},&H00000000,&H00000000,${bold ? -1 : 0},0,0,0,100,100,0,0,1,0,0,${align},${left},${right},${vertical},1`;
const assHeader = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${outputHeight}
WrapStyle: 0
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${style('Chapter', 21, '&H00B2F7A4', true, 7, 28, 28, 20)}
${style('Headline', 30, '&H00F5F8F1', true, 8, 290, 210, 13)}
${style('Index', 17, '&H00D2E3DA', true, 9, 28, 28, 22)}
${style('Caption', 26, '&H00F8FAFA', false, 2, 98, 98, 48)}
${style('Note', 18, '&H00B8D4C7', false, 2, 35, 35, 16)}
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

const ff = (args, cwd) => run('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd });
export const probe = async (path) => JSON.parse(await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', path]));

export async function mux(work, stages, output) {
  const files = [];
  for (const [i, stage] of stages.entries()) {
    const { key, seconds, captions, chapter, headline, note } = stage;
    const ass = [assHeader,
      dialogue('Chapter', 0, seconds, chapter),
      dialogue('Headline', 0, seconds, headline),
      dialogue('Index', 0, seconds, `${String(i + 1).padStart(2, '0')} / ${stages.length}`),
      dialogue('Note', 0, seconds, note),
      ...captions.map(({ start, end, text }) => dialogue('Caption', start, end, text)),
    ].join('\n');
    await writeFile(join(work, `${key}.ass`), ass + '\n');
    const part = `${key}.mp4`;
    await ff([
      '-framerate', String(fps), '-i', `${key}/frame-%05d.jpg`, '-i', `${key}.wav`,
      '-filter_threads', '2', '-filter_complex_threads', '2',
      '-vf', `fps=24,scale=in_range=pc:out_range=tv,format=yuv420p,pad=${width}:${outputHeight}:0:64:0x142721,ass=${key}.ass`,
      '-af', 'loudnorm=I=-18:TP=-2:LRA=7,aresample=48000,apad', '-t', seconds.toFixed(3),
      '-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast', '-crf', '18', '-color_range', 'tv',
      '-c:a', 'aac', '-ar', '48000', '-b:a', '128k', part,
    ], work);
    files.push(part);
  }
  await writeFile(join(work, 'segments.txt'), files.map((path) => `file '${path}'`).join('\n') + '\n');
  await ff(['-f', 'concat', '-safe', '1', '-i', 'segments.txt', '-map', '0:v:0', '-map', '0:a:0', '-c', 'copy', '-movflags', '+faststart', output], work);
}

export async function verifyVideo(output, targetSeconds, { preview = false } = {}) {
  const { streams, format } = await probe(output);
  const duration = Number(format.duration);
  const video = streams.find((stream) => stream.codec_type === 'video');
  const audio = streams.find((stream) => stream.codec_type === 'audio');
  if (streams.length !== 2 || video?.codec_name !== 'h264' || audio?.codec_name !== 'aac' ||
    video.width !== width || video.height !== outputHeight || video.pix_fmt !== 'yuv420p' ||
    !Number.isFinite(duration) || (!preview && (duration < 180 || duration > 300)) || Math.abs(duration - targetSeconds) > 1) {
    throw new Error('Encoded video did not pass codec, dimensions or duration checks.');
  }
  await ff(['-xerror', '-threads', '4', '-i', output, '-map', '0:v:0', '-map', '0:a:0', '-f', 'null', '-']);
  return { duration, video: 'h264', audio: 'aac', width: video.width, height: video.height, bytes: Number(format.size) };
}
