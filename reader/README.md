# 日语分词、罗马音与日中词典

在仓库根目录执行下列命令。正常构建使用 2.2.0 附带的已发布数据，改读音规则只要编辑 `reader/runtime.js`。修改词典筛选或分词成本时，可以从固定上游版本重新生成数据。

## 使用已发布的词典

需要 Python 3.11+，自测需要 Node.js 22+。把[原版 2.2.0](https://github.com/yuxiandaren-eng/Gedeng/releases/tag/v2.2.0) 解压到本地，例如 `build/release`。如果用主构建脚本准备过资源，可直接使用它的输出目录。

```powershell
python reader/recover.py build/release/Gedeng/Gedeng.exe build/reader
node reader/test.cjs build/reader --reference
```

脚本先核对整个 EXE 的 SHA-256，再从自带页面中分别读取带署名的第三方 JS、IPADIC 词法表和日中词典。程序不会运行输入的 EXE。三份资源分别校验并缓存在输出目录的 `reader-assets/`。后续只用缓存即可离线重建。

```powershell
python reader/recover.py --cached build/reader
node reader/test.cjs build/reader
```

两种命令都会重新读取当前 `runtime.js`，写入 `reader.js` 和 `study-lexicon.json.gz`。若缓存损坏，重新执行上面的首次命令。缓存和产物请放在版本控制之外。

## 从上游数据重建

以下流程独立于 EXE。需要 Python 3.11+、Node.js 24 和 npm。请使用单独的输出目录，避免默认流程覆盖修改过的词典。

1. 在 [Tomoshi 词典数据 v2026-11-16](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16) 下载 `tomoshi-dict-open.db.zst`（约 90 MB）到 `build/`。准备约 2 GB 临时磁盘空间。若已有同版本解压后的 SQLite 文件，可以传入 `.db`。
2. 在仓库根目录运行下列命令。npm 仅用于从原始词法库生成分词资源。`lexicon.py` 只使用 Python 标准库，解压 Zstandard 时调用 Node.js 内置解码器，并核对压缩文件和 SQLite 文件的 SHA-256。
3. 将输出的两份文件一起传入应用打包步骤。修改规则后运行不带 `--reference` 的测试，检查实际变化。

```powershell
npm ci --prefix reader --ignore-scripts --no-audit --no-fund
node reader/build.cjs build/reader-custom
python reader/lexicon.py build/tomoshi-dict-open.db.zst build/reader-custom
node reader/test.cjs build/reader-custom --reference
.\build.cmd --reader-dir build/reader-custom
```

### 代码入口与检验

- `build.cjs` 读取 392,128 条分词记录，按词形排序，生成词性、活用、转移开销和未知词类别等查找表。它保留 Apache、IPADIC 和 MIT 声明。
- `runtime.js` 提供 `window.kanaEngine(text)`、`analyze(text)` 和 `morphemes(text)`。后两个是函数对象上的方法。行内 JavaScript 会被嵌入 HTML，避免插入脚本闭合标签。
- `lexicon.py` 先选择常见简体中文释义，然后加入词类、读音和自他动词索引。未改动的参考版有 136,788 个词形及 30,406 条附加索引。
- `test.cjs` 复核助词读音、数量词、旧字形、活用、混合文本及词典字段。参数 `--reference` 还要求解压后的日中词典与 2.2.0 完全一致。不同压缩库产生的 gzip 字节可能不同。

| 2.2.0 参考对象 | SHA-256 |
| --- | --- |
| Tomoshi 的 .zst | `793d26a8963bff8b4dc39e83190d6f1608449f25aa5a8b5f9163c44e8c39b684` |
| reader.js | `eefeccef49fd6ad2c0aad292490e64ae99a0990237173bca1561f354cb23b66f` |
| 日中词典解压后的 JSON | `2c8a50bd4c627c9a1f5c9efb3663637cca2b0cea20efdfbff551f3bf21867687` |

## 第三方来源与维护

- [kuromoji.js 0.1.2](https://github.com/takuyaa/kuromoji.js) 的三个 Viterbi 模块按 [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) 使用，已合并并移除 CommonJS 导入和导出。MeCab-IPADIC 2.7.0-20070801 © Nara Institute of Science and Technology，沿用独立的 IPADIC 条件，包括 ICOT 无担保声明。读音表经过重排、压缩及少量补充。
- [WanaKana 5.3.1](https://github.com/WaniKani/WanaKana)，MIT，© WaniKani Community Github。两种构建都在 `reader.js` 头部保留上游许可和署名，发布时请保留。
- This dictionary uses the JMdict dictionary file, the property of the Electronic Dictionary Research and Development Group (EDRDG), in conformance with the Group’s licence. [JMdict 与许可](https://www.edrdg.org/edrdg/licence.html) © EDRDG。[Tomoshi 中文释义和衍生数据](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16) © Y1Z。歌灯选取部分条目、精简并调整中文释义，规范读音并生成检索索引。独立日中词典和改编索引按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans) 分享。再分发时请保留署名、来源、许可及修改说明，遵守相同方式共享条件。应用自身的非商业限制不改变第三方许可授予的权利。
- 发布时保留完整的许可目录及应用内署名入口，特别是 EDRDG 文档和 Tomoshi 上游声明。独立发布词典也需要随附相应声明。维护期间每季度和每次发布前检查上游数据及许可并定期更新。更新时同步调整 `lexicon.py` 中的输入摘要、参考测试摘要、数据版本、来源与修改记录，并用新输出重建。保留 2.2.0 缓存校验可供旧版本复算。
