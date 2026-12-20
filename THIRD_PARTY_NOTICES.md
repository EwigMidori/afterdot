# 第三方及素材声明

## Afterdot 原创内容

项目的原创程序源代码按 [MPL-2.0](LICENSE) 发布。分发可执行程序时，应提供对应的 MPL 源代码获取方式。项目上游源代码位于 https://github.com/EwigMidori/afterdot 。

Afterdot、句末名称、应用标志、图标及官方品牌视觉素材的权利由原权利人保留。MPL-2.0 的源代码许可不包含品牌授权。独立分发衍生应用时，请采用自己的名称及标志。

## 离线词典

| 资源 | 来源与许可 |
| --- | --- |
| 英汉词典（public/dicts/en） | [ECDICT](https://github.com/skywind3000/ECDICT)，MIT，Copyright (c) 2025 Linwei。详见 [许可全文](public/dicts/en/LICENSE.txt)。 |
| 日汉词典（public/dicts/ja） | [中文维基词典](https://zh.wiktionary.org/) 贡献者，经 [Kaikki.org / Wiktextract](https://kaikki.org/zhwiktionary/) 提取。改编数据采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。 |
| 日英词典（public/dicts/ja-en） | [英文维基词典](https://en.wiktionary.org/) 贡献者，经 [Kaikki.org / Wiktextract](https://kaikki.org/dictionary/Japanese/index.html) 提取（2026-10-01 dump，2026-10-30 提取，Wiktextract `19f9a30`）。改编数据采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)，详见 [许可与重建说明](public/dicts/ja-en/LICENSE.txt)。 |
| JLPT 分级 | Jonathan Waller 的 [JLPT 资料](https://www.tanos.co.uk/jlpt/) 和 [Bluskyo/JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary)，详见 [日语词典署名与许可](public/dicts/ja/LICENSE.txt)。 |

英语数据经过筛选和释义缩减，按词根、变形、词频及等级整理。日语（日汉、日英）数据经过筛选、释义整理，并结合日语索引补充读音、变形与 JLPT 分级；日汉数据还包含简体转换，日英数据包含拼写变体归并与多读音常用词原创释义。分片数据保留对应来源的许可。

## 字体

| 字体 | 许可 |
| --- | --- |
| [Source Serif 4](https://github.com/adobe-fonts/source-serif) | SIL OFL 1.1，随 @fontsource/source-serif-4 分发的 [许可全文](public/licenses/SourceSerif4-OFL.txt) |
| [Literata](https://github.com/googlefonts/literata) | SIL OFL 1.1，[许可全文](public/fonts/Literata-OFL.txt) |
| [Noto Serif JP](https://github.com/google/fonts/tree/main/ofl/notoserifjp) | SIL OFL 1.1，[许可全文](public/fonts/NotoSerifJP-OFL.txt) |

系统字体及读者自行导入的字体由其供应者的相应许可约束。

## 内置样书

| 作品 | 作者与版本 |
| --- | --- |
| Alice’s Adventures in Wonderland（1865） | Lewis Carroll（1832–1898）；全本及节选来自 [Project Gutenberg #11](https://www.gutenberg.org/ebooks/11)。 |
| Pride and Prejudice（1813） | Jane Austen（1775–1817）；节选来自 [Project Gutenberg #1342](https://www.gutenberg.org/ebooks/1342)。 |
| The Great Gatsby（1925） | F. Scott Fitzgerald（1896–1940）；节选来自 [Project Gutenberg #64317](https://www.gutenberg.org/ebooks/64317)。 |
| 坊っちゃん（1906） | 夏目漱石（1867–1916）；全本来自 [青空文庫 作品番号 752](https://www.aozora.gr.jp/cards/000148/card752.html)。 |
| The Sea at Nine / 九時の海 | Afterdot 英、日原创学习样书。原创配套译文、词汇及语法数据随项目发布。 |

Project Gutenberg 的上述英文原作在美国属于公有领域，使用时参照各地区版权期限。英文文本移除了电子书平台附文及商标标记。青空文庫日文原作保留制作者署名；详细版本、整理方式及使用说明见 [SOURCES.txt](public/classics/SOURCES.txt)。原创学习样书、配套释义和教材数据采用项目的 MPL-2.0。

## 软件依赖

JavaScript 直接及传递运行依赖的完整许可证见 [javascript-dependencies.txt](public/licenses/javascript-dependencies.txt)。foliate-js 内嵌的 zip.js 和 fflate 也保留 [BSD-3-Clause](public/licenses/zip.js-LICENSE.txt) 与 [MIT](public/licenses/foliate-fflate-LICENSE.txt) 许可。DOMPurify 按其 Apache-2.0 选项使用。

Rust、原生宿主和各平台构建依赖在 Cargo.lock 与 Android Gradle 文件中声明。分发原生程序时，须随实际构建目标保留所包含组件的许可与署名。依赖更新时应同步更新许可声明。
