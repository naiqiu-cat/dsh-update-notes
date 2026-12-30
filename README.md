# dsh-update-notes

English | [中文](README.zh.md)

Adds a **Version details** action to the DeepSeek Harness (DSH) Desktop sidebar. When DSH offers an update, a button appears at the sidebar foot just above Settings and a dialog shows the offered version's release notes — no need to open the website to see what changed.

![Version details dialog](docs/screenshot-dialog.png)

## Features

- Shows a **Version details** button at the sidebar foot (icon only in the collapsed rail) while the desktop update bridge reports an offered version. Nothing is shown when there is no update, and nothing is shown in plain Web mode (there is no update bridge there).
- The dialog shows the offered version with its pre-release badge and publish date, the installed → available version line, and the release notes grouped as published (new features, improvements, bug fixes, other changes).
- When the offered version is several releases ahead of the installed one, the releases in between are listed below, collapsed by default.
- Footer actions: **View release on GitHub**, **Copy version**, **Close**. GitHub links open in DSH's browser sidebar tab by default — the same default as chat links — and fall back to the system browser when the sidebar browser is unavailable.
- Release notes come from the GitHub releases of [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh-v*` tags). The bodies are bilingual; Chinese UI shows the Chinese section and other UI languages show the English one. One API request per refresh with ETag revalidation, a 30-minute TTL and a `localStorage` cache. On failure cached notes stay visible with Retry at the top; without a cache the dialog offers Retry and the GitHub link.

![GitHub release opened in the DSH browser sidebar](docs/screenshot-browser.png)

## Install

In DSH's plugin manager choose to install/add a local directory and point it at this folder, or:

```sh
dsh plugin --profile desktop add <absolute path to this folder>
```

It becomes active after the next profile recomposition; no restart is needed. Uninstalling the plugin removes it and leaves the host untouched.

## Compatibility

- Developed and verified on DSH Desktop 0.3.0-rc.4 on Windows.
- `engines.dsh` is `>=0.3.0-rc.4 <0.4.0`; 0.4.x has not been verified yet.
- Uses the official slots `sidebar.footer.action` (button) and `shell.overlay` (dialog) and replaces no built-in UI.

## Network and privacy

Opening the dialog requests `https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=100` with no credentials. Results are cached in `localStorage` under `dsh-update-notes:releases:v1`. The unauthenticated GitHub API allows 60 requests per hour; conditional requests answered with 304 do not count against it.

## Development

No build step: `client.js` registers itself through `window.__ModuleLoader__.load`, and `index.js` is the (empty) host half. After changing `client.js`, reinstall or re-enable the plugin once.

Run the tests (Node 20+; on Windows Desktop you can run them with `ELECTRON_RUN_AS_NODE=1`):

```sh
npm test
```

The tests cover release-body parsing (Chinese and English sections, legacy formats), version-range selection, update-offer filtering, and the bundle manifest and resources. They do not open the real DSH UI.

## Known limitations

- Verified only on Windows with DSH Desktop 0.3.0-rc.4; the light theme has not been checked visually.
- The host window blocked scripted input during development, so copy-version, Escape close and expanding intermediate releases were implemented and reviewed but not clicked by hand.

## License

MIT
