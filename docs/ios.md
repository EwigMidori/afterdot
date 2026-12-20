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

签名前，在同一开发团队中为主应用和分享扩展注册两个 App ID，并按 [Apple 的 App Groups 配置说明](https://developer.apple.com/documentation/xcode/configuring-app-groups) 将两者关联到同一个组。以默认标识为例，主应用为 `app.slreader.reader`，扩展为 `app.slreader.reader.share`，组为 `group.app.slreader.reader.share`。使用自定义标识时，将这三处的 `app.slreader.reader` 都换成自己的值。手动签名还要为这两个目标分别更新描述文件。

`node tools/ios/build.mjs` 在 Tauri 初始化后用 XcodeGen 将 `ShareBooks.appex` 嵌入主应用，并写入两份 App Group 权限。仅执行 `tauri ios init` 会生成基础宿主工程。应用从系统“打开方式”接收文件副本，分享扩展则将文件写入组内的 `shared-books` 目录，由主应用下次打开或回到前台时读取。

```bash
# 仅在需要时设置为团队实际使用的值
# export APPLE_DEVELOPMENT_TEAM=ABCDEFGHIJ
# export AFTERDOT_IOS_IDENTIFIER=cn.example.afterdot

node tools/ios/build.mjs device
```

开发签名 IPA 导出到 `src-tauri/gen/apple/build/arm64/`。在 Xcode 的 Devices and Simulators 中选择已注册设备安装。分发到 App Store Connect 时用 `node tools/ios/build.mjs store` 生成分发签名包，上传步骤见 [Tauri 发布说明](https://v2.tauri.app/distribute/app-store/)。脚本只在本机构建。使用自定义标识时，前面的 `simctl launch` 参数也改成对应标识。

## 验收

- 在“文件”里同时分享两本书到句末，确认分享扩展保存到最近使用的书架后自动收起；遇到格式不支持、超限或读取失败时，扩展会显示原因和“关闭”按钮。下次打开或回到句末时无需点击“导入”，主程序自动入库并在底部提示结果。首次安装未选择语言时，分享的书先进入 `unassigned` 目录，选定语言后再自动归入该书架。再次分享同一本书时自动跳过重复文件并保留已有阅读进度。再试一次从“打开方式”打开单本书。支持 TXT、EPUB、MOBI 和 AZW3，单次最多分享 10 本，每本最多 32 MiB，单个书架待处理上限为 100 本或 512 MiB。
- 在 Mac 上执行 `npm test -- tools/ios/share.test.mjs` 检查工程配置。运行 `swiftc src-tauri/ios-share/Sources/BookInbox.swift tools/ios/BookInboxTests.swift -o /tmp/afterdot-inbox-tests && /tmp/afterdot-inbox-tests` 检查重名文件、符号链接、容量限制和临时文件清理。

- 任意装好 Node 与 Rust 的电脑上，`node tools/ios/build.mjs check` 校验三个 iOS target 的锁文件依赖解析、图标和权限说明，安装 npm 依赖后 `npm test -- tools/ios/project.test.mjs` 检查构建参数和图标复制。完整编译、签名和运行在 Mac 上完成。
- 首次启动分别用英、日档案打开内置原著。试读含插图和脚注的 EPUB，切换字体、调整字号、点词、翻页后重启，核对当前位置和书签。
- 真机上选择“导入”→“Wi-Fi 传书”，检查面板是否显示私网地址和六位接收码。根据 [Apple 本地网络说明](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)，监听和接收 TCP 连接可以直接工作，系统可能跳过权限弹窗。让手机保持前台，在同一 Wi-Fi 的电脑上打开完整地址，用接收码上传一本测试书并核对书架。分别测试开启 VPN、使用无外网 Wi-Fi、只开蜂窝数据三种状态，最后一种应提示连接 Wi-Fi。打包脚本会检查最终应用中的局域网说明、文件关联和分享扩展，导出 IPA 时还会核对两个目标签名中的 App Group。
- 在「文件」里导入图书和字体，退出后复查。将备份保存到「我的 iPhone」和 iCloud Drive，核对 ZIP 大小与内容，在空白测试档案中验证还原。
