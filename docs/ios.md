# 在 Mac 上构建 Afterdot 的 iOS 版本

在仓库根目录运行。默认构建离线可用的模拟器应用，沿用同一套 React 页面和 Rust 宿主。首次构建需联网下载依赖。

## 首次准备

1. 在 Mac 安装完整的 Xcode 16 或更新版本，启动一次并安装 iOS 平台组件。脚本使用 Xcode 的单尺寸应用图标目录，含浅色、深色和着色三种外观。应用最低系统版本为 iOS 17。
2. 准备 Homebrew、Node.js 22.12+ 与 npm、rustup 管理的 Rust stable。已装好全部依赖时只需执行最后一条命令。Tauri 的工具链要求见[官方准备说明](https://v2.tauri.app/start/prerequisites/#ios)。

```bash
brew install xcodegen cocoapods libimobiledevice
rustup update stable
node tools/ios/build.mjs
```

最后一条命令会检查 Xcode、三套图标、权限说明和 Rust 依赖，在干净的仓库执行 `npm ci`、添加 iOS Rust 目标、初始化 Xcode 工程、复制图标，最后运行 [Tauri iOS 构建](https://v2.tauri.app/reference/cli/#ios-build)。Apple 芯片默认选 `aarch64-sim`，Intel 选 `x86_64`。模拟器包采用 `--no-sign`。首次构建需要联网下载依赖。切换分支或更新依赖锁文件后，先执行 `npm ci`。

模拟器产物位于 `src-tauri/gen/apple/build/arm64-sim/Afterdot.app`，Intel 对应 `x86_64`。在 Xcode 中启动一个 iOS 17 或更新系统的模拟器，把生成的 `.app` 拖进去。也可以在 Apple 芯片 Mac 上运行以下命令。

```bash
xcrun simctl install booted src-tauri/gen/apple/build/arm64-sim/Afterdot.app
xcrun simctl launch booted app.slreader.reader
```

若 `xcode-select -p` 指向 CommandLineTools，可在当前终端设置 `export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer` 后重试。Xcode 工程生成在 `src-tauri/gen/apple`，由脚本管理，仓库保留正式图标、`src-tauri/Info.ios.plist` 和 `src-tauri/tauri.ios.conf.json`。

## 真机与分发

在 Xcode 的 Accounts 中登录 Apple 账号，确认开发团队和设备授权。默认 Bundle ID 为 `app.slreader.reader`。如果团队需要使用自己的标识，先设置 `AFTERDOT_IOS_IDENTIFIER`，后续升级沿用同一个值。Tauri 会查找签名团队，有多个团队时可通过 [APPLE_DEVELOPMENT_TEAM](https://v2.tauri.app/reference/config/#developmentteam) 指定 10 位 Team ID。

```bash
# 仅在需要时设置为团队实际使用的值
# export APPLE_DEVELOPMENT_TEAM=ABCDEFGHIJ
# export AFTERDOT_IOS_IDENTIFIER=cn.example.afterdot

node tools/ios/build.mjs device
```

开发签名 IPA 导出到 `src-tauri/gen/apple/build/arm64/`。在 Xcode 的 Devices and Simulators 中选择已注册设备安装。分发到 App Store Connect 时用 `node tools/ios/build.mjs store` 生成分发签名包，上传步骤见 [Tauri 发布说明](https://v2.tauri.app/distribute/app-store/)。脚本只在本机构建。使用自定义标识时，前面的 `simctl launch` 参数也改成对应标识。

## 验收

- 任意装好 Node 与 Rust 的电脑上，`node tools/ios/build.mjs check` 校验三个 iOS target 的锁文件依赖解析、图标和权限说明，安装 npm 依赖后 `npm test -- tools/ios/project.test.mjs` 检查构建参数和图标复制。完整编译、签名和运行在 Mac 上完成。
- 首次启动分别用英、日档案打开内置原著。试读含插图和脚注的 EPUB，切换字体、调整字号、点词、翻页后重启，核对当前位置和书签。
- 真机首次使用局域网功能时按系统提示允许访问，配置见 [Apple 本地网络说明](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)。让手机保持前台，同时从同一 Wi-Fi 的电脑打开传书地址。
- 在「文件」里导入图书和字体，退出后复查。将备份保存到「我的 iPhone」和 iCloud Drive，核对 ZIP 大小与内容，在空白测试档案中验证还原。
