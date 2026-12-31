# Changelog

## 0.1.2

- Restoring focus after closing the dialog no longer shows a focus ring when the window is minimized and restored; keyboard navigation or a focus move inside the page still reveals the ring as usual.

## 0.1.1

- The sidebar action shows the offered version on its right in the wide sidebar, and its accessible name includes the version.
- “复制版本号” feedback returns to the normal label after two seconds.
- The dialog takes focus itself on open instead of the Close button, marks itself busy while loading or refreshing, and keeps Shift+Tab inside when the container is focused.
- While cached notes are shown and a background refresh runs, the dialog shows “正在刷新… / Refreshing…”.
- Closing the dialog returns focus to the trigger without a focus ring; keyboard navigation restores the ring as usual.

## 0.1.0

- Adds a “版本详情 / Version details” action at the sidebar foot while DSH offers an update.
- Shows the offered version's release notes parsed from the official GitHub releases, with Chinese and English UI copy.
- Lists the versions between the installed and offered version, collapsed by default.
- Caches release notes in `localStorage` with ETag revalidation and a 30-minute TTL.
- Opens GitHub links in DSH's browser sidebar tab by default, matching chat links, and falls back to the system browser.
- Adds an English README beside the Chinese one, with cropped screenshots in `docs/`.
- Adds a GitHub Actions workflow running `npm test`, which now also checks the bundle manifest and shipped resources.
