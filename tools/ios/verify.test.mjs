import assert from 'node:assert/strict'
import { test } from 'vitest'
import { shareActivationRule } from './share.mjs'
import { checkBundle, checkNetwork } from './verify.mjs'

test('最终包保留局域网说明，拦截空说明与全局 ATS 放行', () => {
  const info = { NSLocalNetworkUsageDescription: '通过同一局域网传书' }
  checkNetwork(info)
  for (const value of [undefined, '', '  ', false]) {
    assert.throws(() => checkNetwork({ NSLocalNetworkUsageDescription: value }), /局域网/)
  }
  assert.throws(() => checkNetwork({ ...info, NSAppTransportSecurity: { NSAllowsArbitraryLoads: true } }), /网络访问/)
})

test('检查最终宿主与扩展的版本、文档类型和组权限配置', () => {
  const versions = { CFBundleVersion: '0.4.0', CFBundleShortVersionString: '0.4.0' }
  const info = {
    ...versions, CFBundleIdentifier: 'org.reader', NSLocalNetworkUsageDescription: '传书',
    LSSupportsOpeningDocumentsInPlace: false,
    CFBundleDocumentTypes: [{
      CFBundleTypeRole: 'Viewer',
      LSItemContentTypes: ['public.plain-text', 'org.idpf.epub-container', 'com.amazon.mobi', 'com.amazon.azw3'],
    }],
  }
  const extension = {
    ...versions, CFBundleIdentifier: 'org.reader.share', ShareGroup: 'group.org.reader.share',
    NSExtension: {
      NSExtensionPointIdentifier: 'com.apple.share-services',
      NSExtensionAttributes: { NSExtensionActivationRule: shareActivationRule },
    },
  }
  checkBundle(info, extension, info.CFBundleIdentifier)
  assert.throws(() => checkBundle(info, { ...extension, NSExtension: {} }, 'org.reader'), /多文件/)
  assert.throws(() => checkBundle({ ...info, CFBundleDocumentTypes: [] }, extension, 'org.reader'), /文件关联/)
  assert.throws(() => checkBundle({ ...info, LSSupportsOpeningDocumentsInPlace: true }, extension, 'org.reader'), /副本/)
  assert.throws(() => checkBundle(info, { ...extension, CFBundleVersion: '0.3.0' }, 'org.reader'), /版本/)
  assert.throws(() => checkBundle(info, { ...extension, ShareGroup: 'group.other' }, 'org.reader'), /Group/)
})
