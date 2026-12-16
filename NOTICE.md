# 展示材料的使用范围

[返回歌灯项目介绍](README.md)

本仓库用于展示歌灯 Windows 桌面项目。允许个人免费阅读、在本机浏览演示和运行误差核算，允许招聘人员及面试官为评估项目而查看、复核并分享本仓库链接。请优先分享链接，便于读者获取最新版本。

就发布者有权许可的展示文字、界面表达、页面和复算脚本，除上述用途、适用法律、第三方许可及平台条款另有规定外，保留其他权利。未经另行书面授权，不授予将上述受保护内容用于转售、广告、收费课程或打包进商业产品的权利。公开仓库依 [GitHub 服务条款 D 节](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#d-user-generated-content) 提供站内查看、Fork 等功能。

桌面程序适用[个人免费使用许可](PERSONAL-USE.txt)。主工程未公开。项目不限制他人独立实现类似功能，也不对测量事实、通用方法或第三方开放材料主张独占权。

## 截图与试验素材

- 两张截图来自歌灯 Windows 2.2.0 个人免费版的本机测试，展示项目自制《数灯》练习与日语短句。背景插画由 AI 生成，程序实现、设计与示例制作有 AI 辅助。
- 界面使用 [Lucide](https://lucide.dev/) 及其中源自 Feather 的图标。相应的 ISC 和 MIT 许可全文与署名见 [图标许可](icon-licenses.txt)。
- 日语解析使用 [kuromoji.js](https://github.com/takuyaa/kuromoji.js)、MeCab-IPADIC 与 [WanaKana](https://github.com/WaniKani/WanaKana)。截图中如涉及下列词典的衍生释义，该部分继续适用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans)，可按其条款再利用。歌灯对所选释义做了精简、读音规范化和索引调整。
  - This dictionary uses the JMdict dictionary file, the property of the Electronic Dictionary Research and Development Group (EDRDG), in conformance with the Group's licence.
  - JMdict © [Electronic Dictionary Research and Development Group](https://www.edrdg.org/edrdg/licence.html). Chinese gloss translations and derived data © Y1Z, [Tomoshi](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16).
- 对时验证使用项目编排的伴奏和合成朗读，调整了语速、停顿和音量。朗读使用 HTS Voice “Mei” (mei_normal.htsvoice), released by [MMDAgent Project Team](https://www.mmdagent.jp/), Copyright © 2009–2013 Nagoya Institute of Technology, Department of Computer Science，模型许可为 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。
- 本机语音处理使用 [Whisper small 转换版](https://huggingface.co/Systran/faster-whisper-small)、[CTranslate2](https://github.com/OpenNMT/CTranslate2) 和 [Silero VAD](https://github.com/snakers4/silero-vad)。仓库中的 CSV 只包含样例的句首时间记录。可运行的程序和自制练习见 [Releases](https://github.com/yuxiandaren-eng/Gedeng/releases/latest)。下载包内附许可与来源文件，不含私人曲库、第三方商业歌曲或用户账号。

组件名称仅用于说明来源。项目没有获得上述组织的官方背书。


[开放组件与其他依赖概览](THIRD-PARTY.txt)　·　[数据与联网说明](PRIVACY.txt)　·　[使用与授权咨询](https://github.com/yuxiandaren-eng/Gedeng/issues)
