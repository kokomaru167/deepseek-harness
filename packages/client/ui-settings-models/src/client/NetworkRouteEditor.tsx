/** Provider and model controls for an outbound network route. */
import type { ReactNode } from 'react'
import type { NetworkRouteSelection } from '@deepseek-ai/dsh-http-proxy'
import type { en } from './locales.ts'
import styles from './ModelsSection.module.css'

/** One optional route override; omission inherits the next broader setting. */
export interface NetworkRouteEditorProps {
  readonly value: unknown
  readonly onChange: (value: NetworkRouteSelection | undefined) => void
  readonly t: (key: keyof typeof en) => string
  readonly disabled: boolean
  readonly inherit: 'provider' | 'environment'
}

/** Read a route from a schema-owned draft without trusting arbitrary JSON fields. */
export function routeOf(value: unknown): NetworkRouteSelection | undefined {
  if (typeof value !== 'object' || value === null || !('mode' in value)) return undefined
  if (value.mode === 'direct' || value.mode === 'system') return { mode: value.mode }
  if (value.mode === 'proxy' && 'url' in value && typeof value.url === 'string') return { mode: 'proxy', url: value.url }
  return undefined
}

/** Render a route choice and the address required by manual proxy mode. */
export function NetworkRouteEditor({ value, onChange, t, disabled, inherit }: NetworkRouteEditorProps): ReactNode {
  const route = routeOf(value)
  return <div className={styles['networkRouteEditor']}>
    <label className={styles['modelField']}>
      <span className={styles['modelFieldLabel']}>{t('networkRouteLabel')}</span>
      <select className={styles['input']} aria-label={t('networkRouteLabel')} value={route?.mode ?? ''} disabled={disabled} onChange={(event) => {
        const mode = event.currentTarget.value
        onChange(mode === 'proxy' ? { mode, url: '' } : mode === 'direct' || mode === 'system' ? { mode } : undefined)
      }}>
        <option value="">{t(inherit === 'provider' ? 'networkRouteInheritProvider' : 'networkRouteInheritEnvironment')}</option>
        <option value="direct">{t('networkRouteDirect')}</option>
        <option value="proxy">{t('networkRouteProxy')}</option>
        <option value="system">{t('networkRouteSystem')}</option>
      </select>
    </label>
    {route?.mode === 'proxy' ? <label className={styles['modelField']}>
      <span className={styles['modelFieldLabel']}>{t('networkRouteAddress')}</span>
      <input className={styles['input']} type="url" aria-label={t('networkRouteAddress')} value={route.url} disabled={disabled}
        onChange={event => onChange({ mode: 'proxy', url: event.currentTarget.value })} />
    </label> : null}
  </div>
}
