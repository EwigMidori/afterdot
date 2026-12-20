# App 图标资源包

由程序化矢量模型直接渲染，所有位图均在目标尺寸下单独绘制（非缩放）。

## iOS / iPadOS
- 用 ios/AppIcon.appiconset 整个替换 Xcode 工程中 Assets.xcassets/AppIcon.appiconset（Xcode 16+）。
  包含 iOS 18 的三种外观：浅色（Any）、深色（Dark）、着色（Tinted），系统会按用户的主屏设置自动切换。
- Xcode 15 及更早版本请改用 ios/legacy/AppIcon.appiconset（全部尺寸，仅浅色）。
- ios/AppStore-1024.png 用于 App Store Connect，RGB 无透明通道，直角方形（系统自动加圆角）。

## Android
- 把 android/res 下的目录合并到 app/src/main/res。
- AndroidManifest.xml：android:icon="@mipmap/ic_launcher"，android:roundIcon="@mipmap/ic_launcher_round"。
- Android 8+ 使用自适应图标（背景 / 前景 / 单色三层，108dp）。
- Android 没有单独的深色桌面图标；深色模式下由 Android 13+ 的主题图标（monochrome 层）适配。
- Google Play Console：play-store-512.png 作为应用图标，feature-graphic-1024x500.png 作为置顶大图（可替换为带文案的版本）。

## macOS
- 用 macos/AppIcon.appiconset 替换 Xcode 中对应资源，已包含底板、留白与投影。

## Web / PWA
favicon.svg 内置浅色 / 深色两套，跟随浏览器的 prefers-color-scheme 自动切换；icon-512-dark.png 为深色备用图。
把 web 目录内容放到站点根目录，并在 <head> 中加入：

  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">

## source
矢量源文件（SVG），可无限缩放，用于设计稿或后续再导出。
