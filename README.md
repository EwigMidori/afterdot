# Afterdot · 句末

Afterdot 是面向英语、日语原著的自由开源离线阅读器。0.4.4 提供本地阅读、词典、语境复习、统一语言选择与系统分享导书，无需注册或登录。

- 统一选择界面及解释语言 X（`zh-Hans`、`en`）和目标语言 Y（`en`、`ja`），当前开放 `zh-Hans → en`、`zh-Hans → ja`、`en → ja`。
- 导入 EPUB、TXT、无 DRM 的可重排 MOBI 和 AZW3，支持分页、滚动、目录、书签、书内链接和脚注。
- 原生端支持系统打开及分享书籍（单次最多 10 本，每本上限 32 MiB）。iOS 单本书可通过文档打开入口直接进入 Afterdot，自动入库并显示结果；多本书由分享扩展保存，显示回执并在成功时自动收起，回到主程序自动入库。各来源应用呈现的系统打开和分享选项可能不同，重复文件自动跳过。
- 点击查阅离线词典，长按选文，把词语和原句加入词库，按间隔重复计划复习。
- 按语言或书籍设置排版，切换字体、字号、行距和纸色。
- 使用本地 ZIP 备份和恢复（v2 格式，兼容导入 v1 ZIP 并自动为旧数据补齐 `zh-Hans` 解释语言）。在可信局域网通过 Wi-Fi 传书。
- 内置英日学习样书和英汉、日汉、日英离线词典，可以断网使用；详情见 [语言支持、备份升级与系统分享](docs/language-support.md)。

## 构建与开发

克隆 [EwigMidori/afterdot](https://github.com/EwigMidori/afterdot)，安装 Node.js 22.12+、npm 和 Rust stable。原生构建按平台安装 [Tauri 2 工具链](https://v2.tauri.app/start/prerequisites/)。

```sh
npm ci
npm run dev
```

浏览器访问 http://127.0.0.1:5173。浏览器开发版使用 IndexedDB，原生版使用 SQLite。

```sh
npm run tauri -- dev
npm run tauri -- build
```

Windows 需要 MSVC 和 WebView2。Android 使用 JDK 17、Android SDK 36 和 NDK 27.0.12077973，设置 ANDROID_HOME 和 NDK_HOME 后构建调试 APK。

```sh
npm run tauri -- android build --debug --ci --target aarch64 x86_64 --apk
```

iOS 需要 macOS 和 Xcode 16+，详见 [iOS 构建](docs/ios.md)。首次构建需要联网下载依赖。

## 验证

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run e2e -- --workers=2
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

仓库已随附英汉、日汉、日英离线词典分片（`public/dicts/en`、`public/dicts/ja`、`public/dicts/ja-en`），可直接构建。日英词典由 `node tools/lexicon/build-ja-en.mjs` 生成，来源、许可与重建步骤见 [语言支持、备份升级与系统分享](docs/language-support.md) 与 [日英词典许可](public/dicts/ja-en/LICENSE.txt)。其他词典重建工具见 [贡献指南](CONTRIBUTING.md)。阅读器架构见 [本地阅读与存储](docs/slreader-mvp.md)。

## Code signing policy

Free code signing provided by SignPath.io, certificate by SignPath Foundation

- Committers & Reviewers: [EwigMidori](https://github.com/EwigMidori)
- Approvers: [EwigMidori](https://github.com/EwigMidori)

The open-source `EwigMidori/afterdot` build runs locally and offline, with no user accounts and no telemetry. See our [Privacy Policy](https://afterdot.near-ring.cn/privacy).

## 许可

本项目原创源代码按 [Mozilla Public License 2.0](LICENSE) 发布。品牌资源、第三方依赖、字典、字体和样书各自适用的许可及来源见 [第三方及素材声明](THIRD_PARTY_NOTICES.md)。
