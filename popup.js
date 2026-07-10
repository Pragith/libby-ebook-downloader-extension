const $ = (id) => document.getElementById(id);
let tabId = null;

function setStatus(text) { $("status").textContent = text; }

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

$("start").addEventListener("click", async () => {
  try {
    const tab = await currentTab();
    if (!tab?.id) throw new Error("No active tab.");
    tabId = tab.id;
    let info = await chrome.runtime.sendMessage({ type: "GET_STYLESHEETS", tabId: tab.id });
    if (!info.cssUrls?.length) info = await chrome.tabs.sendMessage(tab.id, { type: "GET_STYLESHEETS" });
    if (!info.cssUrls?.length) throw new Error("No linked stylesheets were found on this page.");
    const title = $("title").value || info.title || "ebook";
    if ($( "title" ).value === "book" && info.title) $("title").value = info.title;
    const selectedTitle = $("title").value || info.title || "ebook";
    const formats = [$("epub").checked && "epub", $("pdf").checked && "pdf"].filter(Boolean);
    if (!formats.length) throw new Error("Select EPUB, PDF, or both.");
    await chrome.runtime.sendMessage({ type: "START_DOWNLOAD", tabId, cssUrls: info.cssUrls, title: selectedTitle, formats, metadata: { ...info.metadata, title: selectedTitle } });
    setStatus(`Reading ${info.cssUrls.length} stylesheet(s)…`);
  } catch (error) {
    setStatus(error.message || String(error));
  }
});

$("stop").addEventListener("click", async () => {
  if (tabId) await chrome.runtime.sendMessage({ type: "STOP_DOWNLOAD", tabId });
  setStatus("Stopping…");
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.type !== "DOWNLOAD_STATUS") return;
  if (message.state === "reading") setStatus("Reading CSS…");
  else if (message.state === "reading-images") setStatus(`Reading image ${message.count} of ${message.total}`);
  else if (message.state === "binding") setStatus(`Binding ${message.count} page images into the selected format(s)…`);
  else if (message.state === "downloading") setStatus(`Downloaded ${message.count} of ${message.total}`);
  else if (message.state === "complete") setStatus(`Complete: ${message.total} image(s)`);
  else if (message.state === "stopped") setStatus("Stopped");
  else if (message.state === "error") setStatus(`Error: ${message.error}`);
});
