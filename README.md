# 利葛特的文明求索2

<p align="center">
  <img src="docs/screenshots/01-main-menu.png" alt="《文明求索2》主界面：河谷晨曦" width="100%">
</p>

以中国历史为背景的回合制文明经营教育游戏。玩家在七章、从夏到清的朝代段落中建城、修路、通商、处理地方争端，经营方式决定旧朝怎样失去统治，也决定新朝接手时还能做多少事。

当前版本：**美术预览版 0.1.0**（Electron + Three.js，君主图鉴与主界面可运行，战役玩法尚未开放）。

## 游戏截图

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/02-emperor-gallery.png" alt="君主图鉴：大禹" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/03-dayu-closeup.png" alt="大禹模型近景" width="100%"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/04-graphics-settings.png" alt="画面设置" width="100%"></td>
  </tr>
</table>

> 以上为美术预览版 0.1.0 的实机画面：主界面、君主图鉴（大禹 3D 模型可旋转缩放）、画面设置。

## 仓库结构

| 目录 | 内容 |
| --- | --- |
| `客户端/` | Electron 客户端：`app/` 为可直接运行的版本，`源码/` 为可编辑的 Three.js 场景源码，`打包/` 为 Mac / Windows 打包脚本，`美术/` 为美术源文件 |
| `君主/` | 君主 3D 模型与制作资料（大禹模型、木耒道具、参考图、提示词） |
| `剧情设计.md` | 战役剧情、朝代交接与玩法设计 |
| `王朝末局与传承设计.md` | 王朝末期与跨朝传承的具体机制设计 |
| `docs/screenshots/` | README 展示用的实机截图 |
| `发布/` | 打包产物（App、Windows 压缩包、预览截图）。**不入库**，见下方说明 |

## 运行

- **Apple Silicon Mac**：从 [v0.1.0 Release](https://github.com/hulitong-code/TreasureHuntOfCivilization2/releases/tag/v0.1.0) 下载 `wenmingqiusuo2-v0.1.0-macos-arm64.zip`，解压后打开「文明求索2.app」。
- **Windows x64**：从同一 Release 下载 `wenmingqiusuo2-v0.1.0-windows-x64.zip`，解压后双击「文明求索2.exe」，保留旁边的运行库与 `resources` 目录。
- **开发**：进入 `客户端/app` 后运行 `npm start`（依赖 Electron）。

操作、画质设置与构建方法详见 [客户端说明](客户端/说明.md)；模型资料见 [大禹模型说明](君主/大禹/模型说明.md)。

## 关于 `发布/`

`发布/` 内的 App 与 Windows 压缩包含有 Electron 运行时，单文件超过 GitHub 的 100 MB 限制，因此不随仓库提交，已随 [v0.1.0 Release](https://github.com/hulitong-code/TreasureHuntOfCivilization2/releases/tag/v0.1.0) 发布。重新打包方法见 `客户端/说明.md`。

## 本地配置

根目录的 `env.hlt.gen3d.local`（已被 `.gitignore` 排除）存放本地 API 密钥，需要调用生成类工具时从这里读取 `KEY=VALUE`：

| 变量 | 用途 |
| --- | --- |
| `TRIPO_API_KEY` | Tripo 3D 模型生成 |
| `MESHY_API_KEY` | Meshy 3D 模型生成 |
| `LUX3D_GLOBAL_API_KEY` | 3D 生成 |
| `HYPER3D_API_KEY` | 3D 生成 |
| `ELEVENLABS_API_KEY` | ElevenLabs 语音合成 |
| `SUNO_API_KEY` | Suno 音乐生成 |
| `GITHUB_KEY` | GitHub 访问（已保存在系统钥匙串） |

**该文件严禁提交到任何仓库，也不要贴进日志、截图或公开文档。** 源文件、提示词与调用记录可以入库，密钥不行。

## 设计文档

- [剧情设计](剧情设计.md)
- [王朝末局与传承设计](王朝末局与传承设计.md)
- [客户端说明](客户端/说明.md)
