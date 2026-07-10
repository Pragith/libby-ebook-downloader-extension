function getStylesheetUrls() {
  const urls = new Set();
  for (const link of document.querySelectorAll('link[rel="stylesheet"][href]')) urls.add(new URL(link.href, location.href).href);
  for (const sheet of document.styleSheets) {
    if (sheet.href) urls.add(new URL(sheet.href, location.href).href);
  }
  return [...urls];
}

function getMetadata() {
  return {
    title: document.querySelector('meta[property="og:title"]')?.content || document.title || "ebook",
    author: document.querySelector('meta[name="author"]')?.content || document.querySelector('meta[property="book:author"]')?.content || "",
    publisher: document.querySelector('meta[name="publisher"]')?.content || "",
    language: document.documentElement.lang || document.querySelector('meta[http-equiv="content-language"]')?.content || "en",
    description: document.querySelector('meta[name="description"]')?.content || "",
    source: location.href,
  };
}

chrome.runtime.sendMessage({ type: "REGISTER_STYLESHEETS", cssUrls: getStylesheetUrls(), metadata: getMetadata() }).catch(() => undefined);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "GET_STYLESHEETS") {
    sendResponse({
      cssUrls: getStylesheetUrls(),
      title: document.querySelector('meta[property="og:title"]')?.content || document.title || "ebook",
      metadata: getMetadata(),
      pageUrl: location.href,
    });
    return false;
  }

  if (message.type === "DOWNLOAD_STATUS") {
    window.postMessage({ source: "libby-ebook-image-downloader", ...message }, "*");
  }
});
