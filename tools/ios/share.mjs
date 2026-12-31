import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const types = ['public.file-url', 'public.plain-text', 'org.idpf.epub-container', 'com.amazon.mobi', 'com.amazon.azw3']
const matches = types.map((type) => `ANY $attachment.registeredTypeIdentifiers UTI-CONFORMS-TO "${type}"`).join(' OR ')
// A single book uses the host's document association. Hosts may split a batch across extension items.
const multiple = '(extensionItems.@count > 1 OR SUBQUERY(extensionItems, $i, $i.attachments.@count > 1).@count > 0)'
const validItem = `$item.attachments.@count >= 1 AND $item.attachments.@count <= 10 AND SUBQUERY($item.attachments, $attachment, ${matches}).@count == $item.attachments.@count`
export const shareActivationRule = `${multiple} AND extensionItems.@count <= 10 AND SUBQUERY(extensionItems, $item, ${validItem}).@count == extensionItems.@count`

export function shareProject(config, ios, env, mode) {
  const identifier = env.AFTERDOT_IOS_IDENTIFIER || ios.identifier || config.identifier
  const group = `group.${identifier}.share`
  const version = ios.version || config.version
  const groupEntitlements = { 'com.apple.security.application-groups': [group] }
  const versions = { CFBundleShortVersionString: version, CFBundleVersion: ios.bundle.iOS.bundleVersion || version }
  const team = env.APPLE_DEVELOPMENT_TEAM || ios.bundle.iOS.developmentTeam
  // Tauri's unsigned simulator build skips the linker step that normally embeds App Groups.
  const simulator = mode === 'sim' ? {
    'OTHER_LDFLAGS[sdk=iphonesimulator*]': [
      '$(inherited)', '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__entitlements',
      '-Xlinker', 'ShareBooks/ShareBooks.entitlements',
    ],
  } : {}
  return {
    include: ['project.yml'],
    targets: {
      slreader_iOS: {
        dependencies: [{ target: 'ShareBooks', embed: true }],
        entitlements: { path: 'slreader_iOS/slreader_iOS.entitlements', properties: groupEntitlements },
        settings: { base: { PRODUCT_BUNDLE_IDENTIFIER: identifier, ...simulator } },
        info: {
          path: 'slreader_iOS/Info.plist',
          properties: { ...versions, LSHasLocalizedDisplayName: true },
        },
      },
      ShareBooks: {
        type: 'app-extension',
        platform: 'iOS',
        deploymentTarget: ios.bundle.iOS.minimumSystemVersion,
        sources: ['../../ios-share/Sources'],
        settings: {
          groups: ['app'],
          base: {
            PRODUCT_NAME: 'ShareBooks',
            PRODUCT_BUNDLE_IDENTIFIER: `${identifier}.share`,
            SWIFT_VERSION: '5.0',
            APPLICATION_EXTENSION_API_ONLY: 'YES',
            SKIP_INSTALL: 'YES',
            ...simulator,
            ...(team ? { DEVELOPMENT_TEAM: team } : {}),
          },
        },
        info: {
          path: 'ShareBooks/Info.plist',
          properties: {
            ...versions,
            CFBundleDisplayName: 'Afterdot',
            LSHasLocalizedDisplayName: true,
            ShareGroup: group,
            NSExtension: {
              NSExtensionPointIdentifier: 'com.apple.share-services',
              NSExtensionPrincipalClass: '$(PRODUCT_MODULE_NAME).ShareViewController',
              NSExtensionAttributes: { NSExtensionActivationRule: shareActivationRule },
            },
          },
        },
        entitlements: { path: 'ShareBooks/ShareBooks.entitlements', properties: groupEntitlements },
      },
    },
  }
}

export function generateShareProject(host, project, run, mode) {
  const config = JSON.parse(readFileSync(join(host, 'tauri.conf.json'), 'utf8'))
  const ios = JSON.parse(readFileSync(join(host, 'tauri.ios.conf.json'), 'utf8'))
  const spec = join(project, 'share-project.json')
  const settings = shareProject(config, ios, process.env, mode)
  writeFileSync(spec, JSON.stringify(settings, null, 2))
  run('xcodegen', ['generate', '--spec', spec])
  return settings.targets.slreader_iOS.settings.base.PRODUCT_BUNDLE_IDENTIFIER
}
