import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const targets = ['aarch64-apple-ios', 'aarch64-apple-ios-sim', 'x86_64-apple-ios']

export function iosOptions(mode, arch, env) {
  const override = env.AFTERDOT_IOS_IDENTIFIER
  if (override && !/^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(override)) {
    throw new Error('AFTERDOT_IOS_IDENTIFIER 应为反向域名格式，例如 cn.example.afterdot')
  }
  const config = override ? ['--config', JSON.stringify({ identifier: override })] : []
  const init = ['init', '--ci', ...config]
  const build = ['build', '--ci', ...config]
  if (mode === 'sim') {
    const target = { arm64: 'aarch64-sim', x64: 'x86_64' }[arch]
    if (!target) throw new Error(`无法识别 Mac 处理器 ${arch}`)
    return { init, build: [...build, '--target', target, '--no-sign'] }
  }
  if (mode !== 'device' && mode !== 'store') {
    throw new Error('支持 check、sim、device、store 四种命令')
  }
  if (env.APPLE_DEVELOPMENT_TEAM && !/^[A-Z0-9]{10}$/.test(env.APPLE_DEVELOPMENT_TEAM)) {
    throw new Error('APPLE_DEVELOPMENT_TEAM 应为 10 位 Apple Team ID')
  }
  const method = mode === 'store' ? 'app-store-connect' : 'debugging'
  return { init, build: [...build, '--target', 'aarch64', '--export-method', method] }
}

export function appIcons(host) {
  const source = join(host, 'icons', 'ios', 'AppIcon.appiconset')
  const contents = JSON.parse(readFileSync(join(source, 'Contents.json'), 'utf8'))
  const files = ['Contents.json']
  for (const appearance of ['any', 'dark', 'tinted']) {
    const icon = contents.images.find((image) =>
      (image.appearances?.find((a) => a.appearance === 'luminosity')?.value ?? 'any') === appearance
    )
    if (!icon || icon.platform !== 'ios' || icon.size !== '1024x1024' ||
      !/^AppIcon-1024(?:-dark|-tinted)?\.png$/.test(icon.filename)) {
      throw new Error(`iOS AppIcon 的 ${appearance} 资源配置有误`)
    }
    const png = readFileSync(join(source, icon.filename))
    if (png.readUInt32BE(0) !== 0x89504e47 || png.readUInt32BE(16) !== 1024 ||
      png.readUInt32BE(20) !== 1024 || (appearance === 'any' && png[25] !== 2)) {
      throw new Error(`iOS 图标需为 1024 × 1024，默认图使用无透明通道的 RGB PNG。请检查 ${icon.filename}`)
    }
    files.push(icon.filename)
  }
  return { source, files }
}

export function installLocalizations(host, project) {
  const sourceRoot = join(host, 'apple-l10n')
  if (!existsSync(sourceRoot)) return
  for (const locale of ['en.lproj', 'zh-Hans.lproj']) {
    const src = join(sourceRoot, locale, 'InfoPlist.strings')
    if (!existsSync(src)) continue
    const destDir = join(project, 'slreader_iOS', locale)
    mkdirSync(destDir, { recursive: true })
    copyFileSync(src, join(destDir, 'InfoPlist.strings'))
  }
}

export function installIcons(icons, project) {
  const destination = join(project, 'Assets.xcassets', 'AppIcon.appiconset')
  if (!existsSync(destination)) throw new Error('Tauri iOS 工程缺少 AppIcon.appiconset')
  // Replace only the three artwork files and the catalog manifest. Keep any
  // unrelated images from Xcode's generated template out of the manifest.
  for (const name of icons.files) copyFileSync(join(icons.source, name), join(destination, name))
}
