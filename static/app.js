"use strict";

const $ = (id) => document.getElementById(id);

let state = {
  url: "",
  platform: "other",
  isPlaylist: false,
  count: 0,
  mode: "video",      // "video" | "images" — auto-detected, optionally overridden
  overridden: false,
  cookiefile: "",     // path to a chosen cookies.txt file
};

let lastDest = "";
const DEST_KEY = "ytdl_dest";
const COOKIES_KEY = "ytdl_cookies";
const COOKIEFILE_KEY = "ytdl_cookiefile";
const currentDest = () => $("dest").value.trim();

// Login params sent with info/download requests (a cookies.txt file wins).
function cookieParams() {
  const sel = $("cookies").value;
  const browser = (sel === "file" || sel === "") ? "" : sel;
  return { cookies: browser, cookiefile: sel === "file" ? state.cookiefile : "" };
}

const PLATFORM_NAMES = {
  youtube: "YouTube",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X",
  other: "Link",
};

// Honest, per-platform guidance shown under the Download button.
const HINTS = {
  instagram: "Instagram requires login. On Windows use “Cookies.txt file…” — reading Chrome/Edge cookies usually fails. See the README to export one.",
  facebook: "Facebook usually needs login and is hit-or-miss. “Cookies.txt file…” works best.",
  x: "Some posts require login. Mixed photo/video posts grab everything.",
  tiktok: "TikTok videos and photo posts are both supported.",
};

// ---- helpers ---------------------------------------------------------------
function fmtDuration(s) {
  if (!s) return "";
  s = Math.round(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

function fmtBytes(b) {
  if (!b) return "";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(1)} ${u[i]}`;
}

function show(el) { el.classList.remove("hidden"); }
function hide(el) { el.classList.add("hidden"); }

// ---- fetch info ------------------------------------------------------------
async function fetchInfo(url) {
  if (!url) return;
  state.url = url;

  const msg = $("fetchMsg");
  msg.className = "msg loading";
  msg.textContent = "Detecting…";
  $("fetch").disabled = true;
  hide($("preview"));

  try {
    const res = await fetch("/api/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, ...cookieParams() }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not read that link.");

    msg.className = "msg";   // drop the "loading" spinner now that we're done
    msg.textContent = "";
    renderPreview(data);
  } catch (e) {
    msg.className = "msg err";
    msg.textContent = e.message;
  } finally {
    $("fetch").disabled = false;
  }
}

function renderPreview(data) {
  state.platform = data.platform || "other";
  state.overridden = false;
  const isYt = state.platform === "youtube";
  const pretty = PLATFORM_NAMES[state.platform] || "Link";
  const badge = $("pvBadge");

  if (data.type === "playlist") {
    state.isPlaylist = true;
    state.count = data.count || 0;
    state.mode = "video";
    $("thumb").src = (data.entries[0] && data.entries[0].thumbnail) || "";
    show($("thumb"));
    $("pvTitle").textContent = data.title || "Playlist";
    $("pvMeta").textContent = `${data.uploader || ""} · ${data.count} videos`.trim();
    badge.textContent = `${pretty} playlist`;
    show(badge);
    $("playlist").checked = true;
    buildQualityOptions(null);
  } else {
    state.isPlaylist = false;
    // Auto-detect: a video where one was found, otherwise an image/media post
    state.mode = data.type === "video" ? "video" : "images";
    if (data.thumbnail) {
      $("thumb").src = data.thumbnail;
      show($("thumb"));
    } else {
      hide($("thumb"));
    }
    $("pvTitle").textContent = data.title || `${pretty} post`;
    const parts = [];
    if (data.uploader) parts.push(data.uploader);
    if (data.duration) parts.push(fmtDuration(data.duration));
    if (data.max_height) parts.push(`up to ${data.max_height}p`);
    $("pvMeta").textContent = parts.join(" · ");
    badge.textContent = pretty;
    show(badge);
    $("playlist").checked = false;
    $("audioOnly").checked = false;
    buildQualityOptions(data.max_height);
  }

  const hint = HINTS[state.platform];
  if (hint && !isYt) { $("hint").textContent = hint; show($("hint")); }
  else hide($("hint"));

  applyMode();
  $("download").textContent = running ? "Add to queue" : "Download";
  show($("preview"));
}

function applyMode() {
  const isYt = state.platform === "youtube";
  const isVideo = state.mode === "video";

  let nice;
  if (state.isPlaylist) nice = `Playlist · ${state.count} videos`;
  else if (isVideo) nice = "Video";
  else nice = "Images & media";
  $("detectedLabel").textContent = (state.overridden ? "Downloading: " : "Auto-detected: ") + nice;

  $("qualityOpt").classList.toggle("hidden", !isVideo);
  $("audioOpt").classList.toggle("hidden", !isVideo);
  $("playlistOpt").classList.toggle("hidden", !state.isPlaylist);
  $("subsOpt").classList.toggle("hidden", !(isYt && isVideo));
  $("subLangs").classList.toggle("hidden", !$("subs").checked);
  $("cookiesOpt").classList.toggle("hidden", isYt);

  // Let the user override the guess on social posts (e.g. mixed carousels)
  const sw = $("switchMode");
  if (!isYt && !state.isPlaylist) {
    sw.textContent = isVideo ? "Not a video? Get images instead" : "Get the video instead";
    show(sw);
  } else {
    hide(sw);
  }
}

function buildQualityOptions(maxHeight) {
  const sel = $("quality");
  sel.innerHTML = "";
  const buckets = [
    ["best", "Best available"],
    ["2160", "4K · 2160p"],
    ["1440", "1440p"],
    ["1080", "1080p"],
    ["720", "720p"],
    ["480", "480p"],
    ["360", "360p"],
  ];
  for (const [val, label] of buckets) {
    if (maxHeight && val !== "best" && Number(val) > maxHeight) continue;
    const o = document.createElement("option");
    o.value = val;
    o.textContent = label;
    sel.appendChild(o);
  }
  sel.value = "best";
}

// ---- download --------------------------------------------------------------
function chosenContent() {
  if (state.mode !== "video") return "images";
  return $("audioOnly").checked ? "audio" : "video";
}

// ---- links -------------------------------------------------------------------
// Pull every link out of the box: one per line, or separated by spaces/commas.
function parseLinks(text) {
  const found = (text || "").match(/(?:https?:\/\/|www\.)[^\s,<>"']+/gi) || [];
  const seen = new Set();
  const out = [];
  for (let u of found) {
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    if (!seen.has(u)) { seen.add(u); out.push(u); }
  }
  return out;
}

// ---- link fields ---------------------------------------------------------------
// One field per link; the + button adds another. Pasting several links into a
// field spreads them out over new fields.
const linkInputs = () => [...document.querySelectorAll("#linkRows .link-input")];

function addLinkRow(value = "", focus = true) {
  const row = $("linkRowTpl").content.firstElementChild.cloneNode(true);
  const input = row.querySelector(".link-input");
  input.value = value;
  input.addEventListener("input", refreshFetchLabel);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); go(); }
  });
  input.addEventListener("paste", (e) => {
    const text = (e.clipboardData || window.clipboardData).getData("text");
    const links = parseLinks(text);
    if (links.length < 2) return;           // a normal single paste
    e.preventDefault();
    input.value = links[0];
    let after = row;
    links.slice(1).forEach((u) => {
      const r = addLinkRow(u, false);
      after.after(r);
      after = r;
    });
    syncLinkRows();
  });
  row.querySelector(".link-remove").addEventListener("click", () => {
    row.remove();
    if (!linkInputs().length) addLinkRow();
    syncLinkRows();
    linkInputs().slice(-1)[0].focus();
  });
  $("linkRows").appendChild(row);
  syncLinkRows();
  if (focus) input.focus();
  return row;
}

function syncLinkRows() {
  const rows = [...document.querySelectorAll("#linkRows .link-row")];
  // A lone field needs no remove button.
  rows.forEach((r) => r.querySelector(".link-remove").classList.toggle("hidden", rows.length === 1));
  refreshFetchLabel();
}

function resetLinkRows() {
  $("linkRows").innerHTML = "";
  addLinkRow("", false);
}

function allLinks() {
  return parseLinks(linkInputs().map((i) => i.value).join("\n"));
}

function refreshFetchLabel() {
  const n = allLinks().length;
  $("fetch").querySelector(".btn-label").textContent = n > 1 ? `Queue ${n} links` : "Fetch";
}

// Fetch button / Enter: one link opens the preview, several open the batch card.
function go() {
  const links = allLinks();
  if (!links.length) {
    // Not a recognisable link; let the server explain what's wrong with it.
    const raw = linkInputs().map((i) => i.value.trim()).find(Boolean);
    if (raw) { hide($("bulk")); fetchInfo(raw); }
    return;
  }
  if (links.length > 1) {
    showBulk(links);
  } else {
    hide($("bulk"));
    fetchInfo(links[0]);
  }
}

// ---- batch (several links) -----------------------------------------------------
let bulkLinks = [];

function showBulk(links) {
  bulkLinks = links;
  hide($("preview"));
  $("fetchMsg").className = "msg";
  $("fetchMsg").textContent = "";
  $("bulkTitle").textContent = `${links.length} links`;
  const ul = $("bulkList");
  ul.innerHTML = "";
  links.forEach((u) => {
    const li = document.createElement("li");
    li.textContent = u;
    li.title = u;
    ul.appendChild(li);
  });
  $("bulkAdd").textContent = `Add ${links.length} to queue`;
  syncBulkOptions();
  show($("bulk"));
}

function syncBulkOptions() {
  const t = $("bulkType").value;
  $("bulkQualityOpt").classList.toggle("hidden", t === "audio" || t === "images");
}

function addBulkToQueue() {
  const type = $("bulkType").value;
  const base = {
    quality: $("bulkQuality").value,
    subs: false,
    subLangs: "en",
    ...cookieParams(),
    dest: currentDest(),
  };
  bulkLinks.forEach((url) => {
    enqueue({
      url,
      title: "",
      want: type,                         // "auto" is resolved when its turn comes
      allowPlaylist: $("bulkPlaylist").checked,
      params: { ...base, url },
    });
  });
  bulkLinks = [];
  hide($("bulk"));
  resetLinkRows();
}

// ---- queue ---------------------------------------------------------------------
// Downloads run one at a time, in order. Each item keeps the settings it was
// added with, so changing options or the folder later only affects new items.
const queue = [];
let qSeq = 0;
let running = null;

function enqueue(item) {
  item.id = ++qSeq;
  item.status = "waiting";
  item.pct = 0;
  item.stage = "";
  item.stats = "";
  item.files = [];
  queue.push(item);
  renderQueue();
  runNext();
}

// Single-link path: the preview's Download button adds one fully-set-up item.
function enqueueFromPreview() {
  const content = chosenContent();
  enqueue({
    url: state.url,
    title: $("pvTitle").textContent || state.url,
    want: content,
    params: {
      url: state.url,
      content,
      quality: $("quality").value,
      subs: $("subs").checked,
      subLangs: $("subLangs").value,
      playlist: state.isPlaylist && $("playlist").checked,
      ...cookieParams(),
      dest: currentDest(),
    },
  });
  hide($("preview"));
  resetLinkRows();
}

async function resolveItem(item) {
  // Look the link up first: gives the title, and for "auto" decides between
  // video and images, and spots playlists.
  item.stage = "Reading link…";
  renderQueue();
  const res = await fetch("/api/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: item.url, ...cookieParams() }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not read that link.");
  item.title = data.title || item.title || item.url;
  const isPlaylist = data.type === "playlist";
  let content = item.want;
  if (content === "auto") content = (isPlaylist || data.type === "video") ? "video" : "images";
  item.params.content = content;
  item.params.playlist = isPlaylist && item.allowPlaylist;
  if (isPlaylist && !item.allowPlaylist) item.title += " (first video only)";
}

async function runNext() {
  if (running) return;
  const item = queue.find((q) => q.status === "waiting");
  renderQueue();
  if (!item) return;
  running = item;
  item.status = "running";
  item.error = "";
  try {
    if (item.kind !== "convert" && (!item.params.content || item.want === "auto" || !item.title)) await resolveItem(item);
    item.stage = "Starting…";
    renderQueue();
    const res = await fetch(item.kind === "convert" ? "/api/convert" : "/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item.params),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || (item.kind === "convert" ? "Could not start converting." : "Could not start download."));
    await followJob(item, data.job_id);
  } catch (e) {
    item.status = "error";
    item.error = e.message;
  }
  // YouTube now and then answers a stream request with a one-off 403; trying
  // again a moment later almost always works, so retry those once by itself.
  if (item.status === "error" && /403/.test(item.error || "") && !item.autoRetried) {
    item.autoRetried = true;
    item.status = "waiting";
    item.stage = "";
    item.stats = "";
    item.error = "";
  }
  running = null;
  renderQueue();
  runNext();
}

function followJob(item, jobId) {
  return new Promise((resolve) => {
    const es = new EventSource(`/api/progress/${jobId}`);
    const end = () => { es.close(); resolve(); };
    es.onmessage = (ev) => {
      const d = JSON.parse(ev.data);
      if (d.status === "downloading") {
        item.pct = d.percent || 0;
        item.stage = item.params.content === "audio" ? "Downloading audio" : "Downloading";
        if (d.item && d.item_count) item.stage += ` · item ${d.item} of ${d.item_count}`;
        const stats = [];
        if (d.total) stats.push(`${fmtBytes(d.downloaded)} / ${fmtBytes(d.total)}`);
        if (d.speed) stats.push(`${fmtBytes(d.speed)}/s`);
        if (d.eta) stats.push(`ETA ${fmtDuration(d.eta)}`);
        item.stats = stats.join("  ·  ");
      } else if (d.status === "converting") {
        item.pct = d.percent || 0;
        item.stats = `${Math.round(item.pct)}%`;
      } else if (d.status === "images") {
        item.pct = -1;
        item.stage = "Downloading media";
        item.stats = d.count + (d.count === 1 ? " file" : " files");
      } else if (d.status === "processing") {
        item.pct = -1;
        item.stage = (d.stage || "Processing") + "…";
        item.stats = "";
      } else if (d.status === "complete") {
        item.status = "done";
        item.files = d.files || [];
        item.dest = d.dest || item.params.dest;
        lastDest = item.dest;
        end();
      } else if (d.status === "error") {
        item.status = "error";
        item.error = d.message || (item.kind === "convert" ? "Conversion failed." : "Download failed.");
        end();
      }
      renderQueue();
    };
    es.onerror = () => {
      if (item.status === "running") {
        item.status = "error";
        item.error = "Lost connection to the app.";
      }
      end();
    };
  });
}

function removeItem(id) {
  const i = queue.findIndex((q) => q.id === id);
  if (i >= 0 && queue[i].status !== "running") queue.splice(i, 1);
  renderQueue();
}

function retryItem(id) {
  const item = queue.find((q) => q.id === id);
  if (!item) return;
  item.status = "waiting";
  item.pct = 0;
  item.stage = "";
  item.stats = "";
  item.error = "";
  renderQueue();
  runNext();
}

function clearFinished() {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].status === "done") queue.splice(i, 1);
  }
  renderQueue();
}

function smallBtn(label, title, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "q-btn";
  b.textContent = label;
  if (title) b.title = title;
  b.addEventListener("click", onClick);
  return b;
}

function renderQueue() {
  const card = $("queue");
  if (!queue.length) { hide(card); return; }
  show(card);

  const done = queue.filter((q) => q.status === "done").length;
  const failed = queue.filter((q) => q.status === "error").length;
  const waiting = queue.filter((q) => q.status === "waiting").length;
  const parts = [`${done} of ${queue.length} done`];
  if (running) parts.push(running.kind === "convert" ? "converting" : "downloading");
  if (waiting) parts.push(`${waiting} waiting`);
  if (failed) parts.push(`${failed} failed`);
  $("queueSummary").textContent = parts.join(" · ");
  $("clearDone").classList.toggle("hidden", !done);

  const ul = $("queueList");
  ul.innerHTML = "";
  queue.forEach((item, idx) => {
    const li = document.createElement("li");
    li.className = "q-item q-" + item.status;

    const top = document.createElement("div");
    top.className = "q-top";
    const num = document.createElement("span");
    num.className = "q-num";
    num.textContent = idx + 1;
    const name = document.createElement("div");
    name.className = "q-name";
    name.textContent = item.title || item.url;
    name.title = item.url;
    const actions = document.createElement("div");
    actions.className = "q-actions";

    if (item.status === "waiting") {
      actions.appendChild(smallBtn("Remove", "Take this out of the queue", () => removeItem(item.id)));
    } else if (item.status === "error") {
      actions.appendChild(smallBtn("Retry", "Try again", () => retryItem(item.id)));
      actions.appendChild(smallBtn("Remove", "", () => removeItem(item.id)));
    } else if (item.status === "done") {
      if (item.files.length === 1) {
        actions.appendChild(smallBtn("Reveal", "Show this file in its folder", (e) => revealFile(item.files[0], e.target)));
      } else {
        actions.appendChild(smallBtn("Open folder", "", () => openFolder(item.dest)));
      }
    }
    top.append(num, name, actions);
    li.appendChild(top);

    const status = document.createElement("div");
    status.className = "q-status";
    if (item.status === "waiting") status.textContent = "Waiting";
    else if (item.status === "running") status.textContent = [item.stage || "Starting…", item.stats].filter(Boolean).join("  ·  ");
    else if (item.status === "done") status.textContent = `Done · ${item.files.length} file${item.files.length === 1 ? "" : "s"}`;
    else if (item.status === "error") status.textContent = "Failed: " + item.error;
    li.appendChild(status);

    if (item.status === "running") {
      const bar = document.createElement("div");
      bar.className = "bar q-bar";
      const fill = document.createElement("div");
      fill.className = "fill" + (item.pct < 0 ? " indeterminate" : "");
      if (item.pct >= 0) fill.style.width = item.pct + "%";
      bar.appendChild(fill);
      li.appendChild(bar);
    }
    ul.appendChild(li);
  });
}

async function revealFile(path, btn) {
  if (btn) btn.disabled = true;
  try {
    const res = await fetch("/api/reveal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Could not reveal the file.");
    }
  } catch (e) {
    alert("Could not reveal the file.");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function browseFolder() {
  const btn = $("browse");
  if (btn) btn.disabled = true;
  try {
    const res = await fetch("/api/browse-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current: currentDest() }),
    });
    const data = await res.json();
    if (data.path) {
      $("dest").value = data.path;
      localStorage.setItem(DEST_KEY, data.path);
    } else if (data.unsupported) {
      alert("Native folder picker isn't available here — type or paste a path instead.");
    }
  } catch (e) {
    alert("Could not open the folder picker.");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function openFolder(dest) {
  try {
    await fetch("/api/open-folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dest: dest || currentDest() }),
    });
  } catch (e) {}
}

function setCookieFile(path) {
  state.cookiefile = path || "";
  const opt = $("cookies").querySelector('option[value="file"]');
  if (path) {
    opt.textContent = "📄 " + path.split(/[\\/]/).pop();
    $("cookies").value = "file";
    localStorage.setItem(COOKIEFILE_KEY, path);
  } else {
    opt.textContent = "Cookies.txt file…";
    localStorage.removeItem(COOKIEFILE_KEY);
  }
}

async function browseCookieFile() {
  try {
    const res = await fetch("/api/browse-file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const data = await res.json();
    if (data.path) { setCookieFile(data.path); return true; }
    if (data.unsupported) alert("File picker isn't available here.");
    return false;
  } catch (e) {
    alert("Could not open the file picker.");
    return false;
  }
}

// ---- convert local files -------------------------------------------------------
// Files picked on this computer are converted one by one through the same queue.
let convFiles = [];
const baseName = (p) => p.split(/[\\/]/).pop();

function renderConvFiles() {
  const ul = $("convList");
  ul.innerHTML = "";
  convFiles.forEach((p) => {
    const li = document.createElement("li");
    li.textContent = baseName(p);
    li.title = p;
    ul.appendChild(li);
  });
  ul.classList.toggle("hidden", !convFiles.length);
  $("convClear").classList.toggle("hidden", !convFiles.length);
  const n = convFiles.length;
  $("convStart").disabled = !n;
  $("convStart").textContent = n > 1 ? `Convert ${n} files` : "Convert";
  if ($("convPick")) $("convPick").textContent = n ? "Add more files…" : "Choose files…";
}

async function pickConvFiles() {
  const btn = $("convPick");
  btn.disabled = true;
  try {
    const res = await fetch("/api/browse-media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const data = await res.json();
    if (data.paths) {
      data.paths.forEach((p) => { if (!convFiles.includes(p)) convFiles.push(p); });
      renderConvFiles();
    } else if (data.unsupported) {
      alert("File picker isn't available here.");
    } else if (data.error) {
      alert(data.error);
    }
  } catch (e) {
    alert("Could not open the file picker.");
  } finally {
    btn.disabled = false;
  }
}

function startConvert() {
  const pathInput = $("convPath");
  if (pathInput && pathInput.value.trim()) convFiles = [pathInput.value.trim()];
  if (!convFiles.length) return;
  const format = $("convFormat").value;
  const label = $("convFormat").selectedOptions[0].textContent;
  convFiles.forEach((path) => {
    enqueue({
      kind: "convert",
      url: path,
      title: `${baseName(path)} → ${label}`,
      params: { path, format, dest: currentDest() },
    });
  });
  convFiles = [];
  if (pathInput) pathInput.value = "";
  renderConvFiles();
}

// ---- tabs ------------------------------------------------------------------------
// Download and Convert share the "Save to" folder and the queue; the tab only
// changes which inputs are shown. The last tab used is remembered.
const TAB_KEY = "ytdl_tab";

function setTab(name) {
  if (name !== "convert") name = "download";
  document.body.dataset.tab = name;
  document.querySelectorAll(".tab").forEach((t) => {
    t.setAttribute("aria-selected", String(t.dataset.tab === name));
  });
  localStorage.setItem(TAB_KEY, name);
}

// ---- small screens ---------------------------------------------------------------
// Two texts are too long for a phone-wide field, so they get a shorter version there.
const narrow = window.matchMedia("(max-width: 560px), (max-width: 700px) and (pointer: coarse)");
const LINK_PLACEHOLDER = $("linkRowTpl").content.querySelector(".link-input").placeholder;
const AUTO_LABEL = $("bulkType").options[0].textContent;

function fitTexts() {
  const text = narrow.matches ? "Paste a link…" : LINK_PLACEHOLDER;
  $("linkRowTpl").content.querySelector(".link-input").placeholder = text;
  linkInputs().forEach((i) => { i.placeholder = text; });
  $("bulkType").options[0].textContent = narrow.matches ? "Auto (video or images)" : AUTO_LABEL;
}
narrow.addEventListener("change", fitTexts);
fitTexts();

// ---- wire up ---------------------------------------------------------------
// Restore the saved destination folder (falls back to the server default)
(function init() {
  const saved = localStorage.getItem(DEST_KEY);
  if (saved) $("dest").value = saved;
  else localStorage.setItem(DEST_KEY, currentDest());
  const cf = localStorage.getItem(COOKIEFILE_KEY);
  if (cf) {
    setCookieFile(cf);
  } else {
    const ck = localStorage.getItem(COOKIES_KEY);
    if (ck) $("cookies").value = ck;
  }
})();

setTab(localStorage.getItem(TAB_KEY));
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => setTab(t.dataset.tab)));
$("fetch").addEventListener("click", go);
$("addLink").addEventListener("click", () => addLinkRow());
resetLinkRows();
$("download").addEventListener("click", enqueueFromPreview);
$("bulkAdd").addEventListener("click", addBulkToQueue);
$("bulkCancel").addEventListener("click", () => { bulkLinks = []; hide($("bulk")); });
$("bulkType").addEventListener("change", syncBulkOptions);
$("clearDone").addEventListener("click", clearFinished);
if ($("convPick")) $("convPick").addEventListener("click", pickConvFiles);
if ($("convPath")) $("convPath").addEventListener("input", () => {
  $("convStart").disabled = !$("convPath").value.trim();
});
$("convStart").addEventListener("click", startConvert);
$("convClear").addEventListener("click", () => { convFiles = []; renderConvFiles(); });
window.addEventListener("beforeunload", (e) => {
  // Leaving the page drops the queue; warn while work is pending.
  if (queue.some((q) => q.status === "waiting" || q.status === "running")) {
    e.preventDefault();
    e.returnValue = "";
  }
});
$("dest").addEventListener("input", () => localStorage.setItem(DEST_KEY, currentDest()));
$("cookies").addEventListener("change", async () => {
  const v = $("cookies").value;
  if (v === "file") {
    const ok = await browseCookieFile();
    if (!ok) $("cookies").value = state.cookiefile ? "file" : "";
  } else {
    setCookieFile("");
    localStorage.setItem(COOKIES_KEY, v);
  }
});
$("subs").addEventListener("change", () => {
  $("subLangs").classList.toggle("hidden", !$("subs").checked);
});
$("switchMode").addEventListener("click", (e) => {
  e.preventDefault();
  state.mode = state.mode === "video" ? "images" : "video";
  state.overridden = true;
  applyMode();
});
const browseBtn = $("browse");
if (browseBtn) browseBtn.addEventListener("click", browseFolder);
$("openFolder").addEventListener("click", () => openFolder(currentDest()));
$("openFolder2").addEventListener("click", () => openFolder(lastDest));
