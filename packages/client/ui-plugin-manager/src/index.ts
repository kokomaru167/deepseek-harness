/** Host registry-response probing for the plugin installation dialog. */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type { NetworkRouteSelection } from '@deepseek-ai/dsh-plugin-manager/types'
import type {} from '@deepseek-ai/dsh-plugin-manager'

declare module '@deepseek-ai/cordis' {
  interface Context {
    pluginRegistryProbe: PluginRegistryProbe
  }
}

/** Registry-probe deadline and process-local cache policy. */
export interface Config {
  /** Whether the dialog can compare the public npm registries. */
  registryProbeEnabled: boolean
  /** Deadline for the parallel HTTPS probes, including response cleanup. */
  registryProbeTimeoutMs: number
  /** Lifetime of a winning registry or unavailable result. */
  registryProbeCacheTtlMs: number
}

/** Compares public registry responses on the Host; the Client owns the initial selection. */
export default class PluginRegistryProbe extends TypertRemoteService {
  static Config: z<Partial<Config>, Config> = z.object({
    registryProbeEnabled: z.boolean().default(true),
    registryProbeTimeoutMs: z.natural().min(1).max(MAX_TIMER_DELAY_MS).default(1500),
    registryProbeCacheTtlMs: z.natural().default(300000),
  })

  private readonly lifetime = new AbortController()
  private readonly pending = new Map<string, Promise<string | null>>()
  private readonly cached = new Map<string, { registry: string | null; expiresAt: number }>()
  private readonly ownerContext: Context

  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'pluginRegistryProbe')
    this.ownerContext = ctx
    ctx.effect(() => async () => {
      this.lifetime.abort()
      await Promise.all(this.pending.values())
    })
  }

  /**
   * Race npm and npmmirror HTTPS ping responses through the Host's fetch proxy.
   * Concurrent readers share a probe; a winner cancels and awaits the other request.
   * @param networkRoute - the current installation's explicit outbound route.
   * @returns the first successful registry, or null when disabled or neither responds; results are cached per route.
   * @throws rejects when the service has been unloaded.
   */
  @Remote
  async fastest(networkRoute?: NetworkRouteSelection): Promise<string | null> {
    this.lifetime.signal.throwIfAborted()
    if (!this.config.registryProbeEnabled) return null
    const selectedRoute = networkRoute ?? this.ownerContext.get('pluginManager')?.configuredNetworkRoute()
    const key = JSON.stringify(selectedRoute ?? null)
    const cached = this.cached.get(key)
    if (cached !== undefined && cached.expiresAt > Date.now()) return cached.registry
    let pending = this.pending.get(key)
    if (pending === undefined) {
      pending = this.probe(selectedRoute, key).finally(() => { this.pending.delete(key) })
      this.pending.set(key, pending)
    }
    return pending
  }

  private async probe(networkRoute: NetworkRouteSelection | undefined, key: string): Promise<string | null> {
    await using transport = networkRoute === undefined ? undefined
      : this.selectedFetch(networkRoute)
    const finished = new AbortController()
    const signal = AbortSignal.any([this.lifetime.signal, finished.signal, AbortSignal.timeout(this.config.registryProbeTimeoutMs)])
    const requests = ['https://registry.npmjs.org/-/ping', 'https://registry.npmmirror.com/-/ping'].map(async endpoint => ({
      registry: new URL('/', endpoint).href,
      response: await (transport?.fetch ?? fetch)(endpoint, { signal, redirect: 'error' }),
    }))
    const successful = requests.map(async (request) => {
      const { registry, response } = await request
      if (!response.ok) throw new Error(`Registry ping returned HTTP ${response.status}`)
      return registry
    })
    let registry: string | null
    try {
      registry = await Promise.any(successful)
    } catch (_unavailableRegistries) {
      registry = null
    } finally {
      finished.abort()
      const responses = await Promise.allSettled(requests)
      await Promise.allSettled(responses.map(async (result) => {
        if (result.status === 'fulfilled') await result.value.response.body?.cancel()
      }))
    }
    if (!this.lifetime.signal.aborted) this.cached.set(key, { registry, expiresAt: Date.now() + this.config.registryProbeCacheTtlMs })
    return registry
  }

  /** Use the plugin manager's Host transport for one explicit registry comparison. */
  private selectedFetch(networkRoute: NetworkRouteSelection) {
    const manager = this.ownerContext.get('pluginManager')
    if (manager === undefined) throw new Error('Plugin manager is unavailable')
    return manager.createNetworkFetch(networkRoute)
  }
}
