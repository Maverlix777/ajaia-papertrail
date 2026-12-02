# Browser evidence and walkthrough

The app must already be running. Tests default to `http://localhost:3487`; the video defaults to the [assessment demo](https://docs.kolobovdjp.org/). To record local development: `BASE_URL=http://localhost:3487 npm run video`. For an alternate deployment, explicitly allow its HTTPS origin with `VIDEO_ALLOW_ORIGIN=https://<demo-origin>` and match it in `BASE_URL`. Both scripts use installed Google Chrome (`/usr/bin/google-chrome`); do not run `playwright install`.

```sh
npm run test:e2e
BASE_URL=https://docs.kolobovdjp.org npm run test:e2e
npm run video
```

The Playwright HTML and JSON reporters write `evidence/playwright-html/index.html` and `evidence/playwright.json`. To troubleshoot **locally only**: `E2E_TRACE=1 npm run test:e2e`. The trace in `evidence/playwright-results/` can contain session cookies; keep it private. Hosted traces stay off. The test creates two uniquely named documents, including a DOCX import, and deletes only those document IDs in `finally`.

## Walkthrough prerequisites (once per machine)

Install dependencies via `npm ci`. Have FFmpeg/FFprobe, Python 3.12, DejaVu Sans, and Piper with an English voice. To provision the default `en_US-lessac-medium` voice locally:

```sh
voice_dir="$HOME/.local/share/ajaia-docs"
mkdir -p "$voice_dir"
python3.12 -m venv "$voice_dir/piper-venv"
"$voice_dir/piper-venv/bin/pip" install 'piper-tts==1.4.2'
voice_url='https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/lessac/medium/en_US-lessac-medium'
curl -fL "$voice_url.onnx" -o "$voice_dir/en_US-lessac-medium.onnx"
curl -fL "$voice_url.onnx.json" -o "$voice_dir/en_US-lessac-medium.onnx.json"
```

`PIPER_PYTHON` and `PIPER_MODEL` can point to an existing Piper interpreter and English model; put its `.onnx.json` next to it. This voice is from the [Piper voice repository](https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/en/en_US/lessac/medium). No text is sent to a TTS service.

`npm run video` records the real app with two fresh browser contexts. Each timed stage is captured with Chrome DevTools Protocol and captioned from the English Piper narration. It outputs `evidence/walkthrough.mp4` and `evidence/walkthrough.json` after duration/stream checks and full decode. It masks preexisting document titles in the picture, deletes only the two documents created by this recording, and keeps no browser cookies, browser trace, or raw capture. Recordings are not uploaded.

The script is in `scripts/video-narration.mjs` (18 beats, about 4 minutes 20 seconds; the run refuses anything outside 180–299 s). It covers the main flows (write, save, reload, DOCX import, viewer share, second-session export), implementation decisions, deliberate scope cuts, tests, and a plain disclosure of the pre-timer practice baseline and of AI use. Each beat's line length must keep its stage long enough for the timed browser action in `scripts/video.mjs`; re-check both after editing narration. The text states no test results: add measured results for the submitted build to the submission notes, not to the narration. Keep hostnames, hardware, internal paths and private tooling names out of narration and on-screen text. To record unfinished work or work in a less busy workspace, select localhost.

The three sample files are original synthetic text. `python3 samples/build-fixtures.py` regenerates the checked-in DOCX without external dependencies.
