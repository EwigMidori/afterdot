import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { shareActivationRule } from './share.mjs'

const books = ['public.plain-text', 'org.idpf.epub-container', 'com.amazon.mobi', 'com.amazon.azw3']

export function checkNetwork(info) {
  const reason = info.NSLocalNetworkUsageDescription
  if (typeof reason !== 'string' || !reason.trim()) throw new Error('iOS 安装包缺少局域网使用说明')
  if (info.NSAppTransportSecurity?.NSAllowsArbitraryLoads) throw new Error('iOS 安装包全局放开了网络访问限制')
}

export function checkBundle(info, extension, expected) {
  checkNetwork(info)
  const viewers = info.CFBundleDocumentTypes?.filter((item) => item.CFBundleTypeRole === 'Viewer') ?? []
  const types = viewers.flatMap((item) => item.LSItemContentTypes ?? [])
  if (!books.every((type) => types.includes(type))) throw new Error('iOS 安装包缺少电子书文件关联')
  if (info.LSSupportsOpeningDocumentsInPlace !== false) throw new Error('iOS 应接收电子书副本')
  if (extension.NSExtension?.NSExtensionAttributes?.NSExtensionActivationRule !== shareActivationRule) {
    throw new Error('iOS 分享扩展的多文件匹配规则与构建配置不符')
  }
  if (info.CFBundleIdentifier !== expected || extension.CFBundleIdentifier !== expected + '.share' ||
      extension.ShareGroup !== 'group.' + expected + '.share' ||
      extension.NSExtension?.NSExtensionPointIdentifier !== 'com.apple.share-services' ||
      info.CFBundleVersion !== extension.CFBundleVersion ||
      info.CFBundleShortVersionString !== extension.CFBundleShortVersionString) {
    throw new Error('主应用与分享扩展的标识、版本或 App Group 不匹配')
  }
}

function plist(path) {
  return JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', path], { encoding: 'utf8' }))
}

function signedRights(path) {
  const input = execFileSync('codesign', ['-d', '--entitlements', '-', '--xml', path])
  return JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', '-'], { input, encoding: 'utf8' }))
}

function inspect(app, expected, signed, appleLogin) {
  const extension = join(app, 'PlugIns', 'ShareBooks.appex')
  const info = plist(join(app, 'Info.plist'))
  const share = plist(join(extension, 'Info.plist'))
  checkBundle(info, share, expected)
  if (signed) {
    const hostRights = signedRights(app)
    for (const rights of [hostRights, signedRights(extension)]) {
      if (!rights['com.apple.security.application-groups']?.includes(share.ShareGroup)) {
        throw new Error('iOS 签名缺少分享扩展的 App Group')
      }
    }
    if (appleLogin && !hostRights['com.apple.developer.applesignin']?.includes('Default')) {
      throw new Error('iOS 签名缺少 Apple 登录权限')
    }
  }
  console.log('iOS 安装包已验证局域网说明、电子书文件关联和分享扩展')
}

export function verifyBuild(project, mode, identifier, appleLogin = false) {
  const build = join(project, 'build')
  if (mode === 'sim') {
    const arch = process.arch === 'arm64' ? 'arm64-sim' : 'x86_64'
    return inspect(join(build, arch, 'Afterdot.app'), identifier, false, appleLogin)
  }
  const temp = mkdtempSync(join(tmpdir(), 'afterdot-ipa-'))
  try {
    execFileSync('ditto', ['-x', '-k', join(build, 'arm64', 'Afterdot.ipa'), temp])
    inspect(join(temp, 'Payload', 'Afterdot.app'), identifier, true, appleLogin)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}
