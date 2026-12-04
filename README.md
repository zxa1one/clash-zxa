# Clash ZXA

Clash ZXA 是基于 [Clash Party 2.0.5](https://github.com/mihomo-party-org/clash-party/releases/tag/v2.0.5) 的开源改进版，沿用 Mihomo 内核。这一版本修复了 macOS 上的订阅切换和菜单栏图标问题，并使用独立的数据目录，方便与原版并行使用。

[下载 Apple Silicon 安装包](https://github.com/zxa1one/clash-zxa/releases)，适用于 macOS 12 或更高版本。

项目沿用 [GPL-3.0 许可证](LICENSE)。

## 更新记录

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
