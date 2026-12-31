import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'vitest'
import { shareProject } from './share.mjs'

test('仅无签名模拟器链接共享组权限，真机使用签名描述文件', () => {
  const config = { identifier: 'org.example.reader', version: '0.4.0' }
  const ios = { bundle: { iOS: { minimumSystemVersion: '17.0' } } }
  for (const mode of ['sim', 'device', 'store']) {
    const { targets } = shareProject(config, ios, {}, mode)
    for (const target of Object.values(targets)) {
      const flags = target.settings.base['OTHER_LDFLAGS[sdk=iphonesimulator*]']
      if (mode === 'sim') {
        assert.ok(flags.includes('__entitlements'))
        assert.equal(flags.at(-1), targets.ShareBooks.entitlements.path)
      } else {
        assert.equal(flags, undefined)
      }
    }
  }
})

test('分享扩展与主程序共享权限、版本和应用标识前缀，各版本独立收件', () => {
  const config = { identifier: 'org.example.reader', version: '0.4.0' }
  for (const [identifier, override] of [[undefined, undefined], ['org.example.store', undefined], ['org.example.store', 'org.example.dev']]) {
    const ios = { identifier, bundle: { iOS: { minimumSystemVersion: '17.0' } } }
    const { targets } = shareProject(config, ios, { AFTERDOT_IOS_IDENTIFIER: override })
    const host = targets.slreader_iOS
    const extension = targets.ShareBooks
    const expected = override || identifier || config.identifier
    assert.equal(host.settings.base.PRODUCT_BUNDLE_IDENTIFIER, expected)
    assert.equal(extension.settings.base.PRODUCT_BUNDLE_IDENTIFIER, expected + '.share')
    assert.deepEqual(host.dependencies, [{ target: 'ShareBooks', embed: true }])
    assert.deepEqual(extension.entitlements.properties, host.entitlements.properties)
    const group = extension.info.properties.ShareGroup
    assert.equal(group, 'group.' + expected + '.share')
    assert.deepEqual(host.entitlements.properties['com.apple.security.application-groups'], [group])
    assert.equal(extension.info.properties.CFBundleVersion, host.info.properties.CFBundleVersion)
    assert.equal(extension.info.properties.CFBundleShortVersionString, config.version)
    const attributes = extension.info.properties.NSExtension.NSExtensionAttributes
    assert.match(attributes.NSExtensionActivationRule, /extensionItems\.@count > 1 OR SUBQUERY/)
    assert.match(attributes.NSExtensionActivationRule, /\$i\.attachments\.@count > 1/)
    assert.match(attributes.NSExtensionActivationRule, /\$item\.attachments\.@count <= 10/)
    assert.match(attributes.NSExtensionActivationRule, /public.file-url/)
    assert.doesNotMatch(attributes.NSExtensionActivationRule, /TRUEPREDICATE|BETWEEN|[{}]/)
    assert.equal(host.info.properties.LSHasLocalizedDisplayName, true)
    assert.equal(extension.info.properties.LSHasLocalizedDisplayName, true)
  }
})

test('iOS/macOS 主应用与分享扩展 InfoPlist.strings 中文显示名统一为句末阅读，英文保持 Afterdot', () => {
  const tauriRoot = fileURLToPath(new URL('../../src-tauri', import.meta.url))
  const expected = {
    'en.lproj': '"CFBundleDisplayName" = "Afterdot";',
    'zh-Hans.lproj': '"CFBundleDisplayName" = "句末阅读";',
  }
  for (const base of [join(tauriRoot, 'ios-share', 'Sources'), join(tauriRoot, 'apple-l10n')]) {
    for (const [locale, line] of Object.entries(expected)) {
      const content = readFileSync(join(base, locale, 'InfoPlist.strings'), 'utf8').trim()
      assert.equal(content, line)
    }
  }
})
