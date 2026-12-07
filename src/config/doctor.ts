import { CheckStatus } from '@models/checks'
import type { MessageId } from '@i18n/ids'

export const DOCTOR_GROUPS: { status: CheckStatus; titleId: MessageId; subId: MessageId }[] = [
  { status: CheckStatus.Fail, titleId: 'doctor.group.failing.title', subId: 'doctor.group.failing.sub' },
  {
    status: CheckStatus.Warn,
    titleId: 'doctor.group.worthKnowing.title',
    subId: 'doctor.group.worthKnowing.sub'
  },
  { status: CheckStatus.Ok, titleId: 'doctor.group.passing.title', subId: 'doctor.group.passing.sub' },
  {
    status: CheckStatus.Skip,
    titleId: 'doctor.group.inconclusive.title',
    subId: 'doctor.group.inconclusive.sub'
  }
]
