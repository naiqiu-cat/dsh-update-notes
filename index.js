/**
 * Host half of dsh-update-notes.
 *
 * The browser half runs inside the Desktop page (dsh-app://app). Same-origin paths
 * outside the static shell are forwarded to the Host web server, so this route can
 * read the official update feed for it even though the feed sends no CORS headers.
 */

const FEED_BASE = 'https://download.deepseek.com/dsh-desk/feeds/win-x64/'
const CHANNEL_NAMES = ['stable', 'develop', 'nightly']
const CHECK_PATH = '/dsh-update-notes/check'

/**
 * Read the announced version from an electron-updater channel file.
 * @param {string} text - the feed yaml.
 * @returns {string | undefined} the version value.
 */
export function parseFeedVersion(text) {
  const match = /^version:\s*['"]?([^\s'"]+)['"]?\s*$/m.exec(String(text == null ? '' : text))
  return match ? match[1] : undefined
}

/**
 * Read the release date from an electron-updater channel file.
 * @param {string} text - the feed yaml.
 * @returns {string | undefined} the date value.
 */
export function parseFeedDate(text) {
  const match = /^releaseDate:\s*['"]?([^\s'"]+)['"]?\s*$/m.exec(String(text == null ? '' : text))
  return match ? match[1] : undefined
}

/**
 * Register GET /dsh-update-notes/check?channel=<stable|develop|nightly>.
 * @param {import('@deepseek-ai/cordis').Context} ctx - host plugin context.
 */
export function apply(ctx) {
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: '/dsh-update-notes',
      auth: 'anonymous',
      async handler(request, response) {
        const json = (status, value, extraHeaders = {}) => {
          response.writeHead(status, {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            ...extraHeaders,
          })
          response.end(JSON.stringify(value))
        }
        const url = new URL(request.url || '/', 'http://localhost')
        if (url.pathname !== CHECK_PATH) {
          json(404, { ok: false, error: 'not-found' })
          return
        }
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          response.writeHead(405, { allow: 'GET, HEAD' })
          response.end()
          return
        }
        const requested = url.searchParams.get('channel')
        const channel = CHANNEL_NAMES.includes(requested) ? requested : 'stable'
        if (process.platform !== 'win32' || process.arch !== 'x64') {
          json(200, { ok: false, error: 'unsupported-platform' })
          return
        }
        let text
        try {
          const feed = await fetch(`${FEED_BASE}${channel}.yml`, {
            headers: { Accept: 'text/yaml, text/plain' },
            signal: AbortSignal.timeout(10000),
          })
          if (!feed.ok) throw new Error(`HTTP ${feed.status}`)
          text = await feed.text()
        } catch (error) {
          json(502, { ok: false, error: 'feed' })
          return
        }
        const version = parseFeedVersion(text)
        if (!version) {
          json(502, { ok: false, error: 'format' })
          return
        }
        json(200, { ok: true, channel, version, releaseDate: parseFeedDate(text) })
      },
    }), 'dsh-update-notes: official update feed check')
  })
}
