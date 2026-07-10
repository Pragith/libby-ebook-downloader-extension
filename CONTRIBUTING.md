# Contributing

## Development workflow

1. Create a branch for the change.
2. Keep the extension dependency-free unless a dependency is necessary.
3. Run `npm run check`.
4. Load `dist` as an unpacked Chrome extension and test against a reader page.
5. Update the README when behavior or installation changes.

## Code guidelines

- Use plain JavaScript compatible with Manifest V3 service workers.
- Keep export order deterministic.
- Fail with a clear status message when an image cannot be read.
- Do not log page contents, image bytes, or metadata unnecessarily.
- Keep user-facing text concise and factual.

## Pull requests

Describe the reader page tested, the output format tested, and the validation performed. Do not include borrowed book content, page images, signed URLs, or personal account information.
