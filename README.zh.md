# dsh-update-notes

[English](README.md) | 中文

给 DeepSeek Harness（DSH）桌面端侧栏底部加一个常驻的“版本与更新”入口：看当前版本或新版本的更新说明，手动检查更新，有更新时直接开始下载。

![版本与更新弹窗](docs/screenshot-dialog.png)

## 功能

- 侧栏底部“设置”上方常驻“版本与更新”按钮（小电脑图标；折叠成图标栏时只显示图标）。右侧在有新版本时显示目标版本号，否则显示当前版本号。仅桌面端显示；普通 Web 模式没有更新桥，不显示按钮。
- 弹窗里的“检查更新”通过插件的宿主半读取官方更新源（按当前渠道 stable / develop / nightly），显示“已是最新版”或“发现新版本 vX”。
- “开始更新”调用与侧栏“新版本”提示相同的桌面更新动作；弹窗随后跟随更新状态（下载百分比、校验、准备重启），就绪后按钮变成“安装并重启”。
- 更新说明来自官方 GitHub Releases（`dsh-v*` 标签）：有更新时显示目标版本及中间版本（默认折叠），没有更新时显示当前版本的说明；中英双语按界面语言取对应段落。
- 底部：“在 GitHub 查看 Release”“复制版本号”“关闭”。GitHub 链接优先在 DSH 内置浏览器标签页打开（和聊天里链接的默认行为一致），内置浏览器不可用时回退到系统默认浏览器。
- 更新说明一次 API 请求，带 ETag 条件请求、30 分钟 TTL 和 `localStorage` 缓存；失败时保留缓存并给出重试。

![在 DSH 内置浏览器里打开 GitHub Release](docs/screenshot-browser.png)

## 安装

在 DSH 的插件管理里选择“安装本地目录/添加插件”，指向本目录；或者：

```sh
dsh plugin --profile desktop add <本目录的绝对路径>
```

装好后下一次组合完成即可使用，不需要重启。卸载插件即恢复原状，本插件不改宿主文件。

## 兼容性

- 已在 DSH Desktop 0.3.0-rc.4（Windows x64）上开发和验证。
- `engines.dsh` 声明为 `>=0.3.0-rc.4 <0.4.0`；0.4.x 还没验证。
- 使用官方插槽 `sidebar.footer.action`（按钮）与 `shell.overlay`（弹窗），不替换任何内置界面。
- 检查更新读取的是 Windows x64 的官方源；其他平台会返回“检查失败”，不会乱猜版本。

## 网络与隐私

- 打开弹窗时会请求 `https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=100`，不携带任何账号凭据；结果缓存在本地 `localStorage` 的 `dsh-update-notes:releases:v1` 键下。未登录的 GitHub API 限流为每小时 60 次，条件请求命中 304 时不消耗额度。
- 点“检查更新”会请求本机 Host 的 `GET /dsh-update-notes/check?channel=…`，由插件的宿主半读取 `https://download.deepseek.com/dsh-desk/feeds/win-x64/<channel>.yml`；不发送任何凭据。

## 开发

插件没有构建步骤：`client.js` 直接通过 `window.__ModuleLoader__.load` 注册浏览器模块；`index.js` 是宿主半，在 Host 的 webServer 上注册 `/dsh-update-notes/check` 路由。改完任一文件后重装或重新启用一次插件即可。

跑测试（需要 Node 20+；Windows 桌面端可以用 `ELECTRON_RUN_AS_NODE=1` 运行）：

```sh
npm test
```

测试覆盖版本说明解析（中英两段、旧格式正文）、版本号比较与目标版本选择、更新状态判断、更新源 yml 解析，以及包清单和资源文件是否存在。它不会打开真实的 DSH 界面。

## 已知局限

- 只在 Windows x64 + DSH Desktop 0.3.0-rc.4 上验证过，浅色主题还没有实际看过。
- **不支持版本回退**：桌面更新器禁止降级（`allowDowngrade = false`），也没有安装指定版本的接口，所以本插件只做检查更新和启动官方更新流程。
- “开始更新”之后交给桌面更新器自己的流程，原生的提示窗口、进度窗口和重启时机都由 DSH 负责。

## 许可

MIT
