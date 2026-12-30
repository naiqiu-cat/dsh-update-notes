# Changelog

## 0.1.0

- Adds a “版本详情 / Version details” action at the sidebar foot while DSH offers an update.
- Shows the offered version's release notes parsed from the official GitHub releases, with Chinese and English UI copy.
- Lists the versions between the installed and offered version, collapsed by default.
- Caches release notes in `localStorage` with ETag revalidation and a 30-minute TTL.
- Opens GitHub links in DSH's browser sidebar tab by default, matching chat links, and falls back to the system browser.
- Adds an English README beside the Chinese one, with cropped screenshots in `docs/`.
- Adds a GitHub Actions workflow running `npm test`, which now also checks the bundle manifest and shipped resources.
