# 利葛特的文明求索2

[**在三剑客直接试玩**](https://3swordsmen.com/wenming2/) · [开始河畔奠基](https://3swordsmen.com/wenming2/?view=play) · [进入行军地图](https://3swordsmen.com/wenming2/?view=valley) · [柳岸人家](https://3swordsmen.com/wenming2/?view=village) · [直达秋林](https://3swordsmen.com/wenming2/?view=forest) · [画质对比与实机截图](docs/夏朝地图画质对比.md)

**夏代网页版 0.2.4**　从[三剑客官网首页](https://3swordsmen.com/)的「文明求索2」卡片也可直接进入。网页版优先更新，离线桌面版保留 0.2.0。正式游戏开放夏代开局，保留随机河谷、人物志和三维图鉴。战争与朝代交接仍在设计中。

## 正式游戏 · 河畔奠基

点选河边的奠基者。先让劳作队开垦河畔肥地，还是先派他们勘察通往高地的小路？你只有一队人，必须等他们归来才能再派出。开局有 5 点行动点，每秒恢复 1 点，上限 5 点。

| 指令 | 消耗 | 结果 |
| --- | ---: | --- |
| 勘察 | 2 | 开通高地小路，解锁迁居 |
| 开田 | 3 | 手动点选坡下、河湾或近岸的一块荒地，劳作队逐垄翻土，完工出苗 |
| 疏沟 | 4 | 从坡脚向河岸开沟，完工后水道贯通 |
| 转移住户 | 3 | 每次把一户从河边护送到高地，共三户 |

![在三处河畔荒地中选一处开垦](docs/screenshots/web24-play.png)

打开菜单或切换到其他标签页时暂停。在同一页面返回主菜单再进入可接着玩，刷新页面会重新开始。需要重来时连点「重开」「确认重开」。

## 走近夏代村落

主菜单右上角选「看村落」，从水面望向苇湾。沿岸可见垂柳、晒网架和陶罐。点击左右箭头，可近看[茅顶农舍](https://3swordsmen.com/wenming2/?view=farm)、[织棚](https://3swordsmen.com/wenming2/?view=loom)和[望楼](https://3swordsmen.com/wenming2/?view=watch)。点「返回行军」可俯瞰渡口。

![柳岸人家，织棚、栈桥与垂柳](docs/screenshots/web23-village.png)

## 在渭河渡口试一次行军

从主界面进入「河谷行军」。初次打开使用种子「河洛」。地图默认不选中队伍。左键选中河卫，再右键点击对岸空地，观察他们如何绕开深水、从浅滩渡河。左键点空地、按中键或 Esc 取消选择，鼠标恢复箭头，河卫继续赶路。再派勘河人进山，两支队伍会同时移动。每支队伍有自己的行动力圆环，途中可以改道，体力不足时会自动休整。

在「游戏设置 → 按键」可更改选中、行军及两枚取消选择键。点按键位后按下鼠标键或键盘单键，重复键位会互换。点击「应用」保存到当前浏览器。键盘操作以鼠标指向的位置为准。触屏仍可点选队伍，再轻点地面行军。

![夏代河谷与行军路线](docs/screenshots/web24-march.png)

夏朝地图使用 120 × 80 的地形采样范围。地图连续显示，行军可以落在任意可通行的位置。「随机」重绘河流、山林、浅滩和聚落位置。输入相同种子可以重现同一张地图。

想走近渡口，点「观景」或按 V。拖动环视，滚轮或双指缩放，左右箭头切换景点。观景期间行军暂停，返回时恢复原视角。

网页版右上角点「看山」，在同一镜头切换花岗石峰、黄土塬、秦岭松山和丹霞赤壁。选「自然混合」可按山脊分布多种地貌。选中队伍后点「看队伍」，用左右箭头查看五种行军人物。点「观景」后向左两次可看议事大屋。

| 丹霞赤壁 | 河卫近景 |
| --- | --- |
| ![丹霞赤壁](docs/screenshots/web-red.png) | ![河卫与旗手](docs/screenshots/web-guard.png) |

![秋林深处](docs/screenshots/web23-forest.png)

## 夏代人物志

![人物志七人合览](docs/screenshots/xia-people.png)

大禹、伯益、涂山氏、有穷后羿、靡、女艾、杼分属不同的传说与历史叙事时期。人物志收录小传、典籍出处和地图导览入口。七人可分别进入三维图鉴，旋转模型或查看面部、背面和素模。造型、聚落和地图均为美术演绎。

| 人物志 | 三维图鉴 |
| --- | --- |
| ![有穷后羿小传](docs/screenshots/xia-roster.png) | ![有穷后羿三维展示](docs/screenshots/xia-gallery.png) |

## 从源码运行

建议使用 Node.js 24 与 npm。运行资源已在仓库内，无需建模密钥。首次安装依赖需要联网。

```sh
git clone https://github.com/hulitong-code/TreasureHuntOfCivilization2.git
cd TreasureHuntOfCivilization2/客户端/源码
npm install
npm test
cd ../..
node 客户端/打包/Web/build.cjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory 发布/wenming2
```

用浏览器打开[本地网页版](http://127.0.0.1:8080/)。如需离线桌面版，在仓库根目录执行 `cd 客户端/app && npm install && npm start`。

本次的 Windows 和 macOS 压缩包保存在本地。GitHub [v0.1.0](https://github.com/hulitong-code/TreasureHuntOfCivilization2/releases/tag/v0.1.0) 为早期美术预览，包含大禹与木耒，不包含随机河谷和新人物。

## 开发与协作

| 路径 | 内容 |
| --- | --- |
| [客户端说明](客户端/说明.md) | 操作、画质、测试和打包方法 |
| [客户端/app](客户端/app) | 桌面程序、界面、运行版模型及离线资源 |
| [客户端/源码](客户端/源码) | 可编辑的渲染、地图生成、寻路和模型压缩工具 |
| [网页版构建](客户端/打包/Web) | 构建三剑客网页，复用 4K 模型与未修改的贴图 |
| [客户端/测试](客户端/测试) | 派遣、开田、地图、按键和行军测试 |
| [人物与聚落提示词](客户端/美术/夏人物) | 新角色立绘与建模参考的美术说明 |
| [大禹资料](君主/大禹/模型说明.md) | 大禹和双齿木耒的制作说明 |
| [协作提示词](docs/协作提示词.md) | 给开发伙伴的仓库初始化与提交步骤 |

协作者请使用自己的 GitHub 账号。请勿提交本地密钥、`env.hlt.gen3d.local`、`发布/` 或依赖目录。网页使用 `node 客户端/打包/Web/build.cjs` 直接从源码构建。只有更新桌面版时才需要重建并提交 `客户端/app/scene.js`。

[剧情设计](剧情设计.md) 和 [王朝末局与传承设计](王朝末局与传承设计.md) 记录长期构想。当前客户端使用即时行军。

## 本地工具配置

可选的素材制作工具沿用 `env.hlt.gen3d.local` 中的变量名。三维建模使用 `TRIPO_API_KEY`、`MESHY_API_KEY`、`LUX3D_GLOBAL_API_KEY` 或 `HYPER3D_API_KEY`，音频工具使用 `ELEVENLABS_API_KEY` 或 `SUNO_API_KEY`。GitHub 认证优先使用个人系统凭据或 SSH，旧脚本可能使用 `GITHUB_KEY`。这些配置均无需复制给协作者或网页服务器。
