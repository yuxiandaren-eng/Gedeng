# 歌灯 · GeDeng

**把一首日语歌变成可以逐句跟练的词本。** 听一句，跟一句。点开唱不懂的那个词，看看它在这句里为什么这么用。

### [下载 Windows x64 个人免费版 ↓](https://github.com/yuxiandaren-eng/Gedeng/releases/latest/download/Gedeng-Windows-x64.zip)

[版本与更新](https://github.com/yuxiandaren-eng/Gedeng/releases/latest)　·　[下载校验文件](https://github.com/yuxiandaren-eng/Gedeng/releases/latest/download/SHA256SUMS.txt)　·　[2.2.0 使用许可](PERSONAL-USE.txt)　·　[反馈问题](https://github.com/yuxiandaren-eng/Gedeng/issues)

Windows 10 / 11 64 位。完整解压 `Gedeng-Windows-x64.zip` 到本机可写文件夹，打开 `Gedeng.exe`。请保留同级的 `Engine` 等目录。源码开发请选择下方 main 分支。旧 v2.2.0 标签的 Source code 只含当时的展示资料。

## 自己编译或接着开发

[下载 main 源码 ZIP](https://github.com/yuxiandaren-eng/Gedeng/archive/refs/heads/main.zip)　·　[从零构建](BUILD.md)　·　[协作许可](LICENSE.md)　·　[贡献与改版](CONTRIBUTING.md)

**main 为 2.2.1-dev 非商业源码协作版。** 允许修改、提交补丁、独立维护和免费发布改版。分发时保留原项目署名和许可，注明非官方身份、改版发布者与变更。禁止商用。第三方组件按各自许可使用。

在 Windows x64 安装 Python 3.11+、Node.js 22+、Visual Studio 2022 C++ 桌面开发工具和 Windows SDK。解压源码，在含 `build.cmd` 的目录打开 PowerShell。

```powershell
.\build.cmd
```

首次构建下载并校验两个公开依赖，约 55 MB。完成后将 `dist/` 中新生成的 ZIP 整包解压，打开 `Gedeng.exe`。缓存齐全后可用 `.\build.cmd --offline`。无需登录、API Key、私人歌曲或大模型权重。

| 想改什么 | 从哪里读起 |
| --- | --- |
| 双语 LRC、无时间词本和重复副歌 | [歌词解析](web/parse.js) · [时间估算](web/align.js) · [文本对时](engine/align_text.py) |
| 跟练、接唱、重复和歌声控制 | [练习状态](web/drill.js) · [播放器](web/player.js) |
| 读音、活用和词典 | [分词与罗马音](reader/README.md) · [活用分析](web/inflection.js) |
| 本机听写和可选联网翻译 | [工作进程](engine/worker.py) · [语音](engine/listen.py) · [服务接口](engine/cloud.py) |
| Windows 窗口、保存位置和打包 | [桌面程序](desktop/app.cpp) · [存储](engine/storage.py) · [构建](scripts/build.py) |

![《数灯》实机画面。罗马音在日文上方，开着单句循环，用六成原声音量练习第二句。](practice.png)

## 先练一句

打开自带的《数灯》，点右侧一句歌词，按 **G** 跟练。听完原声，歌灯会回到同一句。想自己唱一遍就按 **E** 接唱，想反复练同一句就按 **L** 开启单句循环。

| 你手上的材料 | 从「导入歌曲」开始 |
| --- | --- |
| 音频和有时间的 LRC | 同时选中音频与词本。核对预览，生成练习。 |
| 音频和没时间的日文／双语歌词 | 可先快速估时。安装听写模型后，可按人声重新对时，保留自己的原文和翻译。 |
| 只有日语音频 | 在「AI 助教 → 离线模型」安装日语听写与对时模型，约 484 MB。导入 FLAC、MP3 或 WAV，日文留空，选择本机识别。听写完成后逐句复听。 |

空格播放或暂停，左右键换句，**R** 重听，**L** 切换单句循环。拖长音、伴唱和同音词都可能让机器听错。请以实际听到的内容为准，必要时手动调整句首、句尾和日文。

## 看懂正在唱的词

比如「一緒に食べませんか」。这里的「ません」有否定形式，整句话却常常是在邀请对方一起吃饭。点一下「食べません」，就能看到原形、活用过程和语气提示。也可以把自己的解释存进生词本。

![词形课实机画面。选中「食べません」，查看从「食べる」到礼貌否定形式的变化。](grammar.png)

## 中文可以怎么来

- **自己的译文**　直接随词本导入。注音、查词和跟练都能在本机使用。
- **本机补译**　另装约 491 MB 的日中翻译模型，之后可以断网使用。其他大型模型按需要选择。
- **ChatGPT 网页手动回填**　在「AI 助教 → ChatGPT 网页与手动导入」复制提问，自行在网页发送，再把完整 JSON 回答粘回歌灯。支持直译、意译和校对建议。每组最多 12 句，可沿用同一段网页对话。歌灯不接管账号、不读取浏览器会话，不代用订阅额度。
- **自备 API**　自行选择支持的文字服务、密钥和模型，确认后自动处理。第三方可能按你的账户计费。歌灯不从中收费。

音频听写和对时在本机完成。在线文字处理默认关闭。向第三方发送文字前，请确认有权分享。详见[数据与联网说明](PRIVACY.txt)。

## 下载前后

首次打开用自带练习就能试，不需要歌灯账号或大型模型。个人发行版未做商业代码签名。建议核对下载来源，在下载目录运行以下 PowerShell 命令，把结果与同一版本的 `SHA256SUMS.txt` 第一行比较。

```powershell
Get-FileHash -LiteralPath ".\Gedeng-Windows-x64.zip" -Algorithm SHA256
```

如果系统提示缺少运行环境，可从微软获取 [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) 和 [Visual C++ x64 运行库](https://learn.microsoft.com/zh-cn/cpp/windows/latest-supported-vc-redist/)。遇到异常警告请先停下核对，不要关闭系统安全保护。更新前请备份曲库和练习。

## 项目与使用范围

歌灯的跟练流程、词形讲解、听写校对、逐句对时和桌面界面由本项目设计，开发与插画有 AI 辅助。

- 主分支源码及其构建适用[歌灯非商业协作许可](LICENSE.md)，公开源码并保留非商业限制。
- [原版 2.2.0 下载包](https://github.com/yuxiandaren-eng/Gedeng/releases/tag/v2.2.0)继续适用其[随附许可](PERSONAL-USE.txt)。请勿将旧包换名后另发。
- 个人曲库、导入的音频、歌词、翻译以及第三方组件的权利不因软件发布而改变。社区构建有独立的[数据与联网说明](docs/DATA.md)。

分词、读音和识别使用 kuromoji.js、MeCab-IPADIC、WanaKana、Whisper、Silero VAD 等。JMdict © EDRDG 与 Tomoshi © Y1Z 的衍生日中词典可独立导出，按 CC BY-SA 4.0 使用。所有外部组件保留各自许可与权利，完整声明随下载包提供。

[技术与复算说明](ENGINEERING.md)　·　[开放组件及其他依赖](THIRD-PARTY.txt)　·　[展示材料和署名](NOTICE.md)　·　[使用帮助](START-HERE.txt)

反馈时请描述操作步骤和系统版本。公开 Issues 中请勿上传密钥、私人录音、个人资料或无权公开的歌词。
