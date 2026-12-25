# 利葛特的文明求索2

以中国历史为背景的回合制文明经营教育游戏。玩家在七章、从夏到清的朝代段落中建城、修路、通商、处理地方争端，经营方式决定旧朝怎样失去统治，也决定新朝接手时还能做多少事。

当前版本：**美术预览版 0.1.0**（Electron + Three.js，君主图鉴与主界面可运行，战役玩法尚未开放）。

## 仓库结构

| 目录 | 内容 |
| --- | --- |
| `客户端/` | Electron 客户端：`app/` 为可直接运行的版本，`源码/` 为可编辑的 Three.js 场景源码，`打包/` 为 Mac / Windows 打包脚本，`美术/` 为美术源文件 |
| `君主/` | 君主 3D 模型与制作资料（大禹模型、木耒道具、参考图、提示词） |
| `剧情设计.md` | 战役剧情、朝代交接与玩法设计 |
| `王朝末局与传承设计.md` | 王朝末期与跨朝传承的具体机制设计 |
| `发布/` | 打包产物（App、Windows 压缩包、预览截图）。**不入库**，见下方说明 |

## 运行

- **Apple Silicon Mac**：从 [v0.1.0 Release](https://github.com/hulitong-code/TreasureHuntOfCivilization2/releases/tag/v0.1.0) 下载 `wenmingqiusuo2-v0.1.0-macos-arm64.zip`，解压后打开「文明求索2.app」。
- **Windows x64**：从同一 Release 下载 `wenmingqiusuo2-v0.1.0-windows-x64.zip`，解压后双击「文明求索2.exe」，保留旁边的运行库与 `resources` 目录。
- **开发**：进入 `客户端/app` 后运行 `npm start`（依赖 Electron）。

操作、画质设置与构建方法详见 [客户端说明](客户端/说明.md)；模型资料见 [大禹模型说明](君主/大禹/模型说明.md)。

## 关于 `发布/`

`发布/` 内的 App 与 Windows 压缩包含有 Electron 运行时，单文件超过 GitHub 的 100 MB 限制，因此不随仓库提交，已随 [v0.1.0 Release](https://github.com/hulitong-code/TreasureHuntOfCivilization2/releases/tag/v0.1.0) 发布。重新打包方法见 `客户端/说明.md`。

## 本地配置

`env.hlt.gen3d.local` 存放本地 API 密钥，已被 `.gitignore` 排除，**不要提交到任何公开仓库**。

## 设计文档

- [剧情设计](剧情设计.md)
- [王朝末局与传承设计](王朝末局与传承设计.md)
- [客户端说明](客户端/说明.md)
