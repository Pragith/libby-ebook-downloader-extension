function textBytes(value) {
  return new TextEncoder().encode(value);
}

function concatBytes(...parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(value) { return new Uint8Array([value & 255, (value >>> 8) & 255]); }
function u32(value) { return new Uint8Array([value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255]); }

function buildZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = textBytes(entry.name);
    const data = entry.bytes;
    const crc = crc32(data);
    const header = concatBytes(
      u32(0x04034b50), u16(20), u16(0x800), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name
    );
    local.push(header, data);
    central.push(concatBytes(
      u32(0x02014b50), u16(20), u16(20), u16(0x800), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name
    ));
    offset += header.length + data.length;
  }
  const centralBytes = concatBytes(...central);
  return concatBytes(...local, centralBytes, concatBytes(u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(centralBytes.length), u32(offset), u16(0)));
}

function xmlEscape(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[char]));
}

function buildEpub(images, metadata) {
  const title = metadata.title || "Untitled book";
  const identifier = metadata.source || `urn:uuid:${crypto.randomUUID()}`;
  const imageEntries = images.map((image, index) => {
    const ext = image.contentType.includes("png") ? "png" : image.contentType.includes("webp") ? "webp" : "jpg";
    return { ...image, name: `OEBPS/images/page-${String(index + 1).padStart(4, "0")}.${ext}`, ext };
  });
  const pages = imageEntries.map((image, index) => `page-${String(index + 1).padStart(4, "0")}`);
  const entries = [{ name: "mimetype", bytes: textBytes("application/epub+zip") }];
  entries.push({ name: "META-INF/container.xml", bytes: textBytes('<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>') });
  entries.push({ name: "OEBPS/nav.xhtml", bytes: textBytes(`<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${xmlEscape(title)}</title></head><body><nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><ol>${pages.map((page, i) => `<li><a href="${page}.xhtml">Page ${i + 1}</a></li>`).join("")}</ol></nav></body></html>`) });
  imageEntries.forEach((image) => entries.push({ name: image.name, bytes: image.bytes }));
  pages.forEach((page, index) => entries.push({ name: `OEBPS/${page}.xhtml`, bytes: textBytes(`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page ${index + 1}</title></head><body><img src="images/${imageEntries[index].name.split("/").pop()}" alt="Page ${index + 1}"/></body></html>`) }));
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    ...imageEntries.map((image, i) => `<item id="image${i}" href="images/${image.name.split("/").pop()}" media-type="${image.contentType}"/>`),
    ...pages.map((page) => `<item id="${page}" href="${page}.xhtml" media-type="application/xhtml+xml"/>`),
  ].join("");
  const spine = pages.map((page) => `<itemref idref="${page}"/>`).join("");
  entries.push({ name: "OEBPS/content.opf", bytes: textBytes(`<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">${xmlEscape(identifier)}</dc:identifier><dc:title>${xmlEscape(title)}</dc:title><dc:creator>${xmlEscape(metadata.author || "Unknown")}</dc:creator><dc:language>${xmlEscape(metadata.language || "en")}</dc:language>${metadata.publisher ? `<dc:publisher>${xmlEscape(metadata.publisher)}</dc:publisher>` : ""}${metadata.description ? `<dc:description>${xmlEscape(metadata.description)}</dc:description>` : ""}<meta property="dcterms:modified">${new Date().toISOString().replace(/\.[0-9]+Z$/, "Z")}</meta></metadata><manifest>${manifest}</manifest><spine>${spine}</spine></package>`) });
  return buildZip(entries);
}

function jpegDimensions(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("PDF export currently requires JPG images.");
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) { offset++; continue; }
    const marker = bytes[offset + 1];
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
      return { width: (bytes[offset + 7] << 8) | bytes[offset + 8], height: (bytes[offset + 5] << 8) | bytes[offset + 6] };
    }
    offset += 2 + length;
  }
  throw new Error("Could not read JPG dimensions.");
}

function pdfText(value) { return String(value || "").replace(/[()\\]/g, "\\$&").replace(/[^\x20-\x7e]/g, "?"); }

function buildPdf(images, metadata) {
  // Do not trust Content-Type: ebook CDNs frequently return JPGs as
  // application/octet-stream or omit the header entirely.
  const jpgs = images.filter((image) => image.bytes[0] === 0xff && image.bytes[1] === 0xd8);
  if (!jpgs.length) throw new Error("PDF export requires JPG images.");
  const objects = [];
  const add = (value) => { objects.push(typeof value === "string" ? textBytes(value) : value); return objects.length; };
  add("<< /Type /Catalog /Pages 2 0 R /Lang (" + pdfText(metadata.language || "en") + ") >>");
  objects.push(null); // reserve object 2 for /Pages
  const pageIds = [];
  jpgs.forEach((image) => {
    const pageId = objects.length + 1; objects.push(null); // reserve page
    const contentId = objects.length + 1; objects.push(null);
    const imageId = objects.length + 1; objects.push(null);
    pageIds.push({ pageId, contentId, imageId, image });
  });
  objects[1] = textBytes(`<< /Type /Pages /Kids [${pageIds.map((p) => `${p.pageId} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  for (const page of pageIds) {
    const dimensions = jpegDimensions(page.image.bytes);
    const scale = Math.min(612 / dimensions.width, 792 / dimensions.height);
    const width = Math.round(dimensions.width * scale * 100) / 100;
    const height = Math.round(dimensions.height * scale * 100) / 100;
    const content = `q\n${width} 0 0 ${height} 0 0 cm\n/Im0 Do\nQ\n`;
    objects[page.contentId - 1] = textBytes(`<< /Length ${textBytes(content).length} >>\nstream\n${content}endstream`);
    objects[page.imageId - 1] = concatBytes(textBytes(`<< /Type /XObject /Subtype /Image /Width ${dimensions.width} /Height ${dimensions.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.image.bytes.length} >>\nstream\n`), page.image.bytes, textBytes("\nendstream"));
    objects[page.pageId - 1] = textBytes(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ${page.imageId} 0 R >> >> /Contents ${page.contentId} 0 R >>`);
  }
  const infoId = add(`<< /Title (${pdfText(metadata.title)}) /Author (${pdfText(metadata.author || "Unknown")}) /Subject (${pdfText(metadata.description)}) /Producer (Libby Page Exporter) >>`);
  const header = textBytes("%PDF-1.4\n%\xff\xff\xff\xff\n");
  const chunks = [header];
  const offsets = [0];
  let length = header.length;
  objects.forEach((object, index) => { offsets.push(length); const chunk = concatBytes(textBytes(`${index + 1} 0 obj\n`), object, textBytes("\nendobj\n")); chunks.push(chunk); length += chunk.length; });
  const xrefOffset = length;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  chunks.push(textBytes(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`));
  return concatBytes(...chunks);
}

function bytesToDataUrl(bytes, mime) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(binary)}`;
}
