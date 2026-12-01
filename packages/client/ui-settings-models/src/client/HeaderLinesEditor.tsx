/** Shared additional-header field for provider creation and editing. */
import type { ReactNode } from 'react'
import type { en } from './locales.ts'
import styles from './ModelsSection.module.css'

/**
 * Render the provider's additional HTTP header field.
 * @param props - draft text, validation state, and localized copy.
 * @returns the editable field.
 */
export function HeaderLinesEditor(props: {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly disabled: boolean
  readonly invalid: boolean
  readonly t: (key: keyof typeof en) => string
}): ReactNode {
  const { value, onChange, disabled, invalid, t } = props
  return <div className={styles['field']}>
    <span className={styles['fieldLabel']}>{t('additionalHeaders')}</span>
    <textarea
      className={`${styles['input']} ${styles['headerTextarea']}`}
      rows={3}
      value={value}
      placeholder={t('additionalHeadersPlaceholder')}
      aria-label={t('additionalHeaders')}
      aria-invalid={invalid}
      disabled={disabled}
      onChange={(event) => { onChange(event.target.value) }}
    />
    <p className={styles['advancedHint']}>{t('additionalHeadersHint')}</p>
    {invalid ? <p className={styles['error']}>{t('additionalHeadersInvalid')}</p> : null}
  </div>
}
