import { t } from '../language/pairs'
import { SettingsContent, type SettingsPageProps } from './SettingsContent'

export function SettingsPage(props: SettingsPageProps) {
  return <SettingsContent {...props} edition={t('离线版', 'Offline edition')} />
}
