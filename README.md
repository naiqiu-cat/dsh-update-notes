# dsh-update-notes

English | [中文](README.zh.md)

Adds an always-available **Version & updates** entry to the DeepSeek Harness (DSH) Desktop sidebar foot. Read the release notes of the installed or offered version, check for updates against the official update feed, and start an update when one is available.

![Version & updates dialog](docs/screenshot-dialog.png)

## Features

- A persistent **Version & updates** button at the sidebar foot above Settings (monitor icon; icon only in the collapsed rail). Its right side shows the offered version when one is known, otherwise the installed version. Desktop only — plain Web mode shows nothing, because it has no desktop update bridge.
- **Check for updates** in the dialog reads the official update feed for the active channel (stable / develop / nightly) through the bundle's host half, then reports “Up to date” or “New version vX is available”.
- **Start update** calls the same desktop update action the native “New version” prompt uses. The dialog then follows the update state (download percent, verifying, preparing to restart) and turns the action into **Install and restart** once the update is ready.
- Release notes come from the GitHub releases of [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh-v*` tags): the offered version's notes when an update is known (with the releases in between, collapsed), otherwise the installed version's notes. Bilingual bodies follow the UI language.
- Footer actions: **View release on GitHub**, **Copy version**, **Close**. GitHub links open in DSH's browser sidebar tab by default — the same default as chat links — and fall back to the system browser when it is unavailable.
- One GitHub API request per refresh with ETag revalidation, a 30-minute TTL and a `localStorage` cache. On failure cached notes stay visible with Retry.

![GitHub release opened in the DSH browser sidebar](docs/screenshot-browser.png)

## Install

In DSH's plugin manager choose to install/add a local directory and point it at this folder, or:

```sh
dsh plugin --profile desktop add <absolute path to this folder>
```

It becomes active after the next profile recomposition; no restart is needed. Uninstalling the plugin removes it and leaves the host untouched.

## Compatibility

- Developed and verified on DSH Desktop 0.3.0-rc.4 on Windows x64.
- `engines.dsh` is `>=0.3.0-rc.4 <0.4.0`; 0.4.x has not been verified yet.
- Uses the official slots `sidebar.footer.action` (button) and `shell.overlay` (dialog) and replaces no built-in UI.
- The update check reads the Windows x64 feed. On other platforms it reports a failed check instead of guessing a version.

## Network and privacy

- Opening the dialog requests `https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=100` with no credentials. Results are cached in `localStorage` under `dsh-update-notes:releases:v1`. The unauthenticated GitHub API allows 60 requests per hour; conditional requests answered with 304 do not count against it.
- “Check for updates” requests `GET /dsh-update-notes/check?channel=…` on the local Host, whose host half reads `https://download.deepseek.com/dsh-desk/feeds/win-x64/<channel>.yml`. No credentials are sent.

## Development

No build step: `client.js` registers itself through `window.__ModuleLoader__.load`; `index.js` is the host half that registers the `/dsh-update-notes/check` route on the Host web server. After changing either file, reinstall or re-enable the plugin once.

Run the tests (Node 20+; on Windows Desktop you can run them with `ELECTRON_RUN_AS_NODE=1`):

```sh
npm test
```

The tests cover release-body parsing (Chinese and English sections, legacy formats), version comparison and target selection, update-offer filtering, feed-file parsing, and the bundle manifest and resources. They do not open the real DSH UI.

## Known limitations

- Verified only on Windows x64 with DSH Desktop 0.3.0-rc.4; the light theme has not been checked visually.
- **No version rollback.** The desktop updater forbids downgrades (`allowDowngrade = false`) and exposes no install-specific-version action, so the plugin only checks for updates and starts the official update flow.
- “Start update” hands over to the desktop updater's own flow; its native prompts, progress windows, and restart timing are owned by DSH.

## License

MIT
