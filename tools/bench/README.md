# 验证 Afterdot 整书导入、目录和续读

在项目根目录运行，输入文件放入 Git 忽略的 `artifacts/.work/books/`。脚本通过本机 `127.0.0.1:4212` 的独立 Vite 服务加载阅读器，在专用 Chromium 实例里阻断外站请求。结束时关闭实例和服务。书籍、截图和正文片段只用于本机验收。

## 准备测试书

| 本地文件 | 来源 | 内容 |
| --- | --- | --- |
| `11.epub` | [Project Gutenberg · Alice’s Adventures in Wonderland](https://www.gutenberg.org/ebooks/11) | 带图片的 EPUB 3 |
| `1342.epub` | [Project Gutenberg · Pride and Prejudice](https://www.gutenberg.org/ebooks/1342) | 带图片的 EPUB 3 |
| `2600.epub` | [Project Gutenberg · War and Peace](https://www.gutenberg.org/ebooks/2600) | 带图片的 EPUB 3 |
| `752.txt` | [青空文庫 · 坊っちゃん](https://www.aozora.gr.jp/cards/000148/card752.html) | 从带注音的 ZIP 提取原始 TXT，保留 Shift_JIS |
| `789.txt` | [青空文庫 · 吾輩は猫である](https://www.aozora.gr.jp/cards/000148/card789.html) | 从带注音的 ZIP 提取原始 TXT，保留 Shift_JIS |

## 运行回归

需要项目依赖和 Playwright Chromium，也可将 `SLREADER_CHROMIUM` 设为 Chromium 执行文件路径。默认使用 390 × 844 CSS 像素的阅读区域。可通过文件名指定一部分书。

```powershell
node tools/bench/reader.mjs 11.epub 789.txt
$env:BENCH_DEEP='1'
$env:BENCH_TOC='1'
node tools/bench/reader.mjs
$env:BENCH_DESKTOP='1'
node tools/bench/reader.mjs
```

- 默认测书籍检查、首屏、中间章、正文末章、首章、另一个章节和按 CFI 重开。
- `BENCH_DEEP` 额外测前后翻页、25%、50%、75% 跳转，再翻一页验证续读。
- `BENCH_TOC` 逐一进入完整目录的每个链接，检查目标、标题、图片和空白页。
- `BENCH_SHOTS` 保存各主要阶段的截图。完整报告保存在 `artifacts/.work/reader-bench/latest.json`，后续运行会覆盖。
- `BENCH_PROFILE` 单独分析 EPUB。每本预热一次，执行九次，输出各步骤耗时的中位数。默认选择三本 EPUB。使用新终端可恢复全部默认值。

## 如何读结果

常规测试从发起操作计时到定位完成、当前章节字体就绪、所有图片解码并经过两个渲染帧。页面切换用时包含翻页动画。测量在浏览器读取本地文件之后开始，覆盖阅读内核与书籍完整性检查。磁盘拷贝、设备原生界面和独立设备的性能应单独记录。

`BENCH_PROFILE` 的 `verify` 覆盖首个可读页面的探测和目录检查，`probeSanitize` 是探测内部的 DOMPurify 时间。`render` 测量首章本地资源及 HTML 处理，`renderSanitize` 是其中的净化时间。两个子步骤已经计入各自的总时长。

## 分析切章与难词提示耗时

把下文提及的 10636.epub 放在同一测试目录，使用生产构建。脚本启动回环地址 4214 的独立预览并拦截外站资源。结果写入 `artifacts/.work/reader-bench/<批次名>/`。同一批次、视口和阅读模式的再次运行会覆盖前一次结果。

```powershell
npm.cmd run build
$env:BENCH_DESKTOP=$null
$env:BENCH_SCROLL=$null
node tools/bench/chapters.mjs candidate
$env:BENCH_SCROLL='1'
node tools/bench/chapters.mjs candidate
```

脚本通过界面导入，在实际阅读器中使用 foliate-js 定位到从零计数的第 29 和 16 节，分别为索引与带地图的章节。对有提示和纯净阅读各预热一次、采样五次。对比时保持浏览器版本、书籍、视口及系统负载接近。

- `total` 从章节跳转到字体、图片解码和双帧等待结束。分阶段记录资源准备、iframe 加载、渲染、定位与后续等待。各项中位数独立计算。
- `layout` 和 `styles` 来自 Chromium 的累计计数器差值，与以上阶段重叠。`after` 用 TaskDuration 差值记录另一次进入索引后 1.5 秒的主线程任务时间，包含所有页面工作。
- `immediateMap` 与 `settledMap` 分别在索引完成上述等待后马上切章和再等 1.5 秒切章。`marks` 记录后一路径中索引的 CSS 难词提示范围数。成对比较可以发现延后执行的工作是否拖慢下一次交互。

## 检查 MOBI、AZW3 和混合版

样本放在 `artifacts/.work/books/`，文件名用编号和扩展名。Project Gutenberg 的 [11](https://www.gutenberg.org/ebooks/11)、[1982](https://www.gutenberg.org/ebooks/1982)、[34084](https://www.gutenberg.org/ebooks/34084)、[6130](https://www.gutenberg.org/ebooks/6130) 分别下载旧 Kindle 和 KF8 版，保存为 .mobi 和 .azw3。另用 [libmobi 测试样本](https://github.com/bfabiszewski/libmobi/tree/public/tests/samples) 中的 sample-ncx、sample-unicode-uncompressed、sample-unicode-huffdic 和 sample-cp1252 四份 MOBI，保留文件名。

```powershell
$env:BENCH_TOC='1'
node tools/bench/reader.mjs 11.mobi 11.azw3 1982.mobi 1982.azw3 34084.mobi 34084.azw3 6130.mobi 6130.azw3 sample-ncx.mobi sample-unicode-uncompressed.mobi sample-unicode-huffdic.mobi sample-cp1252.mobi
npm.cmd run build
$env:BENCH_DESKTOP=$null
node tools/bench/kindle.mjs
$env:BENCH_DESKTOP='1'
node tools/bench/kindle.mjs
```

`kindle.mjs` 用 4218 回环端口启动生产预览。脚本从界面导入 34084 和 6130 的两种格式，遍历可读节并解码图片，记录注音数量。通过阅读菜单进入 BOOK I.，点击 [40]、核对脚注内容及返回位置。保留报告及截图至 `artifacts/.work/kindle/`。

## 检查插图、脚注和图版

使用 Project Gutenberg 的 EPUB 3 插图版。文件仍放在 `artifacts/.work/books/`，按编号命名为 `6130.epub`、`10636.epub`、`12254.epub`。此测试单独使用本机 5183 端口。

| 样书 | 手动复查 |
| --- | --- |
| [《伊利亚特》](https://www.gutenberg.org/ebooks/6130) | 目录选 BOOK I.，点 ARGUMENT 旁的 [40]。滚至引文末尾后返回，标题应在原处。 |
| [《马可·波罗游记》卷一](https://www.gutenberg.org/ebooks/10636) | 在 PREFACE TO THIRD EDITION. 点 done me. 后的 [1]。在 BOOK FIRST. 检查海图和说明。 |
| [《家具插图史》](https://www.gutenberg.org/ebooks/12254) | 在扉页点 Interior of a French Chateau 开头的链接，查看独立图版后返回。 |

```powershell
$env:BENCH_DESKTOP=$null
node tools/bench/illustrated.mjs
$env:BENCH_DESKTOP='1'
node tools/bench/illustrated.mjs
```

检查 `artifacts/.work/illustrated/{phone,desktop}/` 下的截图与 JSON。脚本经界面导入，按章节定位后点击典型引用，断言原位返回、零额外查词浮层、零外网请求。再逐节验证图片尺寸、解码和溢出。切节耗时包括字体、图片解码和两个渲染帧。脚注与图版手动测试需要同时确认可读性和指向正确。
