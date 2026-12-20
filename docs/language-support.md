# 语言支持、备份升级与系统分享

本文记录 Afterdot `0.4.2` 在公开仓库内的语言模型、词典资源、v1 备份升级以及系统打开和分享书籍流程。

## 统一语言选择（X 与 Y）

Afterdot 将用户需要选择的语言统一为两个维度（实现见 `src/language/pairs.ts`、`src/language/courses.ts` 和 `src/onboarding/LanguageChoices.tsx`）：

| 维度 | 字段 | 作用 | 首批支持 |
| --- | --- | --- | --- |
| 界面与解释语言 X | `explanationLanguage` | 菜单、设置、提示、词典释义、句译、语法讲解、复习卡释义 | `zh-Hans`、`en` |
| 目标语言 Y | `profile` | 原著书架、分词、词形、发音、熟词与学习进度 | `en`、`ja` |

当前 `supportsPair` 开放以下组合：

- `zh-Hans → en`：简体中文界面与释义学习英语
- `zh-Hans → ja`：简体中文界面与释义学习日语
- `en → ja`：英语界面与释义学习日语（`0.4.0` 重点交付语言对）

切换 `X` 时，应用会以新文档重新初始化界面文案和课程标签；书籍、阅读位置、书签、熟词以及间隔复习历史按目标语言档案保留，词条按 `(X, Y)` 记录解释语言并区分归属。

## 离线词典与日英词典构建

当前公开仓库已包含以下词典资源：

- `public/dicts/en`：英汉词典（ECDICT，MIT）
- `public/dicts/ja`：日汉词典（中文维基词典贡献者，经 Kaikki.org / Wiktextract 提取，CC BY-SA 4.0，含 JLPT 分级）
- `public/dicts/ja-en`：日英词典（英文维基词典贡献者，经 [Kaikki.org / Wiktextract](https://kaikki.org/dictionary/Japanese/index.html) 提取，CC BY-SA 4.0，已合入 `0.dat`–`63.dat`、`bounds.dat` 与 `LICENSE.txt`）

日英词典来源与构建方式（依据 `public/dicts/ja-en/LICENSE.txt` 与 `tools/lexicon/build-ja-en.mjs`）：

- 来源：英文维基词典（English Wiktionary）贡献者，经 [Kaikki.org / Wiktextract](https://kaikki.org/dictionary/Japanese/index.html) 提取
- 许可：CC BY-SA 4.0
- 数据版本：2026-10-01 dump，2026-10-30 提取，Wiktextract `19f9a30`
- 加工说明：筛选词条与义项、合并英语释义、提取假名读音、归并拼写变体、为多读音常用词补充原创释义，并从 `public/dicts/ja/levels.dat` 复用词元、活用形与 JLPT 分级（索引署名见 `public/dicts/ja/LICENSE.txt`）
- 权威许可文件：`public/dicts/ja-en/LICENSE.txt`
- 重建命令（在 `core/` 目录安装依赖且存在 `public/dicts/ja/levels.dat` 后执行）：

```sh
curl -fL https://kaikki.org/dictionary/Japanese/kaikki.org-dictionary-Japanese.jsonl.gz -o ja-en.jsonl.gz
node tools/lexicon/build-ja-en.mjs ja-en.jsonl.gz
```

`build-ja-en.mjs` 省略参数时默认读取 `artifacts/.work/data/ja-en.jsonl.gz`，输出 64 个 gzip JSON 分片（`0.dat`–`63.dat`）及 `bounds.dat` 至 `public/dicts/ja-en/`。上游下载 URL 会随快照滚动，需保留本地快照以复现相同构建，并在刷新数据时同步更新 `LICENSE.txt` 中的日期与提取器提交号。词条总数随筛选规则和快照变化，本文不固定具体数值。

## v1 备份升级与数据兼容

整机备份格式已升级为 v2（`src/backup/lib/manifest.ts`），导出文件为 `afterdot.json`（`version: 2`），同时保留对 v1 ZIP 备份的读取和导入能力。

- **v1 导入兼容**：读取 `version: 1` 备份时，系统为 `preferences`、`words` 和查询缓存 `cache` 赋予默认解释语言 `explanationLanguage: 'zh-Hans'`，目标语言 `profile` 沿用原档案；保留原书 ID、书签、阅读位置、熟词、FSRS 复习记录与原始书籍文件。
- **校验规则**：v2 备份必须显式包含 `explanationLanguage`；v1 仅允许 `zh-Hans`；所有语言对必须通过 `supportsPair` 校验。
- **大小与条目上限**：备份整包上限 512 MB，最多包含 2046 本书（含档案与清单条目共 2048 项），单本书上限 128 MB，档案与缓存合计上限 32 MB。
- **本地存储升级**：浏览器端 IndexedDB（`afterdot-library`）已升至版本 2（`src/library/storage/indexed.ts`），升级事务会保留书籍文件和阅读位置，并为既有词条补齐 `explanationLanguage: 'zh-Hans'`。

## 通过系统分享书籍

原生端通过 `src-tauri/src/shared_books/` 及前端 `src/share/` 提供从系统分享面板自动接收书籍的流程。

0.4.1 实现无需确认的自动接收与入库。0.4.2 将 iOS 分享扩展匹配范围收至多个受支持附件，单本使用原有文档打开入口，并增加多文件分享回执、改进主应用的导入结果。

### 用户流程

1. 在 iOS 从系统文件管理器或支持文档打开的来源选择单本书，使用「用 Afterdot 打开」进入主程序；多本书使用系统分享扩展。`tools/ios/share.mjs` 的激活规则匹配多个受支持附件。各来源应用提供的打开与分享选项可能不同。Android 及桌面保持各自系统打开或分享入口。
2. 原生接收端将书籍写入最近一次使用的语言书架目录（`shared-books/.profile` 记录的 `en` 或 `ja`）。首次使用且尚未选择语言时，文件暂存在 `shared-books/unassigned/`，用户进入主程序选定语言后自动归属入库。
3. iOS 分享扩展（`ShareViewController`）显示保存成功、重复、部分失败或失败，以及文件名或数量详情；全部成功或重复时在前台可见约 1.6 秒后自动收起（VoiceOver 模式为 5 秒）。部分或全部失败时显示具体原因和「关闭」按钮。
4. 主程序打开或回到前台后，自动监听 `focus`、`pageshow`、`visibilitychange` 与 `shared-books` 事件，调用 `shared_list` 分批读取并直接导入对应书架，无需手动点击「导入」或「完成」。单本的系统文档打开入口直接触发上述步骤。
5. 完成后底部提示显示成功、重复或错误状态，按书架汇总结果，单次成功导入一本时显示文件名。若发生临时存储错误，保留暂存副本并显示「重试」按钮。提示计时在应用进入后台时暂停，回到前台可查看结果。

### 现有约束

- 单次最多接收 **10** 本文件；每个书架待处理上限为 **100** 本或 **512 MiB**。
- 支持格式：**EPUB**、**TXT**、**MOBI**、**AZW3**（校验文件扩展名与文件头魔数）。
- 单本文件上限：**32 MiB**。
- 暂存的未完成临时文件（`.part-*`）超过 **24 小时**（`86400` 秒）自动清理；已完成的待入库书籍会保留至主程序消费完成。
- 安全边界：原生接收端以 `<id>--<name>` 原子重命名写入收件箱并加目录锁串行化写入，WebView 仅获得不透明 ID，不接收原始文件路径；分块读取大小为 **512 KiB**。
- 平台代码现状：仓库已包含 iOS Share Extension（`src-tauri/ios-share/`、`src-tauri/src/ios_share.rs`、`tools/ios/share.mjs`）、Android 收件箱（`BookInbox.kt`、`SharedBooks.kt`）及 Rust 插件实现。

## 仓库实现与测试覆盖

以下表格列出当前工作区已落地的实现、自动化测试文件以及待完成的跨平台真机验收事项：

| 模块 | 当前工作区已落地内容 | 已有自动化测试 | 待完成验收 |
| --- | --- | --- | --- |
| 统一语言选择（X / Y） | `src/language/pairs.ts`、`src/language/courses.ts`、`src/onboarding/LanguageChoices.tsx` | `src/language/LearningSettings.spec.tsx`、`src/onboarding/Welcome.spec.tsx`、`src/shell/languages.spec.ts`、`tests/language-pair.e2e.ts` | 完整英语界面与 `en → ja` 全流程回归执行与人工抽查 |
| 日英离线词典与样书 | `public/dicts/en`、`public/dicts/ja`、`public/dicts/ja-en`（含 `0.dat`–`63.dat`、`bounds.dat`、`LICENSE.txt`）、`tools/lexicon/build-ja-en.mjs` | `src/language/lib/resources.test.ts`（日英/日汉独立缓存、活用词读音与分级）、`src/samples/sea/english.test.ts`（《九時の海》英文版译注与对齐） | 本轮后按最新快照复跑词典与样书回归测试 |
| 备份 v1 → v2 与存储升级 | `src/backup/lib/manifest.ts` 支持 v2 导出和 v1 导入补齐；IndexedDB 升至 v2 | `src/backup/lib/archive.test.ts`（v1 ZIP 恢复补齐 `zh-Hans`、追加英文释义后重导为 v2 恢复两套复习计划与查询缓存、畸形/伪造尺寸/重复路径拒绝、mobi/azw3 保留）；`src/library/storage/migration.test.ts`（IndexedDB v1 → v2 升级、回滚与旧云快照拒绝）；`src-tauri/src/library/tests.rs`（SQLite v1 双档案迁移、升级失败保留原版本、跨档案回滚与并发复习保护） | 使用真实结构 v1 样本在浏览器和原生端执行端到端导入、升级、再导出和恢复实测 |
| 系统分享书籍 | `src-tauri/src/shared_books/`、`src/share/`、iOS Share Extension（`src-tauri/ios-share/`、`src-tauri/src/ios_share.rs`、`tools/ios/share.mjs`）、Android `BookInbox.kt` / `SharedBooks.kt` | `src-tauri/src/shared_books/tests.rs`、`src/share/SharedBooks.spec.tsx`、`tests/share.e2e.ts`、`tools/ios/share.test.mjs`、`src-tauri/gen/android/app/src/test/java/app/slreader/reader/BookInboxTest.kt` | 在 iOS、Android 及桌面平台真机实测多文件、重复文件、超限、损坏与过期清理流程 |
| 跨平台发布 | 基础构建配置与平台文档 | — | 完成 iOS、Android、Windows、macOS、Linux 五平台显示与键盘/选文交互验收后再对外宣布对应语言对能力 |

本轮更新仅核对公开仓库源码、词典许可、构建脚本与测试文件状态；自动化测试执行结果与原生真机验收记录待后续验证补齐。
