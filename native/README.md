# 重建可选的本地文字助教

`reader.cpp` 是歌灯与 llama.cpp 之间的 Windows x64 适配层。Python 的 `teacher.py` 通过 ctypes 调用这个 DLL。它负责加载本机的 Qwen3 GGUF、在同一次任务内复用相同的输入前缀、按语法约束生成 JSON 并报告进度。普通跟练、日语听写和时间对齐均不调用这个 DLL。

## 编译

1. 安装 Visual Studio 2022 或 Build Tools，包含 MSVC x64、Windows SDK、C++ CMake 工具（CMake 3.24+ 和 Ninja）。建议把仓库放在较短的路径下，避免超出 Windows 路径限制。
2. 在仓库根目录的 PowerShell 中执行 `.\native\build-reader.cmd`。首次配置会获取约 41 MB 的 [llama.cpp b13304 源码包](https://codeload.github.com/ggml-org/llama.cpp/tar.gz/refs/tags/b13304)，校验 SHA-256，再编译 CPU 版本。上游源码和构建产物都放在 `native/build/`，请勿将该目录提交到仓库。
3. 在仓库根目录执行 `.\build.cmd --native-dll native/build/gedeng_reader.dll`，将重编的 DLL 放入新包。发布前请检查原生依赖是否包含编译目录或其他个人信息。

已有上游压缩包时，可在 PowerShell 中指定它的绝对路径并离线编译。

```powershell
$env:GEDENG_LLAMA_ARCHIVE = (Resolve-Path .\llama.cpp-b13304.tar.gz).Path
.\native\build-reader.cmd
```

无论在线还是离线，脚本只接受 SHA-256 为 `cc53715c61b890da95071f42ce35d8dcb923e7bcc64f9116d91ddf6531644b52` 的 tar.gz。版本对应的 [Git 提交](https://github.com/ggml-org/llama.cpp/tree/2dbf557c41a1969a54e1118c9db61c1617ad84b1) 供交叉核对。更新依赖请核查来源、API、构建选项和许可证，在新的构建目录复测。

## 验证

用 64 位 Python 在仓库根目录运行以下检查。仅测试加载与导出接口，无需下载模型。

```powershell
python -c "import ctypes, pathlib; d=ctypes.CDLL(str(pathlib.Path('native/build/gedeng_reader.dll').resolve())); print(d.gd_reader_supported(), d.gd_reader_open, d.gd_reader_go, d.gd_reader_close)"
```

输出开头的 `1` 表示 DLL 检测到了 AVX2 和 BMI2，`0` 表示不支持。应用还通过 NumPy 检查 AVX2、FMA3、F16C 和 SSE4.2。只有实际使用该助教才需要在歌灯里另装离线千问模型。使用时由 Python 端先校验模型，再把当前工作目录切换到模型根目录，调用 `gd_reader_open` 读取相对路径 `Models/Qwen3-4B-Q4_K_M.gguf`。

## 依赖边界与分发

- 本 DLL 静态链接 [llama.cpp / ggml](https://github.com/ggml-org/llama.cpp/blob/b13304/LICENSE) 的 CPU 实现。发布包含本 DLL 的改版时，请保留发行包「许可」目录中的 `llama-cpp.txt`、`llama-json.txt`、`ggml-cpu.txt` 和其他适用声明。模型权重另受其许可约束。
- Whisper 听写由 Python 和 CTranslate2 运行。2.2.0 使用 [CTranslate2 4.6.0 的 CPU 库源码](https://github.com/OpenNMT/CTranslate2/tree/617405f4b050e994e829d527da6caa0e0030afe7) 和 [oneDNN 3.6.2](https://github.com/uxlfoundation/oneDNN/tree/v3.6.2)。预编译库随基础运行包提供，不受本脚本影响。重建时需与 CPython 3.12 x64 对应的 CTranslate2 Python 扩展匹配。
- 2.2.0 的 CPU 库使用 MSVC Release，oneDNN 选用共享库、OMP 和 INFERENCE。CTranslate2 启用 `WITH_DNNL`，关闭 `WITH_MKL`、`WITH_CUDA` 和 `WITH_CUDNN`，使用 `OPENMP_RUNTIME=COMP`。开发听写规则、歌词匹配或词形讲解时，可以直接使用发行包中的这些依赖。
