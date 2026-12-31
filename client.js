/**
 * dsh-update-notes — browser half.
 *
 * Mounts two slot entries:
 *  - sidebar.footer.action: an always-on "版本与更新" action on Desktop.
 *  - shell.overlay: the dialog with update check, update start and release notes.
 *
 * Release notes come from the public GitHub releases of deepseek-ai/deepseek-harness
 * and are cached in localStorage (ETag + 30 minute TTL). The update check reads the
 * official Desktop update feed through the Host half of this bundle.
 */
window.__ModuleLoader__.load({
  id: 'dsh-update-notes',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useMemo, useRef, useState } = React

    const NS = 'dsh-update-notes'
    const REPO = 'deepseek-ai/deepseek-harness'
    const API = `https://api.github.com/repos/${REPO}/releases`
    const RELEASES_URL = `${API}?per_page=100`
    const TAG_PREFIX = 'dsh-v'
    const CACHE_KEY = 'dsh-update-notes:releases:v1'
    const TTL = 30 * 60 * 1000
    const OFFER_PHASES = new Set(['available', 'downloading', 'verifying', 'installing', 'ready', 'error'])

    // ------------------------------------------------------------ copy ----

    const zh = {
      action: '版本与更新',
      title: '版本与更新',
      close: '关闭',
      closeDialog: '关闭版本与更新',
      current: '当前版本',
      target: '目标版本',
      prerelease: '预发布',
      published: '发布于 {date}',
      loading: '正在获取版本说明…',
      refreshing: '正在刷新…',
      check: '检查更新',
      checking: '正在检查更新…',
      upToDate: '已是最新版',
      available: '发现新版本 {version}',
      checkFailed: '检查更新失败，请稍后重试。',
      startUpdate: '开始更新',
      installRestart: '安装并重启',
      downloading: '正在下载更新… {percent}%',
      verifying: '正在校验更新文件…',
      installing: '正在准备重启…',
      updateReady: '更新已就绪',
      updateError: '上次更新失败，可以重试。',
      errorTitle: '没能获取版本说明',
      errorRate: 'GitHub API 请求次数已达上限，请稍后再试。',
      errorNetwork: '无法连接 GitHub，请检查网络或代理。',
      errorHttp: '请求失败（HTTP {status}）。',
      retry: '重试',
      empty: '这个版本没有填写更新说明。',
      missing: 'GitHub 上还没找到 {version} 的 Release 说明。',
      cachedWarning: '刷新失败，正在显示本地缓存。',
      range: '从 {current} 到 {target}，中间还跨了 {count} 个版本',
      rangeSame: '当前版本到 {target} 之间没有其他版本。',
      between: '中间版本',
      viewOnGithub: '在 GitHub 查看 Release',
      compare: '与上一版本的完整对比',
      copy: '复制版本号',
      copied: '已复制',
    }

    const en = {
      action: 'Version & updates',
      title: 'Version & updates',
      close: 'Close',
      closeDialog: 'Close version and update details',
      current: 'Installed',
      target: 'Available',
      prerelease: 'Pre-release',
      published: 'Published {date}',
      loading: 'Loading release notes…',
      refreshing: 'Refreshing…',
      check: 'Check for updates',
      checking: 'Checking for updates…',
      upToDate: 'Up to date',
      available: 'New version {version}',
      checkFailed: 'Could not check for updates. Try again.',
      startUpdate: 'Start update',
      installRestart: 'Install and restart',
      downloading: 'Downloading update… {percent}%',
      verifying: 'Verifying the update…',
      installing: 'Preparing to restart…',
      updateReady: 'Update ready',
      updateError: 'The last update failed. You can try again.',
      errorTitle: 'Could not load release notes',
      errorRate: 'GitHub API rate limit reached. Try again later.',
      errorNetwork: 'Could not reach GitHub. Check your network or proxy.',
      errorHttp: 'Request failed (HTTP {status}).',
      retry: 'Retry',
      empty: 'This release has no notes.',
      missing: 'No GitHub release notes were found for {version}.',
      cachedWarning: 'Refresh failed — showing cached notes.',
      range: 'From {current} to {target}, {count} versions in between',
      rangeSame: 'No releases between your version and {target}.',
      between: 'Versions in between',
      viewOnGithub: 'View release on GitHub',
      compare: 'Compare with the previous version',
      copy: 'Copy version',
      copied: 'Copied',
    }

    // ------------------------------------------------------- pure helpers ----

    function normalizeVersion(value) {
      return String(value == null ? '' : value).trim().replace(/^dsh-v/, '').replace(/^v/, '')
    }

    function readClientVersion() {
      try {
        const boot = globalThis.__DSH_BOOT__
        const release = boot && boot.release
        const version = release && release.version
        return typeof version === 'string' && version !== '' ? version : undefined
      } catch (error) {
        return undefined
      }
    }

    function githubTagUrl(version) {
      return `https://github.com/${REPO}/releases/tag/${TAG_PREFIX}${normalizeVersion(version)}`
    }

    function formatDate(iso) {
      if (typeof iso !== 'string' || iso === '') return ''
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      const language = (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || undefined
      try {
        return new Intl.DateTimeFormat(language, { year: 'numeric', month: 'short', day: 'numeric' }).format(date)
      } catch (error) {
        return date.toISOString().slice(0, 10)
      }
    }

    function mapRelease(raw) {
      const tag = String(raw && raw.tag_name ? raw.tag_name : '')
      return {
        tag,
        version: tag.startsWith(TAG_PREFIX) ? tag.slice(TAG_PREFIX.length) : normalizeVersion(tag),
        name: raw && typeof raw.name === 'string' ? raw.name : tag,
        body: raw && typeof raw.body === 'string' ? raw.body : '',
        publishedAt: raw && typeof raw.published_at === 'string' ? raw.published_at : '',
        htmlUrl: raw && typeof raw.html_url === 'string' ? raw.html_url : githubTagUrl(tag),
        prerelease: !!(raw && raw.prerelease),
      }
    }

    function buildRange(releases, targetVersion, currentVersion) {
      const target = normalizeVersion(targetVersion)
      const current = normalizeVersion(currentVersion)
      const list = Array.isArray(releases) ? releases : []
      const targetIndex = list.findIndex((release) => normalizeVersion(release.version) === target)
      const targetRelease = targetIndex >= 0 ? list[targetIndex] : undefined
      const currentIndex = current ? list.findIndex((release) => normalizeVersion(release.version) === current) : -1
      const currentFound = currentIndex >= 0
      let between = []
      if (targetRelease && current && current !== target && currentFound && currentIndex > targetIndex) {
        between = list.slice(targetIndex + 1, currentIndex)
      }
      const relation = !currentFound
        ? 'unknown'
        : currentIndex > targetIndex ? 'newer' : currentIndex < targetIndex ? 'older' : 'same'
      return { target: targetRelease, between, current: current || undefined, currentFound, relation }
    }

    function isUpdateOffered(update, connection) {
      if (!update || typeof update.version !== 'string' || update.version === '') return false
      if (!OFFER_PHASES.has(update.phase)) return false
      if ((connection === 'disconnected' || connection === 'connecting') && update.phase !== 'installing') return false
      return true
    }

    function parseSemver(value) {
      const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value == null ? '' : value).trim())
      if (!match) return undefined
      return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: Number(match[3]),
        pre: match[4] ? match[4].split('.') : [],
      }
    }

    /** Compare two semantic versions; undefined when either is not a semantic version. */
    function compareVersions(left, right) {
      const a = parseSemver(normalizeVersion(left))
      const b = parseSemver(normalizeVersion(right))
      if (!a || !b) return undefined
      for (const key of ['major', 'minor', 'patch']) {
        if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1
      }
      if (a.pre.length === 0 && b.pre.length === 0) return 0
      if (a.pre.length === 0) return 1
      if (b.pre.length === 0) return -1
      const length = Math.max(a.pre.length, b.pre.length)
      for (let i = 0; i < length; i++) {
        const x = a.pre[i]
        const y = b.pre[i]
        if (x === undefined) return -1
        if (y === undefined) return 1
        const xNumeric = /^\d+$/.test(x)
        const yNumeric = /^\d+$/.test(y)
        if (xNumeric && yNumeric) {
          if (Number(x) !== Number(y)) return Number(x) > Number(y) ? 1 : -1
        } else if (xNumeric !== yNumeric) {
          return xNumeric ? -1 : 1
        } else if (x !== y) {
          return x > y ? 1 : -1
        }
      }
      return 0
    }

    /** The offered version while the update bridge reports one, normalized. */
    function offeredVersion(update, connection) {
      return isUpdateOffered(update, connection) ? normalizeVersion(update.version) : ''
    }

    /**
     * The newest known version newer than the installed one: the offered version from
     * the update bridge, the checked version from the official feed, or both.
     */
    function latestKnownTarget(update, connection, check, currentVersion) {
      const current = normalizeVersion(currentVersion)
      const candidates = [offeredVersion(update, connection)]
      if (check && check.status === 'done' && typeof check.version === 'string') candidates.push(normalizeVersion(check.version))
      let best = ''
      for (const candidate of candidates) {
        if (!candidate) continue
        if (current) {
          const order = compareVersions(candidate, current)
          if (order === undefined || order <= 0) continue
        }
        if (!best) {
          best = candidate
        } else {
          const order = compareVersions(candidate, best)
          if (order !== undefined && order > 0) best = candidate
        }
      }
      return best
    }

    function stripInline(text) {
      return String(text == null ? '' : text).replace(/<[^>]+>/g, '').replace(/\*\*/g, '').replace(/`/g, '').trim()
    }

    /**
     * Parse a GitHub release body into grouped sections. Release bodies are bilingual:
     * a Chinese section (anchored at an id starting with "cn") followed by an English one.
     * Only the Chinese section is rendered when an anchor exists, otherwise the whole body.
     */
    function parseReleaseBody(rawBody, language) {
      const raw = String(rawBody == null ? '' : rawBody).replace(/\r\n?/g, '\n')
      const compareMatch = /Full Changelog:\s*(\S+)/i.exec(raw)
      const compareUrl = compareMatch && /^https?:\/\//i.test(compareMatch[1])
        ? compareMatch[1].replace(/[)>.,]+$/, '')
        : undefined

      const navLine = /^\[[^\]]+\]\(#[a-z]{2}(?:-[^)]*)?\)(?:\s*\|\s*\[[^\]]+\]\(#[a-z]{2}(?:-[^)]*)?\))?\s*$/i
      const lines = raw.split('\n').filter((line) => !navLine.test(line.trim()))

      const sectionOf = (lang) => {
        const key = lang === 'zh' ? 'cn' : 'en'
        const anchor = new RegExp(`id=["']${key}(?:-[^"']*)?["']`, 'i')
        const start = lines.findIndex((line) => anchor.test(line))
        if (start < 0) return undefined
        const other = new RegExp(`id=["']${key === 'cn' ? 'en' : 'cn'}(?:-[^"']*)?["']`, 'i')
        const stop = lines.findIndex((line, index) => index > start && other.test(line))
        return lines.slice(start, stop >= 0 ? stop : lines.length)
      }
      // The UI language picks the section; the other language is the fallback for old bodies.
      const preferred = language === 'en' ? 'en' : 'zh'
      const segment = sectionOf(preferred) || sectionOf(preferred === 'zh' ? 'en' : 'zh') || lines

      const sections = []
      let section = { title: '', items: [] }
      let currentItem = -1
      const pushSection = () => {
        if (section.title || section.items.length > 0) sections.push(section)
        section = { title: '', items: [] }
        currentItem = -1
      }

      for (const rawLine of segment) {
        const line = rawLine.trim()
        if (!line) {
          currentItem = -1
          continue
        }
        if (/^Full Changelog:/i.test(line)) continue
        const htmlHeading = /^<h[1-6][^>]*>(.*?)<\/h[1-6]>$/i.exec(line)
        const mdHeading = htmlHeading ? null : /^#{2,4}\s+(.+)$/.exec(line)
        if (htmlHeading || mdHeading) {
          pushSection()
          section.title = stripInline(htmlHeading ? htmlHeading[1] : mdHeading[1])
          continue
        }
        const bullet = /^(?:[-*+]|\d+[.)])\s+(.+)$/.exec(line)
        if (bullet) {
          section.items.push(bullet[1].trim())
          currentItem = section.items.length - 1
          continue
        }
        if (currentItem >= 0 && /^\s{2,}\S/.test(rawLine)) {
          section.items[currentItem] = section.items[currentItem] + ' ' + line
          continue
        }
        section.items.push(line)
        currentItem = section.items.length - 1
      }
      pushSection()
      return { sections, compareUrl }
    }

    function renderInline(text, keyPrefix) {
      const input = String(text == null ? '' : text)
      const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<>()]+|@[A-Za-z0-9][A-Za-z0-9_-]*(?:\[bot\])?)/g
      const out = []
      let cursor = 0
      let index = 0
      let match
      while ((match = pattern.exec(input)) !== null) {
        if (match.index > cursor) out.push(input.slice(cursor, match.index))
        const token = match[0]
        const key = keyPrefix + (index++)
        if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
          out.push(h('strong', { key }, token.slice(2, -2)))
        } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
          out.push(h('code', { key, className: 'dun-inline-code' }, token.slice(1, -1)))
        } else if (token.startsWith('[')) {
          const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(token)
          out.push(link
            ? h('a', { key, className: 'dun-link', href: link[2], target: '_blank', rel: 'noopener noreferrer' }, link[1])
            : token)
        } else if (/^https?:\/\//i.test(token)) {
          out.push(h('a', { key, className: 'dun-link', href: token, target: '_blank', rel: 'noopener noreferrer' }, token))
        } else {
          out.push(h('span', { key, className: 'dun-mention' }, token))
        }
        cursor = pattern.lastIndex
      }
      if (cursor < input.length) out.push(input.slice(cursor))
      return out
    }

    // ----------------------------------------------------- network and cache ----

    function readCache() {
      try {
        const raw = globalThis.localStorage && globalThis.localStorage.getItem(CACHE_KEY)
        if (!raw) return undefined
        const data = JSON.parse(raw)
        if (!data || !Array.isArray(data.releases)) return undefined
        return {
          etag: typeof data.etag === 'string' ? data.etag : undefined,
          fetchedAt: typeof data.fetchedAt === 'number' ? data.fetchedAt : 0,
          releases: data.releases.filter((release) => release && typeof release.tag === 'string' && typeof release.body === 'string'),
        }
      } catch (error) {
        return undefined
      }
    }

    function writeCache(data) {
      try {
        if (globalThis.localStorage) globalThis.localStorage.setItem(CACHE_KEY, JSON.stringify(data))
      } catch (error) {
        // Storage can be unavailable or full; the in-memory store still works.
      }
    }

    async function githubFetch(url, etag) {
      const headers = { Accept: 'application/vnd.github+json' }
      if (etag) headers['If-None-Match'] = etag
      let response
      try {
        response = await fetch(url, { headers })
      } catch (error) {
        const failure = new Error('network')
        failure.kind = 'network'
        throw failure
      }
      if (response.status === 304) return { response, body: undefined }
      if (response.status === 403 || response.status === 429) {
        const failure = new Error('rate limited')
        failure.kind = 'rate'
        failure.status = response.status
        throw failure
      }
      if (!response.ok) {
        const failure = new Error(`HTTP ${response.status}`)
        failure.kind = 'http'
        failure.status = response.status
        throw failure
      }
      let body
      try {
        body = await response.json()
      } catch (error) {
        const failure = new Error('network')
        failure.kind = 'network'
        throw failure
      }
      return { response, body }
    }

    async function fetchReleases(cached) {
      const etag = cached && cached.etag
      const { response, body } = await githubFetch(RELEASES_URL, etag)
      if (response.status === 304 && cached && Array.isArray(cached.releases)) {
        const data = { etag: cached.etag, fetchedAt: Date.now(), releases: cached.releases }
        writeCache(data)
        return data
      }
      const releases = (Array.isArray(body) ? body : [])
        .filter((raw) => raw && !raw.draft && typeof raw.tag_name === 'string' && raw.tag_name.startsWith(TAG_PREFIX))
        .map(mapRelease)
      const data = {
        etag: response.headers.get('etag') || undefined,
        fetchedAt: Date.now(),
        releases,
      }
      writeCache(data)
      return data
    }

    async function fetchTagRelease(version) {
      try {
        const { body } = await githubFetch(`${API}/releases/tags/${TAG_PREFIX}${encodeURIComponent(version)}`)
        return body && !body.draft && typeof body.tag_name === 'string' ? mapRelease(body) : undefined
      } catch (error) {
        if (error && error.kind === 'http' && error.status === 404) return undefined
        throw error
      }
    }

    function classifyError(error) {
      if (error && typeof error.kind === 'string') {
        return { kind: error.kind, status: typeof error.status === 'number' ? error.status : undefined }
      }
      return { kind: 'network' }
    }

    function errorText(t, error) {
      if (!error) return ''
      if (error.kind === 'rate') return t('errorRate')
      if (error.kind === 'network') return t('errorNetwork')
      return t('errorHttp', { status: error.status === undefined ? '?' : error.status })
    }

    function readDesktopUpdates() {
      try {
        const carrier = globalThis.dshDesktop
        if (!carrier || carrier.protocolVersion !== 1) return undefined
        const updates = carrier.updates
        return updates && typeof updates.subscribe === 'function' ? updates : undefined
      } catch (error) {
        return undefined
      }
    }

    const NAVIGATION_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'])

    /**
     * Focus an automatic target (dialog open, focus return on close) without the outline.
     * Keyboard navigation or a focus move inside the page ends the suppression; leaving the
     * window keeps it so restoring the window still shows no ring, like the host's modal layer.
     */
    function focusWithoutRing(element) {
      if (!element || typeof element.focus !== 'function') return
      const stop = () => {
        element.removeAttribute('data-dun-automatic-focus')
        element.removeEventListener('blur', onBlur)
        element.removeEventListener('keydown', onKeyDown, true)
      }
      const onBlur = () => {
        // Minimizing or switching away from the window blurs the focused control
        // while the document loses focus. Keep the suppression across that so
        // restoring the window does not paint a ring on automatic focus; a focus
        // move inside the page releases it as usual.
        setTimeout(() => {
          if (typeof document === 'undefined' || document.hasFocus()) stop()
        }, 0)
      }
      const onKeyDown = (event) => {
        if (!event.isComposing && !event.ctrlKey && !event.altKey && !event.metaKey && NAVIGATION_KEYS.has(event.key)) stop()
      }
      element.setAttribute('data-dun-automatic-focus', '')
      element.addEventListener('blur', onBlur)
      element.addEventListener('keydown', onKeyDown, true)
      element.focus()
      if (!element.matches(':focus')) stop()
    }

    // ------------------------------------------------------------- store ----

    function createStore(initial) {
      let state = initial
      const listeners = new Set()
      return {
        getSnapshot() {
          return state
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set(patch) {
          state = Object.assign({}, state, patch)
          for (const listener of Array.from(listeners)) {
            try {
              listener()
            } catch (error) {
              console.error('[dsh-update-notes] store listener failed', error)
            }
          }
        },
      }
    }

    // ---------------------------------------------------------- styles ----

    const CSS = `
.dun-action-wrap { flex: none; display: flex; align-items: center; width: 100%; height: 42px; margin: 8px 0 0; }
.dun-action-wrap[data-wide="false"] { width: 36px; height: 36px; margin: 0; }
.dun-action { display: inline-flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 auto; height: 100%; padding: 0 10px 0 8px; border: none; border-radius: 12px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; cursor: pointer; overflow: hidden; text-align: left; }
.dun-action-wrap[data-wide="false"] .dun-action { flex: 0 0 36px; width: 36px; padding: 0; justify-content: center; border-radius: 50%; }
.dun-action:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dun-action-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dun-action-version { flex: none; margin-left: auto; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; white-space: nowrap; }
.dun-action:focus-visible, .dun-close:focus-visible, .dun-button:focus-visible, .dun-summary:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: -2px; }
[data-dun-automatic-focus]:focus, [data-dun-automatic-focus]:focus:focus-visible { outline: none; }

.dun-layer { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px; pointer-events: auto; }
.dun-mask { position: absolute; inset: 0; background: var(--dsw-alias-bg-mask-1); backdrop-filter: var(--dsw-mask-blur, blur(6px)); }
.dun-dialog { position: relative; z-index: 1; display: flex; flex-direction: column; width: min(660px, 100%); max-height: 100%; min-height: 0; overflow: hidden; border-radius: var(--dsw-radius-panel); background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-prominent); color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 22px; animation: dun-fade var(--ds-transition-duration) var(--ds-ease-in-out); }
.dun-dialog:focus { outline: none; }
.dun-header { flex: none; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 20px 24px 12px; }
.dun-heading { margin: 0; font-size: 16px; line-height: 24px; font-weight: 500; }
.dun-version-line { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.dun-version { font-size: 18px; line-height: 26px; font-weight: 600; }
.dun-badge { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 999px; background: var(--dsw-alias-button-ghost-active-fill); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 20px; white-space: nowrap; }
.dun-date { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.dun-sub { margin: 4px 0 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.dun-close { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: none; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dun-close:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dun-body { min-height: 0; overflow: auto; padding: 4px 24px 16px; }
.dun-range { margin: 0 0 12px; padding: 8px 12px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dun-section + .dun-section { margin-top: 14px; }
.dun-section-title { margin: 12px 0 6px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 18px; font-weight: 600; }
.dun-list { display: flex; flex-direction: column; gap: 6px; margin: 0; padding-left: 20px; }
.dun-item { overflow-wrap: anywhere; }
.dun-inline-code { padding: 1px 5px; border-radius: 5px; background: var(--dsw-alias-bg-module-platform); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; }
.dun-mention { color: var(--dsw-alias-label-secondary); }
.dun-link { color: var(--dsw-alias-link); font-size: 13px; text-decoration: none; }
.dun-link:hover { text-decoration: underline; }
.dun-compare { margin: 12px 0 0; }
.dun-empty { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.dun-state { margin: 8px 0 4px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dun-refreshing { margin: 0 0 10px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.dun-update-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; margin: 0 0 14px; padding: 10px 12px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); }
.dun-update-status { flex: 1 1 auto; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dun-error { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-md); }
.dun-error-title { margin: 0; font-weight: 600; }
.dun-error-text { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.dun-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
.dun-warning-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0 0 12px; padding: 8px 12px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dun-link-button { padding: 0; border: none; background: transparent; color: var(--dsw-alias-link); font: inherit; cursor: pointer; text-decoration: none; }
.dun-link-button:hover { text-decoration: underline; }
.dun-subheading { margin: 20px 0 6px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 18px; font-weight: 600; }
.dun-details { border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dun-summary { display: flex; align-items: center; gap: 8px; padding: 10px 2px; border-radius: var(--dsw-radius-sm); cursor: pointer; list-style: none; }
.dun-summary::-webkit-details-marker { display: none; }
.dun-summary:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dun-summary-version { font-weight: 500; }
.dun-chevron { margin-left: auto; color: var(--dsw-alias-label-tertiary); transition: transform var(--ds-transition-duration) var(--ds-ease-in-out); }
.dun-details[open] .dun-chevron { transform: rotate(180deg); }
.dun-details-body { padding: 0 2px 12px; }
.dun-footer { flex: none; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding: 12px 24px 16px; border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dun-footer-actions { display: flex; gap: 8px; margin-left: auto; }
.dun-button { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 12px; box-sizing: border-box; border: 0.5px solid var(--dsw-alias-border-l3); border-radius: 10px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 20px; text-decoration: none; cursor: pointer; }
.dun-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dun-button:disabled { opacity: 0.5; cursor: default; }
.dun-button:disabled:hover { background: transparent; }
.dun-button-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.dun-button-primary:hover { background: var(--dsw-alias-button-primary-hover); }
@keyframes dun-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .dun-dialog { animation: none; } .dun-chevron { transition: none; } }
`

    function NotesStyles() {
      return h('style', { 'data-dsh-update-notes': '' }, CSS)
    }

    function NotesIcon({ size }) {
      return h('svg', { viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': 'true', fill: 'none' },
        h('rect', { x: 1.75, y: 2.25, width: 12.5, height: 8.5, rx: 1.6, stroke: 'currentColor', strokeWidth: 1.25 }),
        h('path', { d: 'M5.5 13.25h5M8 10.75v2.5', stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round' }),
      )
    }

    function CloseIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': 'true', fill: 'none' },
        h('path', { d: 'M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      )
    }

    /**
     * External link that prefers DSH's own browser tab (the same default the chat
     * uses) and falls back to the system browser for modified clicks or when the
     * sidebar browser is unavailable.
     */
    function LinkAnchor({ href, className, openLink, children }) {
      return h('a', {
        className,
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        onClick: (event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          if (typeof openLink !== 'function') return
          event.preventDefault()
          openLink(href)
        },
      }, children)
    }

    // -------------------------------------------------------- components ----

    function UpdateNotesAction({ wide, t, useUpdateNotes, openNotes }) {
      const state = useUpdateNotes((value) => value)
      if (!state.desktop) return null
      const current = normalizeVersion(state.currentVersion)
      const target = latestKnownTarget(state.update, state.connection, state.check, current)
      const shown = target || current
      return h(React.Fragment, null,
        h(NotesStyles),
        h('div', { className: 'dun-action-wrap', 'data-wide': wide ? 'true' : 'false' },
          h('button', {
            type: 'button',
            className: 'dun-action',
            'aria-label': shown ? `${t('action')} v${shown}` : t('action'),
            title: wide ? undefined : shown ? `${t('action')} v${shown}` : t('action'),
            onClick: openNotes,
          },
          h(NotesIcon, { size: wide ? 16 : 18 }),
          wide ? h('span', { className: 'dun-action-label' }, t('action')) : null,
          wide && shown ? h('span', { className: 'dun-action-version' }, `v${shown}`) : null),
        ),
      )
    }

    function ReleaseBody({ t, release, language, openLink }) {
      const parsed = useMemo(() => parseReleaseBody(release && release.body, language), [release && release.body, language])
      if (parsed.sections.length === 0) return h('p', { className: 'dun-empty' }, t('empty'))
      return h('div', { className: 'dun-notes' },
        parsed.sections.map((section, index) => h('section', { key: index, className: 'dun-section' },
          section.title ? h('h3', { className: 'dun-section-title' }, section.title) : null,
          section.items.length > 0
            ? h('ul', { className: 'dun-list' }, section.items.map((item, itemIndex) => h('li', { key: itemIndex, className: 'dun-item' },
              renderInline(item, `r${index}-${itemIndex}-`))))
            : null,
        )),
        parsed.compareUrl
          ? h('p', { className: 'dun-compare' }, h(LinkAnchor, { className: 'dun-link', href: parsed.compareUrl, openLink }, t('compare')))
          : null,
      )
    }

    function CollapsedRelease({ t, release, language, openLink }) {
      const date = formatDate(release.publishedAt)
      return h('details', { className: 'dun-details' },
        h('summary', { className: 'dun-summary' },
          h('span', { className: 'dun-summary-version' }, `v${normalizeVersion(release.version)}`),
          release.prerelease ? h('span', { className: 'dun-badge' }, t('prerelease')) : null,
          date ? h('span', { className: 'dun-date' }, date) : null,
          h('span', { className: 'dun-chevron', 'aria-hidden': 'true' }, '\u25BE'),
        ),
        h('div', { className: 'dun-details-body' }, h(ReleaseBody, { t, release, language, openLink })),
      )
    }

    function UpdateNotesOverlay({ t, useUpdateNotes, useLocaleSnapshot, closeNotes, retryNotes, openLink, checkUpdates, startUpdate }) {
      const state = useUpdateNotes((value) => value)
      const localeSnapshot = useLocaleSnapshot((value) => value)
      const open = state.open === true
      const dialogRef = useRef(null)
      const copyTimer = useRef(undefined)
      const titleId = useId()
      const [copied, setCopied] = useState(false)

      const current = normalizeVersion(state.currentVersion)
      const check = state.check || { status: 'idle' }
      const target = latestKnownTarget(state.update, state.connection, check, current)
      const showingTarget = target !== ''
      const display = target || current
      const releases = state.releases || []
      const range = useMemo(() => buildRange(releases, display, current), [releases, display, current])
      const displayRelease = range.target
      const activeLocale = localeSnapshot && typeof localeSnapshot.active === 'string' ? localeSnapshot.active.toLowerCase() : 'zh'
      const notesLanguage = activeLocale.startsWith('zh') ? 'zh' : 'en'
      const displayUrl = displayRelease ? displayRelease.htmlUrl : (display ? githubTagUrl(display) : `https://github.com/${REPO}/releases`)

      const phase = state.update && typeof state.update.phase === 'string' ? state.update.phase : 'idle'
      const percent = state.update && typeof state.update.percent === 'number' ? Math.round(state.update.percent) : 0
      const busy = phase === 'downloading' || phase === 'verifying' || phase === 'installing'
      const checking = check.status === 'checking'
      const checkDisabled = busy || checking || phase === 'checking'
      let statusText = ''
      if (phase === 'downloading') statusText = t('downloading', { percent })
      else if (phase === 'verifying') statusText = t('verifying')
      else if (phase === 'installing') statusText = t('installing')
      else if (phase === 'checking' || checking) statusText = t('checking')
      else if (phase === 'ready') statusText = t('updateReady')
      else if (check.status === 'error') statusText = t('checkFailed')
      else if (showingTarget) statusText = t('available', { version: `v${target}` })
      else if (check.status === 'done') statusText = t('upToDate')
      else if (phase === 'error') statusText = t('updateError')
      let primary = null
      if (phase === 'ready') primary = { label: t('installRestart'), run: startUpdate }
      else if (!busy && phase !== 'checking') {
        if (showingTarget) primary = { label: t('startUpdate'), run: startUpdate }
        else if (phase === 'error') primary = { label: t('retry'), run: startUpdate }
      }

      useEffect(() => {
        if (open) return
        setCopied(false)
        if (copyTimer.current !== undefined) {
          clearTimeout(copyTimer.current)
          copyTimer.current = undefined
        }
      }, [open])

      useEffect(() => () => {
        if (copyTimer.current !== undefined) clearTimeout(copyTimer.current)
      }, [])

      useEffect(() => {
        if (!open) return undefined
        const previousFocus = document.activeElement
        const node = dialogRef.current
        focusWithoutRing(node)
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            closeNotes()
            return
          }
          if (event.key !== 'Tab' || !node) return
          const focusable = Array.from(node.querySelectorAll('a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'))
          if (focusable.length === 0) {
            event.preventDefault()
            node.focus()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          if (document.activeElement === node) {
            event.preventDefault()
            ;(event.shiftKey ? last : first).focus()
          } else if (!node.contains(document.activeElement)) {
            event.preventDefault()
            first.focus()
          } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          focusWithoutRing(previousFocus)
        }
      }, [open, closeNotes])

      const copyVersion = useCallback(() => {
        if (!display) return
        const text = `v${display}`
        const markCopied = () => {
          setCopied(true)
          if (copyTimer.current !== undefined) clearTimeout(copyTimer.current)
          copyTimer.current = setTimeout(() => {
            copyTimer.current = undefined
            setCopied(false)
          }, 2000)
        }
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(markCopied, () => {})
          }
        } catch (error) {
          // Clipboard access can be denied; the version stays visible in the header.
        }
      }, [display])

      if (!open) return null

      const checkLabel = checking || phase === 'checking' ? t('checking') : t('check')
      const bar = h('div', { className: 'dun-update-bar' },
        h('button', { type: 'button', className: 'dun-button', onClick: checkUpdates, disabled: checkDisabled }, checkLabel),
        h('span', { className: 'dun-update-status', role: 'status' }, statusText),
        primary ? h('button', { type: 'button', className: 'dun-button dun-button-primary', onClick: primary.run }, primary.label) : null,
      )

      let notes
      if ((state.status === 'loading' || state.refreshing) && !displayRelease) {
        notes = h('p', { className: 'dun-state', role: 'status' }, t('loading'))
      } else if (state.status === 'error' || (!displayRelease && state.error)) {
        notes = h('div', { className: 'dun-error', role: 'alert' },
          h('p', { className: 'dun-error-title' }, t('errorTitle')),
          h('p', { className: 'dun-error-text' }, errorText(t, state.error)),
          h('div', { className: 'dun-actions' },
            h('button', { type: 'button', className: 'dun-button', onClick: retryNotes }, t('retry')),
            h(LinkAnchor, { className: 'dun-button', href: displayUrl, openLink }, t('viewOnGithub')),
          ),
        )
      } else if (!displayRelease) {
        notes = h('div', { className: 'dun-error' },
          h('p', { className: 'dun-error-text' }, t('missing', { version: display ? `v${display}` : '' })),
          h('div', { className: 'dun-actions' },
            h('button', { type: 'button', className: 'dun-button', onClick: retryNotes }, t('retry')),
            h(LinkAnchor, { className: 'dun-button', href: displayUrl, openLink }, t('viewOnGithub')),
          ),
        )
      } else {
        const children = []
        if (state.refreshing) {
          children.push(h('p', { key: 'refreshing', className: 'dun-refreshing', role: 'status' }, t('refreshing')))
        }
        if (state.error) {
          children.push(h('div', { key: 'cached-warning', className: 'dun-warning-row', role: 'status' },
            h('span', null, t('cachedWarning')),
            h('button', { type: 'button', className: 'dun-link-button', onClick: retryNotes }, t('retry'))))
        }
        if (showingTarget && current && current !== target && range.currentFound && range.relation === 'newer') {
          children.push(h('p', { key: 'range', className: 'dun-range' },
            range.between.length > 0
              ? t('range', { current: `v${current}`, target: `v${target}`, count: range.between.length })
              : t('rangeSame', { target: `v${target}` })))
        }
        children.push(h(ReleaseBody, { key: 'target-notes', t, release: displayRelease, language: notesLanguage, openLink }))
        if (showingTarget && range.between.length > 0) {
          children.push(h('h3', { key: 'between-title', className: 'dun-subheading' }, `${t('between')} · ${range.between.length}`))
          for (const release of range.between) {
            children.push(h(CollapsedRelease, { key: release.tag, t, release, language: notesLanguage, openLink }))
          }
        }
        notes = h('div', null, children)
      }
      const body = h(React.Fragment, null, bar, notes)

      const header = h('div', { className: 'dun-header' },
        h('div', { style: { minWidth: 0 } },
          h('h2', { id: titleId, className: 'dun-heading' }, t('title')),
          display
            ? h('div', { className: 'dun-version-line' },
              h('span', { className: 'dun-version' }, `v${display}`),
              displayRelease && displayRelease.prerelease ? h('span', { className: 'dun-badge' }, t('prerelease')) : null,
              displayRelease && displayRelease.publishedAt
                ? h('span', { className: 'dun-date' }, t('published', { date: formatDate(displayRelease.publishedAt) }))
                : null)
            : null,
          showingTarget && current && current !== target
            ? h('p', { className: 'dun-sub' }, `${t('current')} v${current} \u2192 ${t('target')} v${target}`)
            : null,
        ),
        h('button', { type: 'button', className: 'dun-close', 'aria-label': t('closeDialog'), onClick: closeNotes }, h(CloseIcon)),
      )

      const footer = h('div', { className: 'dun-footer' },
        h(LinkAnchor, { className: 'dun-link', href: displayUrl, openLink }, t('viewOnGithub')),
        h('div', { className: 'dun-footer-actions' },
          display ? h('button', { type: 'button', className: 'dun-button', onClick: copyVersion }, copied ? t('copied') : t('copy')) : null,
          h('button', { type: 'button', className: 'dun-button dun-button-primary', onClick: closeNotes }, t('close')),
        ),
      )

      return h(React.Fragment, null,
        h(NotesStyles),
        h('div', { className: 'dun-layer', role: 'presentation' },
          h('div', { className: 'dun-mask', 'aria-hidden': 'true', onClick: closeNotes }),
          h('div', {
            ref: dialogRef,
            className: 'dun-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': titleId,
            'aria-busy': state.status === 'loading' || state.refreshing || checking ? 'true' : undefined,
            tabIndex: -1,
          }, header, h('div', { className: 'dun-body' }, body), footer),
        ),
      )
    }

    // -------------------------------------------------------------- apply ----

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-update-notes: dictionaries')

      const bridge = readDesktopUpdates()
      const store = createStore({
        desktop: bridge !== undefined,
        update: undefined,
        connection: undefined,
        check: { status: 'idle' },
        open: false,
        currentVersion: readClientVersion(),
        releases: undefined,
        etag: undefined,
        fetchedAt: 0,
        status: 'idle',
        error: undefined,
        refreshing: false,
      })

      let active = true
      let requestSeq = 0
      let stopUpdates
      if (bridge) {
        try {
          stopUpdates = bridge.subscribe((presentation) => {
            if (active && presentation) store.set({ update: presentation })
          })
        } catch (error) {
          console.error('[dsh-update-notes] cannot subscribe to the desktop update bridge', error)
        }
        if (typeof bridge.status === 'function') {
          Promise.resolve().then(() => bridge.status()).then(
            (presentation) => { if (active && presentation) store.set({ update: presentation }) },
            () => {},
          )
        }
      }
      ctx.effect(() => () => {
        active = false
        if (typeof stopUpdates === 'function') stopUpdates()
      }, 'dsh-update-notes: desktop update bridge')

      const connection = ctx.connection
      if (connection && connection.state && typeof connection.state.subscribe === 'function') {
        store.set({ connection: connection.state.getSnapshot() })
        const stopConnection = connection.state.subscribe(() => {
          if (active) store.set({ connection: connection.state.getSnapshot() })
        })
        ctx.effect(() => () => {
          if (typeof stopConnection === 'function') stopConnection()
        }, 'dsh-update-notes: connection state')
      }

      async function refresh(targetVersion) {
        const seq = ++requestSeq
        const snapshot = store.getSnapshot()
        const hasContent = !!(snapshot.releases && snapshot.releases.length > 0)
        const cached = hasContent
          ? { etag: snapshot.etag, fetchedAt: snapshot.fetchedAt, releases: snapshot.releases }
          : readCache()
        if (hasContent) store.set({ refreshing: true, error: undefined })
        else store.set({ status: 'loading', error: undefined })
        try {
          const data = await fetchReleases(cached)
          let releases = data.releases
          if (targetVersion && !releases.some((release) => normalizeVersion(release.version) === normalizeVersion(targetVersion))) {
            try {
              const extra = await fetchTagRelease(targetVersion)
              if (extra) releases = releases.concat([extra])
            } catch (error) {
              // The missing-release state still renders with its GitHub link.
            }
          }
          if (seq !== requestSeq) return
          store.set({
            releases,
            etag: data.etag,
            fetchedAt: data.fetchedAt,
            status: 'ready',
            error: undefined,
            refreshing: false,
          })
        } catch (error) {
          if (seq !== requestSeq) return
          const stillHasContent = !!(store.getSnapshot().releases && store.getSnapshot().releases.length > 0)
          store.set({
            status: stillHasContent ? 'ready' : 'error',
            refreshing: false,
            error: classifyError(error),
          })
        }
      }

      function openNotes() {
        const snapshot = store.getSnapshot()
        const cached = readCache()
        const hasCache = !!cached && Array.isArray(cached.releases) && cached.releases.length > 0
        const fresh = hasCache && Date.now() - cached.fetchedAt < TTL
        const currentVersion = readClientVersion() || snapshot.currentVersion
        const target = latestKnownTarget(snapshot.update, snapshot.connection, snapshot.check, currentVersion)
        const wanted = target || normalizeVersion(currentVersion)
        const wantedPresent = hasCache && wanted !== '' && cached.releases.some((release) => normalizeVersion(release.version) === wanted)
        store.set({
          open: true,
          currentVersion,
          releases: hasCache ? cached.releases : undefined,
          etag: cached ? cached.etag : undefined,
          fetchedAt: cached ? cached.fetchedAt : 0,
          status: hasCache ? 'ready' : 'loading',
          error: undefined,
          refreshing: false,
        })
        if (!fresh || !wantedPresent) void refresh(wanted)
      }

      function closeNotes() {
        store.set({ open: false })
      }

      function retryNotes() {
        const snapshot = store.getSnapshot()
        const target = latestKnownTarget(snapshot.update, snapshot.connection, snapshot.check, snapshot.currentVersion)
        const wanted = target || normalizeVersion(readClientVersion() || snapshot.currentVersion)
        if (wanted) void refresh(wanted)
      }

      let checkSeq = 0
      async function checkUpdates() {
        const seq = ++checkSeq
        store.set({ check: { ...store.getSnapshot().check, status: 'checking', error: undefined } })
        let channel = 'stable'
        try {
          const channels = bridge && bridge.channels
          if (channels && typeof channels.get === 'function') {
            const info = await channels.get()
            if (info && typeof info.channel === 'string' && ['stable', 'develop', 'nightly'].includes(info.channel)) channel = info.channel
          }
        } catch (error) {
          // Fall back to the default channel below.
        }
        try {
          const response = await fetch(`/dsh-update-notes/check?channel=${encodeURIComponent(channel)}`, {
            headers: { Accept: 'application/json' },
            cache: 'no-store',
          })
          if (!response.ok) throw Object.assign(new Error('check failed'), { kind: 'http', status: response.status })
          let data
          try {
            data = await response.json()
          } catch (error) {
            throw Object.assign(new Error('check failed'), { kind: 'format' })
          }
          if (!data || data.ok !== true || typeof data.version !== 'string' || data.version === '') {
            throw Object.assign(new Error('check failed'), { kind: 'format' })
          }
          if (seq !== checkSeq) return
          const current = normalizeVersion(readClientVersion() || store.getSnapshot().currentVersion)
          const candidate = normalizeVersion(data.version)
          const order = compareVersions(candidate, current)
          const newer = order === undefined ? candidate !== '' && current === '' : order > 0
          store.set({ check: { status: 'done', version: candidate, newer, channel, checkedAt: Date.now(), error: undefined } })
          if (newer) void refresh(candidate)
        } catch (error) {
          if (seq !== checkSeq) return
          store.set({ check: { status: 'error', version: undefined, newer: false, channel, checkedAt: Date.now(), error: classifyError(error) } })
        }
      }

      function startUpdate() {
        if (!bridge || typeof bridge.open !== 'function') return
        try {
          Promise.resolve(bridge.open()).catch(() => {})
        } catch (error) {
          console.error('[dsh-update-notes] cannot start the desktop update', error)
        }
      }

      function openLink(url) {
        if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return
        try {
          const tabs = ctx.get('sidebarRightTabs')
          const right = ctx.get('sidebarRight')
          if (right && typeof right.openTab === 'function' && tabs && typeof tabs.get === 'function' && tabs.get('browser') !== undefined) {
            right.openTab('browser', { params: { url } })
            closeNotes()
            return
          }
        } catch (error) {
          console.error('[dsh-update-notes] cannot open the sidebar browser', error)
        }
        try {
          window.open(url, '_blank', 'noopener,noreferrer')
        } catch (error) {
          // A missing OS URL handler makes this a no-op; the sidebar browser is the primary route.
        }
      }

      const sharedInject = () => ({
        hooks: { updateNotes: store, localeSnapshot: ctx.locale },
        openNotes,
        closeNotes,
        retryNotes,
        openLink,
        checkUpdates,
        startUpdate,
      })

      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action',
        id: 'update-notes',
        order: 30,
        locale: NS,
        inject: sharedInject,
      }, UpdateNotesAction))

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'update-notes-dialog',
        order: 100,
        locale: NS,
        inject: sharedInject,
      }, UpdateNotesOverlay))
    }

    return {
      inject: ['slots', 'locale', 'connection'],
      apply,
      __test: {
        normalizeVersion,
        compareVersions,
        latestKnownTarget,
        mapRelease,
        buildRange,
        parseReleaseBody,
        isUpdateOffered,
        formatDate,
        errorText,
      },
    }
  },
})
