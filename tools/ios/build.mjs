import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { appIcons, installIcons, installLocalizations, iosOptions, targets } from './project.mjs'
import { generateShareProject } from './share.mjs'
import { verifyBuild } from './verify.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const host = join(root, 'src-tauri')
const project = join(host, 'gen', 'apple')

function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} 执行失败`)
  return result.stdout?.trim()
}

function preflight() {
  const info = readFileSync(join(host, 'Info.ios.plist'), 'utf8')
  if (!info.includes('<key>NSLocalNetworkUsageDescription</key>')) {
    throw new Error('iOS 配置缺少局域网使用说明')
  }
  const icons = appIcons(host)
  for (const target of targets) {
    run('cargo', [
      'tree', '--locked', '--manifest-path', join(host, 'Cargo.toml'),
      '--target', target, '--depth', '1',
    ], true)
    console.log(`${target} 依赖解析通过`)
  }
  console.log('AppIcon 三套资源和局域网说明检查通过')
  return icons
}

function main(mode) {
  if (mode === 'check') return preflight()
  if (process.platform !== 'darwin') {
    throw new Error('iOS 构建需要 macOS 和完整的 Xcode。其他系统可运行 node tools/ios/build.mjs check')
  }
  const { init, build } = iosOptions(mode, process.arch, process.env)
  const version = run('xcodebuild', ['-version'], true)
  if (!(Number(version.match(/^Xcode (\d+)/)?.[1]) >= 16)) {
    throw new Error('三套应用图标需要 Xcode 16 或更高版本')
  }
  run('xcrun', ['--sdk', mode === 'sim' ? 'iphonesimulator' : 'iphoneos', '--show-sdk-path'])
  run('plutil', ['-lint', join(host, 'Info.ios.plist')])
  const icons = preflight()
  if (!existsSync(join(root, 'node_modules', '.bin', 'tauri'))) run('npm', ['ci'])
  run('rustup', ['target', 'add', ...targets])
  const tauri = (args) => run('npm', ['run', 'tauri', '--', 'ios', ...args])
  if (!existsSync(join(project, 'slreader.xcodeproj', 'project.pbxproj'))) tauri(init)
  installLocalizations(host, project)
  const identifier = generateShareProject(host, project, run, mode)
  installIcons(icons, project)
  tauri(build)
  verifyBuild(project, mode, identifier)
}

try {
  main(process.argv[2] ?? 'sim')
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
