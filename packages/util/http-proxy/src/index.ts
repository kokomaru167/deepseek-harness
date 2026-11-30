/**
 * Outbound HTTP proxy support for DeepSeek Harness.
 *
 * Node's built-in `fetch` ignores `HTTP_PROXY` and friends, so every harness request would connect
 * directly no matter what the user exported. The launcher resolves one policy from the launch
 * environment and installs it as undici's global dispatcher, which is what `fetch` resolves — so
 * LLM adapters, web search, and MCP over HTTP are covered without touching their code.
 *
 * This is a library, not a plugin: the launch policy stays process-wide, while callers that own an
 * explicit operation choice construct and dispose their own transport.
 *
 * The explicit fetch and child-process routes do not modify concurrent requests.
 * @module @deepseek-ai/dsh-http-proxy
 */


export {
  clearedProxyEnv,
  createRouteDispatcher,
  installProxyFromEnvironment,
  proxyEnvironmentForChild,
  proxyRouteFor,
  type DispatcherOptions,
  type ProxyRoute,
} from './install.ts'

export { assertNetworkRouteSelection, environmentSystemProxyResolver, resolveNetworkRoute, selectNetworkRoute } from './selection.ts'
export type { NetworkRoute, NetworkRouteSelection, SystemProxyResolver } from './types.ts'
export { createSelectedFetch, type SelectedFetch } from './selected-fetch.ts'
export { createChildNetworkRoute, type ChildNetworkRoute } from './child-route.ts'
