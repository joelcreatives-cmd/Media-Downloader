# Media Downloader and Converter

A small **local web app** for downloading video and images from YouTube,
Facebook, Instagram, TikTok, and X (Twitter), and for converting audio and video
files you already have (MP4 to MP3 and more). It runs entirely on your own
machine — paste a link or pick a file in your browser, choose options, and the
files land in a folder of your choosing.

Built on two engines:

- [**yt-dlp**](https://github.com/yt-dlp/yt-dlp) — videos & audio
- [**gallery-dl**](https://github.com/mikf/gallery-dl) — image posts & galleries

plus **ffmpeg** (merging HD video+audio, MP3 conversion, embedding subtitles,
converting local files).

## Features

- 🎬 **Video** with quality selection (Best / 4K / 1440p / 1080p / 720p / 480p / 360p)
- 🎵 **Audio** extraction to **MP3** (192 kbps)
- 🖼️ **Images & media** — photo posts and carousels (and any videos in them)
- 📃 **Playlists & channels** (YouTube) — grab the whole thing in one click
- ➕ **Queue many links** — click **+ Add another link** for a new field per link (or paste several at once); they download one after another, each with its own progress, Retry and Reveal
- 💬 **Subtitles** (YouTube) — download captions and embed them
- 🔑 **Use login from your browser** — optional cookies for posts that require being signed in
- 📁 **Choose where to save** — native folder picker (or paste any path); remembered between sessions
- 🔎 **Reveal in Explorer** — jump straight to any downloaded file
- 📊 Live progress with speed and ETA
- 🔄 **Convert files on your computer** — pick one or more audio/video files and
  convert them to MP3, WAV, M4A, AAC, FLAC or OGG (audio) or MP4, MOV, MKV or
  WebM (video). Copies go to the "Save to" folder; the originals are never
  changed or overwritten (a clashing name gets " (converted)" added). Video
  formats use H.264 + AAC (the Mac's hardware encoder when available), WebM uses
  VP9 + Opus.

## Quick start (Windows)

Double-click **`run.bat`**. It creates a virtual environment, installs
dependencies the first time, then launches the app and opens your browser at
<http://127.0.0.1:5005>.

## Quick start (macOS)

### Dock app (no Terminal)

Run this once to build **Media Downloader and Converter.app** in `~/Applications`:

```bash
mac/build-app.sh
```

Open it from `~/Applications` (or Spotlight), then right-click its Dock icon →
**Options → Keep in Dock**. It runs everything in the background, with no Terminal window:

- **Click** to start the app and open it in your browser (the first launch sets up
  Python and the dependencies by itself; a notification says so).
- **Click again** while it's running to bring the page back.
- **Quit** (right-click the Dock icon) to stop it.

Output goes to `~/Library/Logs/Media Downloader and Converter.log`. The app remembers this
folder's location, so re-run `mac/build-app.sh` if you move the project. The icon
is `mac/AppIcon.icns`, a finished file; the original one and its script are in
`mac/old-icon/`.

### Or with Terminal

Double-click **`run.command`** (first time: right-click → Open if macOS blocks
it). It builds the virtual environment with a modern Python (via `uv` if
installed, since the system `python3` is 3.9 and too old for current yt-dlp),
installs dependencies, and launches the app. **Browse…** uses the native macOS
folder/file panel. For YouTube, install Deno (`brew install deno`) and build the
PO-token server the same way as below; the app finds both automatically.

## Manual start (any OS)

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
python app.py
```

Then open <http://127.0.0.1:5005>.

## How it works

1. Paste a link and click **Fetch**. The app detects the platform and shows a preview.
2. Choose what to grab:
   - **Video** / **Audio (MP3)** → handled by yt-dlp (with quality selection).
   - **Images & media** → handled by gallery-dl (downloads every photo/video in the post).
3. Pick a **Save to** folder, then **Download**. Watch progress, then **Reveal** any file.

## Logging in (Instagram, Facebook, private/age-gated posts)

Many posts — especially on **Instagram** and **Facebook** — only load if you're
signed in. Pick a login source from the **“Use login from”** dropdown:

- **Cookies.txt file… (most reliable)** — export your cookies once and point the
  app at the file. Recommended on Windows, because reading cookies directly from
  Chrome/Edge usually fails (they encrypt their cookie store — "app-bound
  encryption").
- **Firefox / Chrome / Edge / Brave** — read cookies straight from the browser.
  Only Firefox is reliable on Windows; Chrome/Edge often fail and must be fully
  closed first.

### Exporting a cookies.txt file

1. Install a cookies-export extension in the browser where you're logged in — e.g.
   **“Get cookies.txt LOCALLY”** (Chrome/Edge) or **“cookies.txt”** (Firefox).
2. Log into the site (e.g. instagram.com) in that browser.
3. Click the extension and **Export / Save** the `cookies.txt` file somewhere.
4. In the app, choose **“Cookies.txt file…”** under *Use login from* and select
   that file. Your choice is remembered between sessions.

Treat that file like a password — it grants access to your logged-in session.
Cookies expire, so re-export if downloads start failing with login errors again.

> **YouTube cookies expired?** When YouTube starts failing again with *"Sign in
> to confirm you're not a bot,"* your `cookies.txt` has gone stale. See
> [`READ-ME-WHEN-YOUTUBE-BREAKS.txt`](READ-ME-WHEN-YOUTUBE-BREAKS.txt) in the app
> folder for the 3-minute re-export fix (with a command to verify the new file).

### Tip: load it automatically

Instead of picking the file every time, drop your exported file (named exactly
`cookies.txt`) into the **app folder** — the same folder as `app.py` / `run.bat`.
The app then uses it automatically for every download, unless you choose a
different option in the dropdown. When it's detected, the dropdown's default reads
*“App cookies.txt (default)”* and a green note confirms it.

### Reliability by platform (rough guide)

| Platform   | Video            | Images           |
|------------|------------------|------------------|
| YouTube    | ✅ excellent      | n/a              |
| X (Twitter)| ✅ good           | ✅ good           |
| TikTok     | ✅ good           | ✅ photo posts    |
| Instagram  | ⚠️ login often needed | ⚠️ login often needed |
| Facebook   | ⚠️ variable       | ⚠️ login + variable |

These sites change constantly and actively discourage downloading. When something
stops working, updating the engines usually helps (see below).

## YouTube setup (PO token + JS runtime)

Modern YouTube blocks plain yt-dlp with **“Sign in to confirm you're not a bot.”**
Cookies and `player_client` tweaks no longer get past it on their own. The fix is
two one-time installs that let yt-dlp prove it's a genuine client:

1. **A JavaScript runtime (Deno)** — solves YouTube's JS / "n-sig" challenges:

   ```powershell
   winget install --id DenoLand.Deno -e --source winget
   ```

   (`--source winget` avoids a certificate error on the Microsoft Store source
   that some networks/AV HTTPS-inspection setups trigger.)

2. **A PO-token provider** — mints the Proof-of-Origin tokens YouTube demands. It's
   a yt-dlp plugin (already in `requirements.txt`) plus a small Node server you
   build once. **The server version must match the plugin version** (`1.3.1`):

   ```powershell
   git clone --single-branch --branch 1.3.1 https://github.com/Brainicism/bgutil-ytdlp-pot-provider.git "$HOME\bgutil-ytdlp-pot-provider"
   cd "$HOME\bgutil-ytdlp-pot-provider\server"
   npm ci
   npx tsc
   ```

   Requires [Node.js](https://nodejs.org/). The app auto-detects the built server
   in `~/bgutil-ytdlp-pot-provider` and finds Deno automatically (even if winget
   only added it to a future shell's PATH).

Restart the app — the startup banner should read `Deno (JS): ok` and
`PO token: ok`. If either shows **NOT FOUND / NOT SET UP**, YouTube may hit the
bot wall; redo the matching step.

> With both pieces in place you usually no longer need a YouTube `cookies.txt` for
> ordinary public videos. Cookies still help for age-restricted or members-only
> content.

## Every video is a plain MP4 (H.264 + AAC)

Every downloaded video ends up as an `.mp4` with H.264 video and AAC audio, the
one combination that plays on Mac (QuickTime/Photos), iPhone and Windows without
add-ons. Up to 1080p the app picks those streams directly, so there's no extra
step. YouTube serves 1440p/4K only as AV1/VP9, and some sites serve `.webm`;
those are converted after downloading ("Converting to MP4"). On a Mac this uses
the hardware encoder (about 3 minutes for a 4-minute 4K video on an M2); on
Windows it uses libx264. Audio-only downloads stay MP3.

## ffmpeg

ffmpeg is required for merging HD streams, MP3 conversion, and embedding
subtitles. If you don't have it installed, the app **automatically uses a bundled
copy** via the `imageio-ffmpeg` package — no action needed. For the full version
(adds `ffprobe`), optionally run `winget install Gyan.FFmpeg` and restart.

## Keeping it working

YouTube and the social platforms change often. If downloads start failing, update
the engines:

```powershell
.venv\Scripts\python.exe -m pip install -U yt-dlp gallery-dl
```

## Certificates

On Windows, some servers don't send their full certificate chain, which trips up
Python's bundled certificates (`unable to get local issuer certificate`). The app
uses [`truststore`](https://github.com/sethmlarson/truststore) to verify against
the **Windows certificate store** instead, which handles this automatically.

## A note on usage

Downloading content you don't own or that isn't offered under a permissive
license generally violates these platforms' Terms of Service. Please use this only
for content you have the right to download — your own posts, Creative Commons
material, archival of content you own, or offline viewing where permitted.

## Where files go

By default, files save to the `downloads/` folder next to `app.py`. Use the
**Save to** field — or **Browse…** for a native folder picker — to pick any
folder; your choice is remembered between sessions. Image posts and playlists get
their own subfolder. Each finished file has a **Reveal** button, and **Open
folder** opens the destination.
