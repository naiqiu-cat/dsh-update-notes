# dsh-update-notes

[English](README.md) | 中文

给 DeepSeek Harness（DSH）桌面端加一个“版本详情”入口：左下角出现“新版本”提示时，在侧栏底部“设置”上方多一行按钮，点开就能看这个版本的更新说明，不用再去官网翻。

![版本详情弹窗](docs/screenshot-dialog.png)

## 功能

- 桌面端提示有可更新版本时，在侧栏底部显示“版本详情”按钮（折叠成图标栏时只显示图标）；没有更新时不显示，普通 Web 模式没有更新桥，也不显示任何界面。
- 弹窗里显示目标版本的新增功能、体验优化、问题修复、其他变更等分组说明，以及发布日期和预发布标记。
- 如果当前版本到目标版本之间还跨了多个版本，会把这些中间版本的说明列在下面，默认折叠。
- 底部提供“在 GitHub 查看 Release”“复制版本号”“关闭”。GitHub 链接会优先在 DSH 的内置浏览器标签页里打开（和聊天里链接的默认行为一致），内置浏览器不可用时回退到系统默认浏览器。
- 说明来自官方仓库 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) 的 GitHub Releases（`dsh-v*` 标签），正文是中英双语，按界面语言取对应的一段（中文界面取中文，其余取英文）。GitHub API 单次拉取，带 ETag 条件请求、30 分钟 TTL 和 `localStorage` 缓存；拉取失败时优先显示缓存并在顶部给出重试，没有缓存则给出重试和 GitHub 链接。

![在 DSH 内置浏览器里打开 GitHub Release](docs/screenshot-browser.png)

## 安装

在 DSH 的插件管理里选择“安装本地目录/添加插件”，指向本目录；或者：

```sh
dsh plugin --profile desktop add <本目录的绝对路径>
```

装好后下一次组合完成即可使用，不需要重启。卸载插件即恢复原状，本插件不改宿主文件。

## 兼容性

- 已在 DSH Desktop 0.3.0-rc.4（Windows）上开发和验证。
- `engines.dsh` 声明为 `>=0.3.0-rc.4 <0.4.0`；0.4.x 还没验证，等升级后再放宽。
- 使用官方插槽 `sidebar.footer.action`（按钮）与 `shell.overlay`（弹窗），不替换任何内置界面。

## 网络与隐私

打开弹窗时会请求 `https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=100`，不携带任何账号凭据；结果缓存在本地 `localStorage` 的 `dsh-update-notes:releases:v1` 键下。未登录的 GitHub API 限流为每小时 60 次，条件请求命中 304 时不消耗额度。

## 开发

插件没有构建步骤：`client.js` 直接通过 `window.__ModuleLoader__.load` 注册浏览器模块，`index.js` 是空的宿主半。改完 `client.js` 后重装或重新启用一次插件即可。

跑测试（需要 Node 20+；Windows 桌面端可以用 `ELECTRON_RUN_AS_NODE=1` 运行）：

```sh
npm test
```

测试覆盖版本说明解析（中英两段、旧格式正文）、跨版本范围计算、更新状态判断，以及包清单和资源文件是否存在。它不会打开真实的 DSH 界面。

## 已知局限

- 只在 Windows + DSH Desktop 0.3.0-rc.4 上验证过，浅色主题还没有实际看过。
- 开发时会话里宿主窗口拦截了模拟输入，因此“复制版本号”、Esc 关闭、展开中间版本这几项是按标准和宿主模式实现并经评审的，没亲手点过。

## 许可

MIT
