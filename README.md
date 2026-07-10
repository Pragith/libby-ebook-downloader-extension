# Libby Page Exporter

Libby Page Exporter turns image-based pages in the current Libby reader into a local EPUB, PDF, or both.

It reads the reader's linked stylesheets, follows CSS imports, resolves relative image paths, and preserves the order in which page images appear in the CSS. The EPUB includes a navigation document and standard Dublin Core metadata. The PDF includes title, author, subject, and language information where available.

## Install in Chrome

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Choose **Load unpacked**.
4. Select the `dist` directory.
5. Refresh the reader page after installing or reloading the extension.

## Use

1. Open a borrowed title in the Libby reader.
2. Open the extension from the toolbar.
3. Review or edit the output name.
4. Select EPUB, PDF, or both.
5. Choose **Export selected formats**.

Files are saved in Chrome's Downloads directory. The output name is used as the base filename after being normalized for filesystem safety.

## Metadata

The extension reads metadata from the current document when available:

- title: Open Graph title or document title
- author: author meta tag or book author meta tag
- publisher: publisher meta tag
- language: document language or content-language meta tag
- description: description meta tag
- source: current reader URL

The EPUB stores these values in `content.opf`. The PDF stores title, author, subject, and language in its document information and catalog entries.

## Project layout

```text
manifest.json   Chrome extension manifest
background.js   Stylesheet discovery, image collection, and downloads
content.js      Reader-page stylesheet and metadata discovery
export.js       EPUB ZIP and PDF generation
popup.html      Extension interface
popup.js        Popup actions and progress display
dist/           Loadable extension package
```

## Development

This extension is intentionally dependency-free. Run the syntax check with:

```sh
npm run check
```

Build both browser packages with:

```sh
npm run build
```

This creates `dist-chrome/` and `dist-firefox/`. Package both archives locally with `npm run package`. See [RELEASES.md](RELEASES.md) for the tagged GitHub release process.

## Scope and responsible use

Use the extension only for titles you are authorized to access and export. Follow the terms of your library, Libby, and the applicable copyright rules. The extension does not remove access controls or alter the source reader.

## License

MIT. See [LICENSE](LICENSE).
