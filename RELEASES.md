# Release process

This project follows Semantic Versioning: `MAJOR.MINOR.PATCH`.

- `MAJOR`: incompatible behavior or package changes
- `MINOR`: backwards-compatible features
- `PATCH`: backwards-compatible fixes

## Prepare a release

1. Update the version in `package.json`, `manifest.json`, and `manifest.firefox.json`.
2. Add a dated section to [CHANGELOG.md](CHANGELOG.md).
3. Run `npm run check`.
4. Run `npm run package` and inspect both ZIP files in `release/`.
5. Commit the changes.
6. Create and push an annotated tag matching the version:

```sh
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin v1.0.0
```

The GitHub Actions release workflow for `Pragith/libby-ebook-downloader-extension` creates one GitHub Release with separate Chrome and Firefox ZIP assets. Release notes are generated from the tag and commit history.

## Package names

Each release contains:

- `libby-page-exporter-vX.Y.Z-chrome.zip`
- `libby-page-exporter-vX.Y.Z-firefox.zip`
