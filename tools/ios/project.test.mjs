import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'vitest'
import { appIcons, installIcons, iosOptions } from './project.mjs'

test('模拟器预检按运行架构选择 CLI 目标并跳过签名', () => {
  for (const [cpu, target] of [['arm64', 'aarch64-sim'], ['x64', 'x86_64']]) {
    const { init, build } = iosOptions('sim', cpu, {})
    assert.deepEqual(init, ['init', '--ci'])
    assert.deepEqual(build, ['build', '--ci', '--target', target, '--no-sign'])
  }
})

test('真机和商店包分别用开发与分发签名，初始化和打包共用自定义标识', () => {
  const options = {
    AFTERDOT_IOS_IDENTIFIER: 'cn.example.afterdot',
    APPLE_DEVELOPMENT_TEAM: 'X123456789',
  }
  for (const [mode, method] of [['device', 'debugging'], ['store', 'app-store-connect']]) {
    const { init, build } = iosOptions(mode, 'arm64', options)
    assert.equal(init.at(-1), build[3])
    assert.equal(JSON.parse(build[3]).identifier, options.AFTERDOT_IOS_IDENTIFIER)
    assert.deepEqual(build.slice(-4), ['--target', 'aarch64', '--export-method', method])
    assert.equal(build.includes('--no-sign'), false)
  }
  assert.throws(() => iosOptions('device', 'arm64', { APPLE_DEVELOPMENT_TEAM: 'abc' }))
  assert.throws(() => iosOptions('device', 'arm64', { AFTERDOT_IOS_IDENTIFIER: 'cn.invalid_id' }))
  assert.throws(() => iosOptions('publish', 'arm64', {}))
})

test('安装新版浅色、深色与着色图标，重复执行保留其他 Xcode 资源', (t) => {
  const icons = appIcons(fileURLToPath(new URL('../../src-tauri', import.meta.url)))
  const project = mkdtempSync(join(tmpdir(), 'afterdot-apple-'))
  t.onTestFinished(() => {
    const path = realpathSync(project)
    assert.equal(dirname(path), realpathSync(tmpdir()))
    assert.ok(basename(path).startsWith('afterdot-apple-'))
    rmSync(path, { recursive: true })
  })
  assert.throws(() => installIcons(icons, project))
  const destination = join(project, 'Assets.xcassets', 'AppIcon.appiconset')
  mkdirSync(destination, { recursive: true })
  writeFileSync(join(destination, 'unrelated'), 'unchanged')
  installIcons(icons, project)
  installIcons(icons, project)
  assert.equal(readFileSync(join(destination, 'unrelated'), 'utf8'), 'unchanged')
  assert.equal(icons.files.length, 4)
  for (const file of icons.files) {
    assert.deepEqual(readFileSync(join(destination, file)), readFileSync(join(icons.source, file)))
  }
})
