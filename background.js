importScripts("export.js");

const jobs = new Map();
const tabStyles = new Map();

function slugify(value) {
  return (value || "ebook")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100) || "ebook";
}

function sendProgress(tabId, message) {
  chrome.tabs.sendMessage(tabId, message).catch(() => undefined);
  chrome.runtime.sendMessage(message).catch(() => undefined);
}

function extractUrls(css, cssUrl) {
  const found = [];
  const urlPattern = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
  let match;
  while ((match = urlPattern.exec(css))) {
    const raw = match[2].trim();
    if (!raw || raw.startsWith("data:") || raw.startsWith("#")) continue;
    try {
      const url = new URL(raw, cssUrl).href;
      if (/\.(?:jpe?g|png|webp)(?:[?#&]|$)/i.test(url) || /(?:format|fm|type)=(?:jpe?g|png|webp)/i.test(url)) found.push(url);
    } catch {
      // Ignore malformed CSS URLs.
    }
  }
  return found;
}

function extractImports(css, cssUrl) {
  const imports = [];
  const importPattern = /@import\s+(?:url\(\s*)?['"]?([^'"\s)]+)['"]?\s*\)?/gi;
  let match;
  while ((match = importPattern.exec(css))) {
    try { imports.push(new URL(match[1], cssUrl).href); } catch { /* ignore */ }
  }
  return imports;
}

async function fetchStylesheets(initialUrls) {
  const queue = [...initialUrls];
  const visited = new Set();
  const imageUrls = [];

  while (queue.length && visited.size < 100) {
    const cssUrl = queue.shift();
    if (visited.has(cssUrl)) continue;
    visited.add(cssUrl);

    const response = await fetch(cssUrl, { credentials: "include" });
    if (!response.ok) continue;
    const css = await response.text();
    imageUrls.push(...extractUrls(css, cssUrl));
    for (const imported of extractImports(css, cssUrl)) {
      if (!visited.has(imported)) queue.push(imported);
    }
  }

  return [...new Set(imageUrls)];
}

function downloadFile(url, filename) {
  return new Promise((resolve, reject) => {
    chrome.downloads.download({
      url,
      filename,
      conflictAction: "overwrite",
      saveAs: false,
    }, (downloadId) => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message));
      else resolve(downloadId);
    });
  });
}

async function startJob(tabId, cssUrls, title, formats, metadata) {
  const job = { stopped: false };
  jobs.set(tabId, job);
  const folder = slugify(title);

  try {
    sendProgress(tabId, { type: "DOWNLOAD_STATUS", state: "reading", count: 0, total: 0 });
    const imageUrls = await fetchStylesheets(cssUrls);
    if (!imageUrls.length) throw new Error("No JPG/PNG images were found in the stylesheets.");

    sendProgress(tabId, { type: "DOWNLOAD_STATUS", state: "reading-images", count: 0, total: imageUrls.length });
    const images = [];
    for (let index = 0; index < imageUrls.length; index++) {
      if (job.stopped) break;
      const response = await fetch(imageUrls[index], { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error(`Could not read image ${index + 1} (${response.status})`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length) throw new Error(`Image ${index + 1} was empty`);
      images.push({ url: imageUrls[index], bytes, contentType: response.headers.get("content-type") || "image/jpeg" });
      sendProgress(tabId, { type: "DOWNLOAD_STATUS", state: "reading-images", count: index + 1, total: imageUrls.length });
    }
    if (job.stopped) {
      sendProgress(tabId, { type: "DOWNLOAD_STATUS", state: "stopped", count: images.length, total: imageUrls.length });
      return;
    }
    const selectedFormats = formats?.length ? formats : ["epub"];
    const exportMetadata = { ...metadata, title: metadata?.title || title, source: metadata?.source || "" };
    sendProgress(tabId, { type: "DOWNLOAD_STATUS", state: "binding", count: images.length, total: imageUrls.length });
    if (selectedFormats.includes("epub")) {
      const epub = buildEpub(images, exportMetadata);
      await downloadFile(bytesToDataUrl(epub, "application/epub+zip"), `${folder}.epub`);
    }
    if (selectedFormats.includes("pdf")) {
      const pdf = buildPdf(images, exportMetadata);
      await downloadFile(bytesToDataUrl(pdf, "application/pdf"), `${folder}.pdf`);
    }
    sendProgress(tabId, { type: "DOWNLOAD_STATUS", state: "complete", count: images.length, total: imageUrls.length, formats: selectedFormats });
  } catch (error) {
    sendProgress(tabId, { type: "DOWNLOAD_STATUS", state: "error", error: String(error.message || error) });
  } finally {
    jobs.delete(tabId);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id ?? message.tabId;
  if (message.type === "REGISTER_STYLESHEETS" && sender.tab?.id) {
    const current = tabStyles.get(sender.tab.id) || { cssUrls: [], metadata: {} };
    tabStyles.set(sender.tab.id, {
      cssUrls: [...new Set([...current.cssUrls, ...(message.cssUrls || [])])],
      metadata: { ...current.metadata, ...(message.metadata || {}) },
    });
    return false;
  }
  if (message.type === "GET_STYLESHEETS" && tabId) {
    sendResponse(tabStyles.get(tabId) || { cssUrls: [], metadata: {} });
    return false;
  }
  if (message.type === "START_DOWNLOAD" && tabId) {
    startJob(tabId, message.cssUrls || [], message.title || "ebook", message.formats, message.metadata);
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === "STOP_DOWNLOAD" && tabId) {
    const job = jobs.get(tabId);
    if (job) job.stopped = true;
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === "GET_STATUS" && tabId) {
    sendResponse({ running: jobs.has(tabId) });
    return false;
  }
});
