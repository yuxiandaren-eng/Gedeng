# 第三方权利与构建边界

原项目 © 2026 yuxiandaren-eng · [歌灯](https://github.com/yuxiandaren-eng/Gedeng)

[非商业协作许可](../LICENSE.md)的范围限于项目有权许可的材料。第三方许可授予的使用、商用、修改及再分发权利保留。下表供维护者定位文件，具体条件以原许可为准。

| 部分 | 随源码或发布包提供的声明 |
| --- | --- |
| 界面图标 | [Lucide / Feather 的 ISC、MIT 许可](../icon-licenses.txt)，覆盖 `web/icons.json` 中对应图标 |
| 分词、假名和罗马音 | [kuromoji.js、WanaKana、MeCab-IPADIC 署名与原许可](../assets/NOTICES.txt)和 [reader 重建说明](../reader/README.md) |
| 词典 | [Tomoshi 声明](tomoshi-notice.md)、[EDRDG](https://www.edrdg.org/edrdg/licence.html) 和 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans)。独立数据的署名、改动与导出方式见 README 和发行包「许可」目录 |
| 示例录音和图片 | [HTS Voice “Mei” 署名及合成过程](../assets/voice-credits.txt)和[素材说明](../NOTICE.md) |
| 翻译运行库 | [CTranslate2 许可](CTranslate2.txt)。项目为 Windows CPU 运行环境精简了 Python 入口，见 `engine/ct2/` |
| 其他运行库和模型 | [组件总表](../THIRD-PARTY.txt)、[本机助教构建](../native/README.md)，以及新包的 `许可/`、`Engine/` 下的许可证和来源记录 |

默认使用的 2.2.0 组件和版本由 [构建脚本](../scripts/build.py) 的哈希锁定。包中的 `许可/运行组件与源码获取.txt`、`许可/MPL-2.0.txt`、`Engine/Lib/onnxruntime/ThirdPartyNotices.txt` 说明 [ONNX Runtime 1.22.1](https://github.com/microsoft/onnxruntime/tree/v1.22.1) 与其 [Eigen 对应源码](https://github.com/eigen-mirror/eigen/tree/1d8b82b0740839c0de7f1242a3585e3390ff5f33)。修改相关文件后分发时应按其适用许可更新源码和获取方式。WebView2 SDK 的许可和通知从锁定的 NuGet 包提取，进入关于页，发行包保留 WebView2 许可文件。

切换运行库、增加数据或修改模型之前，核实该版本的许可和完整性，更新本目录、总表及构建时带入包内的声明。不能仅靠根目录许可替代上游许可。不要将用户的导入内容用于测试夹具或随仓库分发。
