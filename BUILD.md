# 从源码编译歌灯

[返回主页](README.md) · [协作与改版](CONTRIBUTING.md) · [构建依赖和许可](licenses/CONTENTS.md)

## 第一次编译

面向 Windows 10 / 11 x64。将 main 分支源码解压到一个新的、较短、可写的目录，推荐普通用户运行。只需安装以下工具。

| 工具 | 用途 |
| --- | --- |
| [Python 3.11 或更高版本](https://www.python.org/downloads/windows/) | 只用标准库管理下载、校验、编译和打包。安装时让 `py -3` 或 `python` 在终端可用 |
| [Node.js 22 或 24 LTS](https://nodejs.org/) | 打包本地页面、生成图标、运行测试。常规构建无需 npm install |
| [Visual Studio 2022 或 Build Tools](https://visualstudio.microsoft.com/downloads/) | 选择「使用 C++ 的桌面开发」，包含 MSVC v143 x64/x86 工具和 Windows 10 或 11 SDK |
| [Visual C++ x64 运行库](https://learn.microsoft.com/zh-cn/cpp/windows/latest-supported-vc-redist/) 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) | 引擎自测及运行桌面程序需要。系统已有时可跳过 |

用 [GitHub 源码 ZIP](https://github.com/yuxiandaren-eng/Gedeng/archive/refs/heads/main.zip) 解压进入 `Gedeng-main`，或用 Git 获取。

```powershell
git clone https://github.com/yuxiandaren-eng/Gedeng.git
Set-Location Gedeng
```

在包含 `build.cmd` 的目录用 PowerShell 执行以下命令。不要在下载的压缩包内直接双击。

```powershell
.\build.cmd
```

最后出现 `Built:` 和 SHA-256 表示打包完成。输出位于 `dist/Gedeng-community-2.2.1-dev-Windows-x64.zip`。完整解压到新的可写目录，运行其中的 `Gedeng/Gedeng.exe`。请勿只复制 `build/Gedeng.exe`，它旁边没有配套引擎。

默认包不需要自备歌曲、账号、密钥、额外模型或内部测试版。打开《数灯》选一句，按 G 跟练，按 L 单句循环。切换 E 后第二遍应静音并继续亮字。再试用「试用素材」中的人声混音和无时间双语词本。

## 构建时使用的公开依赖

首次运行从 GitHub 和 NuGet 共下载约 55 MB，保存到 `.cache/`，每次使用前比对完整 SHA-256。没有通过校验的文件不能用于构建。下载受限时，可在能联网的机器上手动下载下列两个文件，按表中名称存放。

| 缓存文件名和下载地址 | SHA-256 |
| --- | --- |
| [Gedeng-Windows-x64.zip](https://github.com/yuxiandaren-eng/Gedeng/releases/download/v2.2.0/Gedeng-Windows-x64.zip) | `c11c4190704a9afa1f84e22c9127a583986b0e8f6dcff35853433de6d2a616ce` |
| [webview2.nupkg](https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg) | `5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa` |

```powershell
.\build.cmd --offline
# 也可以让多个检出目录共用同一份依赖
.\build.cmd --offline --cache ..\dependencies
```

请保留这两个依赖的离线副本。仓库没有镜像第三方安装包。若上游文件变化，请先核实来源、版本和许可，不要跳过哈希检查。

### 源码与复用范围

1. `scripts/build.py` 从上述固定版本取出第三方二进制运行库、嵌入式 CPython、许可、已发布的练习素材、插画和词典资源。它只读取旧 EXE 的固定数据，不运行旧 EXE。脚本不会读取本机曲库、测试账号或其他版本安装目录。
2. `reader/runtime.js` 和 `web/` 中的规则、UI 和播放逻辑由当前检出打包。`scripts/pack.cjs` 生成本地 HTML。根据 `desktop/app.rc` 嵌入新页面，用本地 MSVC 从 `desktop/` 重新编译宿主。
3. 用验证后的嵌入式 Python 将 `engine/` 下的入口和业务模块编译为新字节码，替换 CTranslate2 精简入口。旧版顶层 Python 业务模块不进入新包。
4. 默认保留已发布的可选千问 CPU 适配 DLL。修改它时请按[原生模块说明](native/README.md)重编。第三方推理库仍使用预编译版。此流程不从零训练模型，也不要求开发者重新构建所有第三方库。
5. 运行测试后，从本次新建的临时目录组装、复读校验 ZIP，写出同名 `.sha256`。每次换编译器或环境，包的字节可能变化。

## 开发与复测

| 命令 | 适用场景 |
| --- | --- |
| `.\build.cmd --prepare` | 仅准备页面和跑前端测试，不调用 MSVC |
| `node tests/web.cjs` | 双语时间标签、估时、同句跟练、接唱和循环 |
| `node tests/grammar.cjs` | 准备页面后对 20 条自制例句做词形、读音和邀请语气检查 |
| `node reader/test.cjs build/reader --reference` | 比对原版词典和分词结果 |
| `python check.py` | 复算[既有对时实验](ENGINEERING.md)的时间误差，不重新听写 |
| `.\build.cmd --reader-dir build/reader-custom` | 使用[从上游数据重建](reader/README.md)的 reader.js 和 study-lexicon.json.gz |
| `.\build.cmd --native-dll native/build/gedeng_reader.dll` | 使用自己编译的本地助教适配 DLL |

完整构建另跑 `tests/worker.py`，从新包的临时引擎目录验证模型清单、拒绝未授权联网、运行库加载和重复句定位。自测不发送用户内容。联网客户端、可选模型推理和第三方服务计费需按需单独测试。只指定自己信任的本地扩展和分词脚本。

### 常见问题

- `py` 选错解释器时，在仓库根目录用 `python -B -X utf8 scripts/build.py` 运行。可附加相同的命令行参数。
- 找不到 `cl.exe` 或 `rc.exe` 时，检查 Visual Studio Installer 里的 C++ x64 工具和 Windows SDK。单独安装 VS Code 不包含这些工具。
- 若出现文件占用或路径过长，请关闭同一输出目录里的程序，再从新的短路径构建。不要把个人曲库放进源码目录。
- 修改存储、联网或费用逻辑时，同步修改 [数据说明](docs/DATA.md) 和 [随包说明](docs/FIRST-RUN.txt)。协作版默认使用独立于 2.2.0 的数据位置。多个改版长期并存时，应为不同分支区分桌面类名、互斥量、数据目录和前端存储名称。
- 只分发 `dist` 生成的干净 ZIP。不要分享整份工作目录。若自己的原生库嵌入了编译机路径，请换用中性目录重编并复核。
