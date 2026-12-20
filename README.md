# Afterdot · 句末

Afterdot 是面向英语、日语原著的自由开源离线阅读器。0.3.0 提供本地阅读、词典和语境复习，无需注册或登录。

- 导入 EPUB、TXT、无 DRM 的可重排 MOBI 和 AZW3，支持分页、滚动、目录、书签、书内链接和脚注。
- 点击查阅离线词典，长按选文，把词语和原句加入词库，按间隔重复计划复习。
- 按语言或书籍设置排版，切换字体、字号、行距和纸色。
- 使用本地 ZIP 备份和恢复。在可信局域网通过 Wi-Fi 传书。
- 内置英日学习样书和词典，可以断网使用。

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

内置词典数据随仓库分发，可直接构建。词典重建工具见 [贡献指南](CONTRIBUTING.md)。阅读器架构见 [本地阅读与存储](docs/slreader-mvp.md)。

## 许可

本项目原创源代码按 [Mozilla Public License 2.0](LICENSE) 发布。品牌资源、第三方依赖、字典、字体和样书各自适用的许可及来源见 [第三方及素材声明](THIRD_PARTY_NOTICES.md)。
