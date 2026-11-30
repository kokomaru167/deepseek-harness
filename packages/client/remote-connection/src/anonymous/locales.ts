/** Anonymous pairing copy available before the application locale service. */

const en = {
  pairTitle: 'Pair this device',
  pairHint: 'After requesting, open Settings → Remote connection on another signed-in device. Match the pairing code and approve to sign in here automatically.',
  pairCreating: 'Requesting approval…',
  pairWaiting: 'Waiting for approval…',
  pairCancelling: 'Cancelling this request…',
  pairReplacing: 'Cancelling the previous request before requesting again…',
  pairChecking: 'Checking sign-in status…',
  pairRecovering: 'Reconnecting automatically…',
  pairRateLimited: 'Too many requests. Retrying shortly…',
  pairRateLimitError: 'Too many requests. Wait a moment, then request again.',
  pairCheckError: 'Could not confirm sign-in. Check your connection, then request again.',
  pairCode: 'Pairing code',
  pairRemaining: 'Expires in {time}',
  pairDenied: 'The request was denied. You can request again.',
  pairExpired: 'The request expired. Request again.',
  pairError: 'Could not complete pairing. Check your connection, then request again.',
  pairCreateError: 'Could not request pairing. Check your connection, then request again.',
  pairCancel: 'Cancel request',
  pairAgain: 'Request again',
} as const

/** Korean feature dictionary. */
const ko = {
  pairTitle: '이 장치를 페어링합니다',
  pairHint: '요청 후 로그인된 다른 기기에서 설정 → 원격 연결을 엽니다. 페어링 코드를 일치시키고 여기에서 자동으로 로그인하도록 승인하세요.',
  pairCreating: '승인 요청 중…',
  pairWaiting: '승인을 기다리는 중…',
  pairCancelling: '이 요청을 취소하는 중…',
  pairReplacing: '다시 요청하기 전에 이전 요청을 취소하는 중…',
  pairChecking: '로그인 상태를 확인하는 중…',
  pairRecovering: '자동으로 다시 연결 중…',
  pairRateLimited: '요청이 너무 많습니다. 잠시 후 다시 시도합니다…',
  pairRateLimitError: '요청이 너무 많습니다. 잠시 기다렸다가 다시 요청하세요.',
  pairCheckError: '로그인을 확인할 수 없습니다. 연결을 확인한 후 다시 요청하세요.',
  pairCode: '페어링 코드',
  pairRemaining: '{time} 후에 만료됩니다.',
  pairDenied: '요청이 거부되었습니다. 다시 요청하실 수 있습니다.',
  pairExpired: '요청이 만료되었습니다. 다시 요청하세요.',
  pairError: '페어링을 완료할 수 없습니다. 연결을 확인한 후 다시 요청하세요.',
  pairCreateError: '페어링을 요청할 수 없습니다. 연결을 확인한 후 다시 요청하세요.',
  pairCancel: '취소 요청',
  pairAgain: '다시 요청',
} satisfies Record<keyof typeof en, string>


/** Stable keys shared by the anonymous pairing translations. */
export type PairingLocaleKey = keyof typeof en

const zh: Record<PairingLocaleKey, string> = {
  pairTitle: '配对此设备',
  pairHint: '申请后，在另一台已登录设备的“设置 → 远程连接”核对配对码并批准，此设备将自动登录。',
  pairCreating: '正在申请配对…',
  pairWaiting: '正在等待批准…',
  pairCancelling: '正在取消申请…',
  pairReplacing: '正在取消原申请，随后重新申请…',
  pairChecking: '正在确认登录状态…',
  pairRecovering: '正在自动重新连接…',
  pairRateLimited: '请求过于频繁，稍后自动重试…',
  pairRateLimitError: '请求过于频繁，请稍后重新申请',
  pairCheckError: '无法确认登录状态，请检查网络后重新申请',
  pairCode: '配对码',
  pairRemaining: '剩余时间：{time}',
  pairDenied: '申请已被拒绝，可以重新申请',
  pairExpired: '申请已过期，请重新申请',
  pairError: '无法完成配对，请检查网络后重新申请',
  pairCreateError: '无法申请配对，请检查网络后重新申请',
  pairCancel: '取消申请',
  pairAgain: '重新申请',
}

/** Public dictionaries embedded in the anonymous script before application startup. */
export const pairingLocales = { en, zh, ko }

/** Labels for the anonymous method and its initial request action. */
export const pairingMethodLabels: Readonly<Record<string, string> & { en: string }> = {
  en: 'Request to pair', zh: '申请配对', de: 'Kopplung anfordern', es: 'Solicitar vinculación',
  fr: 'Demander l’association', ja: 'ペアリングを申請', pt: 'Solicitar pareamento', ru: 'Запросить сопряжение',
  ko: '페어링 요청',
}
