<div align="center">

<img src="public/icon-192.png" alt="Afterdot 图标" width="76" height="76" />

# Afterdot · 句末

**原著，一句一句读懂。面向英语与日语原著的自由开源离线精读器。**

**简体中文** · [English](README.en.md)

[![License: MPL-2.0](https://img.shields.io/badge/License-MPL--2.0-6b6258?style=flat-square)](LICENSE)
[![Tauri 2 + Rust](https://img.shields.io/badge/Tauri%202-Rust-b84c3e?style=flat-square)](https://v2.tauri.app/)
[![Offline-First](https://img.shields.io/badge/Offline--First-100%25%20Local-5c7361?style=flat-square)](#核心特性)
[![Website](https://img.shields.io/badge/Website-afterdot.r1.work-6b6258?style=flat-square)](https://afterdot.r1.work/)
[![Releases](https://img.shields.io/github/v/release/EwigMidori/afterdot?label=Releases&color=b84c3e&style=flat-square)](https://github.com/EwigMidori/afterdot/releases/latest)

</div>

<p align="center">
  <img src="docs/assets/hero.png" alt="Afterdot 主视觉：英语与日语原著离线精读" width="100%" />
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/lookup.png" alt="内置离线词典页边查词" width="100%" />
      <br />
      <sub>内置英中、日中、日英离线词典，点按即查并自动还原词形</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/furigana.png" alt="日语原著假名注音" width="100%" />
      <br />
      <sub>日语假名注音支持关闭、仅难词或全部显示，读音与释义并列呈现</sub>
    </td>
  </tr>
</table>

---

## 核心特性

Afterdot `0.5.0` 开源版全程在本地离线运行，无需注册、登录或联网，无广告，无遥测。

### 离线阅读与格式支持
- **主流无 DRM 格式**：支持导入 EPUB、TXT、可重排 MOBI 与 AZW3，支持水平分页与纵向滚动、目录、书签、书内链接与脚注。
- **系统打开与分享导入**：原生端支持一次导入最多 10 本（每本上限 32 MiB），自动跳过重复文件。iOS 单本书可直接从文档打开入口入库，多本书通过分享扩展保存回执并在返回主应用后自动入库。
- **发音与原生体验**：iOS 端原生发音支持在静音开关开启时正常朗读词语与例句；阅读器优化渲染稳定性，翻页与滚动期间行间释义顺滑常驻。

### 离线词典、假名注音与公版经典
- **57 万+ 检索词条**：内置英汉、日汉、日英三本离线词典，轻点词语即可在页边查阅释义，自动还原变形词形。
- **统一语言选择**：统一配置界面及解释语言 X（`zh-Hans`、`en`）与目标语言 Y（`en`、`ja`），当前开放 `zh-Hans → en`、`zh-Hans → ja`、`en → ja`。
- **日语假名注音**：支持关闭、仅难词或全部显示，并可结合阅读等级调整显示范围。
- **内置公版经典**：每个阅读语种内置两本完整公版经典与清晰标注的精选试读样书，首次打开即可开始精读。

### 语境复习、阅读统计与金句卡片
- **原句 FSRS 间隔重复**：收藏生词时保留原书例句，按 FSRS 算法安排下一次复习。
- **克制的阅读统计**：提供无感阅读时长统计与可选每日阅读目标，保持安静无打扰的阅读氛围。
- **多风格金句分享卡片**：支持将书页选句或收藏句子生成多风格分享图片，保存或分享喜欢的段落。

### 主题排版与可选阅读辅助
- **六种阅读主题**：提供明亮、纸张、豆绿、雾蓝、深色、纯黑（OLED），夜间主题支持三档插图适配（压暗 / 原色 / 反色）。
- **精细排版控制**：按语言或单本书籍分别设置字体、字号、页边距与行距，纯净阅读只留正文。
- **阅读辅助（默认关闭，按需开启）**：提供专注排版（缩短行宽并放宽行距）、换行防串行（行尾与下行开头以相近色温过渡）以及淡化常见英文小词。

### 本地备份与局域网传书
- **本地 ZIP 备份与恢复**：使用 v2 格式完整备份书籍、进度、书签、词库与设置；兼容导入 v1 ZIP 并自动为旧数据补齐 `zh-Hans` 解释语言。
- **局域网 Wi-Fi 传书**：在可信局域网内由浏览器直接向设备传输电子书，无需数据线或第三方云盘。

---

## 多端平台支持

| 平台 | 运行方式 | 本地存储 | 说明 |
| --- | --- | --- | --- |
| **Windows** | Tauri 2（WebView2，x64） | SQLite | 提供 NSIS 安装包与便携版（支持 `.epub` / `.txt` / `.mobi` / `.azw3` 文件关联） |
| **macOS** | Tauri 2（WebKit） | SQLite | 需 macOS 与 Xcode 工具链自行构建 |
| **iOS** | Tauri 2（iPhone / iPad） | SQLite | 需 macOS 与 Xcode 16+，含系统文档打开、分享扩展与静音键穿透发音 |
| **Android** | Tauri 2（`aarch64` / `x86_64`） | SQLite | 需 JDK 17、Android SDK 36 与 NDK 27.0.12077973 |
| **Web** | Vite 开发与预览 | IndexedDB | 适合快速体验界面与前端开发调试 |

---

## 构建与开发

克隆 [EwigMidori/afterdot](https://github.com/EwigMidori/afterdot)，安装 Node.js 22.12+（推荐 24）、npm 与 Rust stable。原生构建按平台安装 [Tauri 2 工具链](https://v2.tauri.app/start/prerequisites/)。

### Web 开发模式

```sh
npm ci
npm run dev
```

浏览器访问 `http://127.0.0.1:5173`。浏览器开发版使用 IndexedDB，原生版使用 SQLite。

### 桌面端构建

```sh
npm run tauri -- dev
npm run tauri -- build
```

Windows 构建需要 MSVC 与 WebView2。

### Android 构建

配置 JDK 17、Android SDK 36、NDK `27.0.12077973` 以及环境变量 `ANDROID_HOME`、`NDK_HOME` 后执行：

```sh
npm run tauri -- android build --debug --ci --target aarch64 x86_64 --apk
```

### iOS 构建

需要 macOS 与 Xcode 16+，完整步骤见 [iOS 构建](docs/ios.md)。首次构建需要联网下载依赖。

---

## 验证

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run e2e -- --workers=2
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

仓库已随附英汉、日汉、日英离线词典分片（`public/dicts/en`、`public/dicts/ja`、`public/dicts/ja-en`），可直接离线构建。日英词典由 `node tools/lexicon/build-ja-en.mjs` 生成，来源、许可与重建步骤见 [语言支持、备份升级与系统分享](docs/language-support.md) 与 [日英词典许可](public/dicts/ja-en/LICENSE.txt)。其他词典重建工具见 [贡献指南](CONTRIBUTING.md)。阅读器架构见 [本地阅读与存储](docs/slreader-mvp.md)。

---

## Code signing policy

Free code signing provided by SignPath.io, certificate by SignPath Foundation

- Committers & Reviewers: [EwigMidori](https://github.com/EwigMidori)
- Approvers: [EwigMidori](https://github.com/EwigMidori)

The open-source `EwigMidori/afterdot` build runs locally and offline, with no user accounts and no telemetry. See our [Privacy Policy](https://afterdot.r1.work/privacy/).

---

## 许可

本项目原创源代码按 [Mozilla Public License 2.0](LICENSE) 发布。品牌资源、第三方依赖、字典、字体和样书各自适用的许可及来源见 [第三方及素材声明](THIRD_PARTY_NOTICES.md)。

更多文档：[语言支持、备份升级与系统分享](docs/language-support.md) · [贡献指南](CONTRIBUTING.md) · [本地阅读与存储](docs/slreader-mvp.md) · [iOS 构建](docs/ios.md)
