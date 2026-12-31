import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseFeedDate, parseFeedVersion } from '../index.js'

const clientPath = fileURLToPath(new URL('../client.js', import.meta.url))
let definition
globalThis.window = {
  __ModuleLoader__: {
    load(value) {
      definition = value
    },
  },
}
new Function(readFileSync(clientPath, 'utf8'))()
assert.ok(definition, 'client.js registers a module')
assert.equal(definition.id, 'dsh-update-notes')

const moduleExports = definition.factory((name) => {
  if (name === 'react') return { createElement() { return null } }
  throw new Error(`unexpected require: ${name}`)
})
const { normalizeVersion, mapRelease, buildRange, parseReleaseBody, isUpdateOffered, compareVersions, latestKnownTarget } = moduleExports.__test

assert.equal(normalizeVersion('dsh-v0.4.0-alpha.3'), '0.4.0-alpha.3')
assert.equal(normalizeVersion('v1.2.3'), '1.2.3')
assert.equal(normalizeVersion(undefined), '')

const modern = `[中文](#cn-v0.4.0-alpha.3) | [English](#en-v0.4.0-alpha.3)

<h3 id="cn-v0.4.0-alpha.3">体验优化</h3>

- 改善长会话界面在输入、加载、切换侧栏时的流畅度。 @imccyu
- 修复上下文压缩摘要请求的问题。

### 问题修复

- 修复缓存失效问题。

<h3 id="en-v0.4.0-alpha.3">Improvements</h3>

- Improve responsiveness.

Full Changelog: https://github.com/deepseek-ai/deepseek-harness/compare/dsh-v0.4.0-alpha.2...dsh-v0.4.0-alpha.3`

const parsedModern = parseReleaseBody(modern)
assert.deepEqual(parsedModern.sections.map((section) => section.title), ['体验优化', '问题修复'])
assert.equal(parsedModern.sections[0].items.length, 2)
assert.equal(parsedModern.sections[1].items[0], '修复缓存失效问题。')
assert.ok(!parsedModern.sections.some((section) => section.items.some((item) => item.includes('Improve'))))
assert.equal(
  parsedModern.compareUrl,
  'https://github.com/deepseek-ai/deepseek-harness/compare/dsh-v0.4.0-alpha.2...dsh-v0.4.0-alpha.3',
)
const parsedModernEn = parseReleaseBody(modern, 'en')
assert.deepEqual(parsedModernEn.sections.map((section) => section.title), ['Improvements'])
assert.deepEqual(parsedModernEn.sections[0].items, ['Improve responsiveness.'])

const legacy = `[中文](#cn) | [English](#en)

<h3 id="cn">新增功能</h3>

* 支持设置卡片
* 支持长列表

### 问题修复

* 修复了一个问题

<h3 id="en">New Features</h3>

* Support settings cards`

const parsedLegacy = parseReleaseBody(legacy)
assert.deepEqual(parsedLegacy.sections.map((section) => section.title), ['新增功能', '问题修复'])
assert.deepEqual(parsedLegacy.sections[0].items, ['支持设置卡片', '支持长列表'])
assert.deepEqual(parsedLegacy.sections[1].items, ['修复了一个问题'])
assert.deepEqual(parseReleaseBody(legacy, 'en').sections.map((section) => section.title), ['New Features'])

const englishOnly = '### Bug Fixes\n\n- Fixed a thing.\n'
const parsedEnglish = parseReleaseBody(englishOnly)
assert.deepEqual(parsedEnglish.sections.map((section) => section.title), ['Bug Fixes'])
assert.equal(parseReleaseBody('').sections.length, 0)

const mapped = mapRelease({
  tag_name: 'dsh-v0.4.0-alpha.3',
  name: 'v0.4.0-alpha.3',
  body: '- x',
  published_at: '2026-12-26T16:13:57Z',
  html_url: 'https://example.invalid/release',
  prerelease: true,
})
assert.equal(mapped.version, '0.4.0-alpha.3')
assert.equal(mapped.prerelease, true)

const releases = [
  mapped,
  mapRelease({ tag_name: 'dsh-v0.4.0-alpha.2', body: '', prerelease: true }),
  mapRelease({ tag_name: 'dsh-v0.3.0-rc.5', body: '' }),
  mapRelease({ tag_name: 'dsh-v0.3.0-rc.4', body: '' }),
]
const range = buildRange(releases, '0.4.0-alpha.3', '0.3.0-rc.4')
assert.equal(range.target.tag, 'dsh-v0.4.0-alpha.3')
assert.deepEqual(range.between.map((release) => release.tag), ['dsh-v0.4.0-alpha.2', 'dsh-v0.3.0-rc.5'])
assert.equal(range.currentFound, true)
assert.equal(range.relation, 'newer')
assert.equal(buildRange(releases, '0.4.0-alpha.3', '0.4.0-alpha.3').between.length, 0)
assert.equal(buildRange(releases, '0.4.0-alpha.3', undefined).target.tag, 'dsh-v0.4.0-alpha.3')
assert.equal(buildRange(releases, '9.9.9', '0.3.0-rc.4').target, undefined)
const unknownCurrent = buildRange(releases, '0.4.0-alpha.3', '0.2.0')
assert.equal(unknownCurrent.currentFound, false)
assert.equal(unknownCurrent.relation, 'unknown')
const olderCurrent = buildRange(releases, '0.3.0-rc.5', '0.4.0-alpha.3')
assert.equal(olderCurrent.relation, 'older')
assert.equal(olderCurrent.between.length, 0)

assert.equal(isUpdateOffered({ phase: 'available', version: '0.4.0-alpha.3' }, 'connected'), true)
assert.equal(isUpdateOffered({ phase: 'idle' }, 'connected'), false)
assert.equal(isUpdateOffered({ phase: 'available' }, 'connected'), false)
assert.equal(isUpdateOffered({ phase: 'available', version: '0.4.0' }, 'disconnected'), false)
assert.equal(isUpdateOffered({ phase: 'installing', version: '0.4.0' }, 'disconnected'), true)

assert.equal(compareVersions('0.4.0-rc.2', '0.3.0-rc.4'), 1)
assert.equal(compareVersions('0.4.0-rc.2', '0.4.0'), -1)
assert.equal(compareVersions('0.4.0', '0.4.0-rc.2'), 1)
assert.equal(compareVersions('0.4.0-alpha.10', '0.4.0-alpha.2'), 1)
assert.equal(compareVersions('0.4.0-alpha.2', '0.4.0-beta.1'), -1)
assert.equal(compareVersions('1.2.3+build', '1.2.3'), 0)
assert.equal(compareVersions('not-a-version', '1.2.3'), undefined)

assert.equal(latestKnownTarget({ phase: 'available', version: '0.4.0-rc.2' }, 'connected', { status: 'idle' }, '0.3.0-rc.4'), '0.4.0-rc.2')
assert.equal(latestKnownTarget(undefined, 'connected', { status: 'done', version: '0.3.0-rc.4' }, '0.3.0-rc.4'), '')
assert.equal(latestKnownTarget({ phase: 'available', version: '0.4.0-rc.2' }, 'connected', { status: 'done', version: '0.4.1-alpha.1' }, '0.3.0-rc.4'), '0.4.1-alpha.1')
assert.equal(latestKnownTarget({ phase: 'idle', version: '0.4.0-rc.2' }, 'connected', { status: 'idle' }, '0.3.0-rc.4'), '')

assert.equal(parseFeedVersion('version: 0.4.1-alpha.1\nfiles:\n'), '0.4.1-alpha.1')
assert.equal(parseFeedVersion("version: '0.4.0'\n"), '0.4.0')
assert.equal(parseFeedVersion('files:\n'), undefined)
assert.equal(parseFeedDate("releaseDate: '2026-12-29T11:17:30.719Z'\n"), '2026-12-29T11:17:30.719Z')

// Bundle manifest and shipped resources.
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
assert.equal(pkg.name, 'dsh-update-notes')
assert.equal(pkg.license, 'MIT')
assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
assert.equal(pkg.dsh?.client?.platform, 'web')
assert.equal(pkg.scripts?.test, 'node test/parse.test.mjs')
assert.equal(pkg.engines?.dsh, '>=0.3.0-rc.4 <0.4.0')
for (const file of [
  'index.js', 'client.js', 'cordis.patch.yml', 'icon.svg',
  'README.md', 'README.zh.md', 'CHANGELOG.md', 'LICENSE',
  'docs/screenshot-dialog.png', 'docs/screenshot-browser.png',
  'locale/zh.json', 'locale/en.json',
]) {
  assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `missing ${file}`)
}
for (const [locale, title] of [['zh', '版本与更新'], ['en', 'Version & updates']]) {
  const meta = JSON.parse(readFileSync(new URL(`../locale/${locale}.json`, import.meta.url), 'utf8')).meta
  assert.equal(meta.title, title)
  assert.ok(typeof meta.description === 'string' && meta.description.length > 20)
}
const icon = readFileSync(new URL('../icon.svg', import.meta.url), 'utf8')
assert.ok(icon.startsWith('<svg') && icon.includes('</svg>'))
const englishReadme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
assert.ok(englishReadme.includes('docs/screenshot-dialog.png'))

console.log('ok: dsh-update-notes parse tests and bundle checks')
