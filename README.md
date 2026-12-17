# Clash ZXA

Clash ZXA 是基于 [Clash Party 2.0.5](https://github.com/mihomo-party-org/clash-party/releases/tag/v2.0.5) 的开源代理客户端，沿用 Mihomo 内核。应用使用独立的数据目录，可以与原版并行使用。

## 下载与安装

[查看 v2.3.1 发布说明及全部下载](https://github.com/zxa1one/clash-zxa/releases/tag/v2.3.1)

| 系统                            | 安装包                                                                                                                                                                                                                  |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS 12 及以上 · Apple Silicon | [DMG 镜像](https://github.com/zxa1one/clash-zxa/releases/download/v2.3.1/clash-zxa-macos-2.3.1-arm64.dmg) · [PKG 安装包](https://github.com/zxa1one/clash-zxa/releases/download/v2.3.1/clash-zxa-macos-2.3.1-arm64.pkg) |
| Windows x64                     | [EXE 安装程序](https://github.com/zxa1one/clash-zxa/releases/download/v2.3.1/clash-zxa-windows-2.3.1-x64-setup.exe)                                                                                                     |
| Linux amd64                     | [DEB 安装包](https://github.com/zxa1one/clash-zxa/releases/download/v2.3.1/clash-zxa-linux-2.3.1-amd64.deb)                                                                                                             |

**在 Mac 上安装**　打开 DMG，双击里面的 PKG，按提示完成安装。也可以直接下载同一个 PKG，两者任选其一。安装程序需要管理员授权，以配置系统代理辅助服务和 TUN 权限。本版本未经 Apple 公证，macOS 可能会提示无法验证开发者。

## 界面预览

左侧选择功能，右侧查看详情。点击「网络」会先打开「网络信息」，可直接查看当前 IP、网络拓扑和延迟。以下截图使用演示数据。

![浅色外观下的代理模式、系统代理和虚拟网卡开关](images/mode-light.jpg)

### macOS 菜单栏

菜单栏默认只显示图标，点击即可查看实时网速、出口 IP 和网络延迟。蓝点表示系统代理，绿点表示虚拟网卡，红点表示两者同时开启。下图使用示例数据。

![macOS 菜单栏、应用图标与浅色和深色小窗](images/menu-mac.jpg)

<details>
<summary>查看深色外观下的网络信息</summary>

![深色外观下的网络信息和左侧网络菜单](images/network-dark.jpg)

</details>

项目代码沿用 [GPL-3.0 许可证](LICENSE)。派蒙图标取自[《原神》国区 App Store 页面](https://apps.apple.com/cn/app/id1467190251)，相关图标及商标权利归原权利人所有。本项目与米哈游无隶属关系。

## 更新记录

### v2.3.1 · 2026-12-18 00:12（北京时间）

- 侧栏和出站模式的选中框会随选择平滑移动。页面卡片依次出现，按钮按下、开关状态变化时增加视觉反馈。
- 放大代理模式和其他页面的白龙立绘，调整中英文标题、正文和数字的字重与间距，改善小窗口下的阅读体验。
- macOS 菜单栏网络小窗增加展开、流量曲线和刷新动效。系统开启「减少动态效果」时，停用这些新增动效。

### v2.3.0 · 2026-12-17 23:44（北京时间）

- macOS 默认左键打开菜单栏网络小窗，右键保留快捷菜单。小窗可查看出口 IP、所在地、实时上下行速率和最近 30 次采样曲线，支持隐藏 IP。
- 打开小窗时按「网络信息」页选定的来源查询出口信息，并测量 Google、Cloudflare 和 GitHub 的访问延迟。点击刷新可重新检测。
- 主界面换用新版白龙立绘，调整标题与正文字重，优化小窗口布局。macOS 的应用、Dock 和菜单栏改用派蒙图标，角标区分代理状态。

### v2.2.0 · 2026-12-16 22:36（北京时间）

- 银紫白龙主题支持浅色和深色外观，标题、菜单及状态文字加粗，提升可读性。
- 五个主分区改为左侧竖排导航，右侧加载所选页面。进入「网络」时默认显示「网络信息」。
- macOS Apple Silicon 新增 DMG 下载，构建时自动挂载镜像并核对其中的 PKG。

### v2.1.4 发布流程更新 · 2026-12-05 01:01（北京时间）

- 后续正式发布只上传 Windows x64 安装版、macOS Apple Silicon `.pkg` 和 Linux amd64 `.deb`。下载源码可使用 GitHub 自动生成的 **Source code (zip)**。

### v2.1.4 · 2026-12-05 00:32（北京时间）

- 修复 macOS 安装包的 Mihomo 权限配置和系统代理辅助服务注册
- 开启 TUN 时自动检查内核运行权限，需要时申请管理员授权并重启内核
- 主界面改用系统默认无衬线字体

- 构建产物命名统一为 `clash-zxa-*`（macOS / Windows / Linux）
- `typecheck` 脚本改为直接调用 `tsc`，避免嵌套 pnpm
- v2.1.1 Release 精简为三个安装包：`clash-zxa-macos-2.1.1-arm64.pkg`、`clash-zxa-windows-2.1.1-x64-setup.exe`、`clash-zxa-linux-2.1.1-amd64.deb`

### v2.1.3 · 2026-12-04 21:49

- 修复 macOS 菜单栏「在状态栏显示网速」失效（改版移除侧栏后，网速图标渲染逻辑改为常驻组件）

### v2.1.2 · 2026-12-04 21:36

- 开发模式（`out/main/index.js`）下 Dock 图标也显示小恐龙，本地调试时与正式版一致

### v2.1.1 · 2026-12-04 20:21

- 应用图标更换为谷歌像素小恐龙（macOS `.icns` / Windows `.ico` / Linux `png`）

### v2.1.0 · 2026-12-04 20:06

- 主界面重构为顶部五分区导航：代理模式 / 订阅管理 / 网络信息 / 其他 / 设置
- 代理模式页整合系统代理、虚拟网卡开关与规则 / 全局 / 直连出站模式
- 网络信息页整合代理组、规则与网络（当前 IP、网络拓扑、网络延迟）
- 其他页汇总连接、日志、用量、DNS 覆写、嗅探、覆写、外部资源、Sub-Store、内核设置
- 全局字体切换为楷体，主色由蓝色调整为绿色，左上角新增像素小恐龙与主题切换
- 设置页移除文档 / GitHub / Telegram 外链图标
- 提交：[`547e457`](https://github.com/zxa1one/clash-zxa/commit/547e457)
