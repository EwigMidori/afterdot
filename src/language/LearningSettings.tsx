import type { SettingsProps } from '../appearance/Appearance'
import { ChoiceSwitch } from '../appearance/ChoiceSwitch'
import { Dialog } from '../components/ui/Dialog'
import { FamiliarList, type FamiliarProps } from './components/FamiliarList'
import { LevelChoices } from './components/LevelChoices'

export function LearningSettings({
  prefs,
  change,
  close,
  familiar,
  saveFamiliar,
}: SettingsProps & FamiliarProps & { close: () => void }) {
  const { profile, study } = prefs
  const selected = study[profile]
  const update = (patch: Partial<typeof selected>) =>
    change({ study: { ...study, [profile]: { ...selected, ...patch } } })
  return (
    <Dialog title="学习水平" close={close}>
      <LevelChoices profile={profile} value={selected.level} choose={(level) => update({ level })} />
      <ChoiceSwitch
        label="自动转为熟词"
        detail="成功复习至少 5 次，且记忆稳定性达到 90 天时转为熟词"
        checked={selected.automatic}
        toggle={(automatic) => update({ automatic })}
      />
      <FamiliarList key={profile} profile={profile} familiar={familiar} saveFamiliar={saveFamiliar} />
    </Dialog>
  )
}
