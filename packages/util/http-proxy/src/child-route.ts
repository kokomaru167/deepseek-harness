/** Proxy environment and URL-aware relay for one package-manager operation. */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { connect as connectTcp, type Socket } from 'node:net'
import { connect as connectTls } from 'node:tls'
import { Readable, type Duplex } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createSelectedFetch } from './selected-fetch.ts'
import { LOOPBACK_NO_PROXY, PROXY_ENV_NAMES } from './policy.ts'
import { assertNetworkRouteSelection, resolveNetworkRoute, type NetworkRouteSelection, type SystemProxyResolver } from './selection.ts'

/** Environment overrides and resources owned by one child operation. */
export interface ChildNetworkRoute {
  readonly env: Readonly<Record<string, string>>
  readonly close: () => Promise<void>
  readonly [Symbol.asyncDispose]: () => Promise<void>
}

/** Clear both spellings so a child cannot inherit a different process policy. */
function environment(proxy: string, noProxy: string): Record<string, string> {
  const env = Object.fromEntries(PROXY_ENV_NAMES.map(name => [name, ''])) as Record<string, string>
  for (const name of ['http_proxy', 'HTTP_PROXY', 'https_proxy', 'HTTPS_PROXY']) env[name] = proxy
  for (const name of ['no_proxy', 'NO_PROXY']) env[name] = noProxy
  // pnpm also reads .npmrc and npm_config_*; these overrides take precedence over profile files.
  for (const name of ['npm_config_proxy', 'NPM_CONFIG_PROXY']) env[name] = proxy
  for (const name of ['npm_config_https_proxy', 'NPM_CONFIG_HTTPS_PROXY']) env[name] = proxy
  for (const name of ['npm_config_noproxy', 'NPM_CONFIG_NOPROXY']) env[name] = noProxy
  // Git's runtime config overrides the user's global and repository proxy settings for this child.
  const inheritedCount = Number(process.env.GIT_CONFIG_COUNT ?? 0)
  const slot = Number.isSafeInteger(inheritedCount) && inheritedCount >= 0 ? inheritedCount : 0
  env['GIT_CONFIG_COUNT'] = String(slot + 1)
  env[`GIT_CONFIG_KEY_${slot}`] = 'http.proxy'
  env[`GIT_CONFIG_VALUE_${slot}`] = proxy
  return env
}

/** Open a tunnel to a target, either directly or through the resolved upstream proxy. */
async function tunnel(
  target: URL, authority: string, port: number, selection: NetworkRouteSelection, system?: SystemProxyResolver,
): Promise<Socket> {
  const route = await resolveNetworkRoute(selection, target, system)
  if (route.mode === 'direct') return await new Promise<Socket>((resolve, reject) => {
    const socket = connectTcp({ host: target.hostname.replace(/^\[|\]$/g, ''), port }, () => resolve(socket))
    socket.once('error', reject)
  })
  const upstream = new URL(route.url)
  const upstreamPort = Number(upstream.port || (upstream.protocol === 'https:' ? 443 : 80))
  return await new Promise<Socket>((resolve, reject) => {
    const socket = upstream.protocol === 'https:'
      ? connectTls({ host: upstream.hostname, port: upstreamPort, servername: upstream.hostname })
      : connectTcp({ host: upstream.hostname, port: upstreamPort })
    let answer = Buffer.alloc(0)
    const fail = (error: Error): void => { socket.destroy(); reject(error) }
    socket.once('error', fail)
    socket.once(upstream.protocol === 'https:' ? 'secureConnect' : 'connect', () => {
      socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`)
    })
    socket.on('data', function onData(chunk: Buffer) {
      answer = Buffer.concat([answer, chunk])
      if (answer.length > 8192) { fail(new Error('Upstream proxy response exceeded 8 KiB')); return }
      const end = answer.indexOf('\r\n\r\n')
      if (end < 0) return
      socket.off('data', onData)
      if (!/^HTTP\/1\.[01] 200(?: |\r)/.test(answer.toString('latin1', 0, end))) {
        fail(new Error('Upstream proxy refused the tunnel'))
        return
      }
      socket.off('error', fail)
      const tail = answer.subarray(end + 4)
      if (tail.length > 0) socket.unshift(tail)
      resolve(socket)
    })
  })
}

/** Route HTTP requests and HTTPS CONNECT tunnels through the same per-URL selection. */
async function relay(selection: NetworkRouteSelection, system?: SystemProxyResolver): Promise<ChildNetworkRoute> {
  const selected = createSelectedFetch(selection, system)
  const sockets = new Set<Duplex>()
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    void (async () => {
      const target = new URL(request.url ?? '')
      if (target.protocol !== 'http:' && target.protocol !== 'https:') throw new Error('Unsupported proxy request URL')
      const headers = new Headers()
      for (const [name, value] of Object.entries(request.headers)) {
        if (name === 'host' || name === 'connection' || name === 'proxy-connection' || value === undefined) continue
        for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item)
      }
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
      const upstream = await selected.fetch(target, {
        method: request.method, headers,
        ...hasBody ? { body: Readable.toWeb(request) as ReadableStream, duplex: 'half' } : {},
      } as RequestInit)
      response.writeHead(upstream.status, Object.fromEntries(upstream.headers))
      if (upstream.body === null) response.end()
      else await pipeline(Readable.from(upstream.body), response)
    })().catch((error) => {
      if (!response.headersSent) response.writeHead(502)
      response.end(error instanceof Error ? error.message : 'Proxy request failed')
    })
  })
  server.on('connect', (request, client, head) => {
    sockets.add(client)
    client.once('close', () => sockets.delete(client))
    void (async () => {
      const authority = request.url ?? ''
      const match = /^(?:\[[0-9a-f:.]+\]|[^:/?#@\s]+):([0-9]{1,5})$/i.exec(authority)
      const port = Number(match?.[1])
      if (match === null || port < 1 || port > 65535) throw new Error('Invalid CONNECT target')
      const target = new URL(`https://${authority}/`)
      const upstream = await tunnel(target, authority, port, selection, system)
      sockets.add(upstream)
      upstream.once('close', () => sockets.delete(upstream))
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head.length > 0) upstream.write(head)
      client.pipe(upstream).pipe(client)
      client.once('error', () => upstream.destroy())
      upstream.once('error', () => client.destroy())
    })().catch(() => { client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n') })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('Local proxy relay has no port')
  const env = environment(`http://127.0.0.1:${address.port}`, LOOPBACK_NO_PROXY.join(','))
  const close = async (): Promise<void> => {
    for (const socket of sockets) socket.destroy()
    await Promise.all([new Promise<void>(resolve => server.close(() => resolve())), selected.close()])
  }
  return { env, close, [Symbol.asyncDispose]: close }
}

/**
 * Pin a child process to one choice; system mode evaluates every destination through a loopback relay.
 * @param selection - the operation's explicit route.
 * @param system - operating-system resolver needed by system mode.
 * @returns environment overrides and a disposer to call after every child has settled.
 */
export async function createChildNetworkRoute(selection: NetworkRouteSelection, system?: SystemProxyResolver): Promise<ChildNetworkRoute> {
  assertNetworkRouteSelection(selection)
  if (selection.mode === 'system') {
    if (system === undefined) throw new Error('System proxy selection is unavailable in this application')
    return relay(selection, system)
  }
  const env = environment(selection.mode === 'proxy' ? selection.url : '', selection.mode === 'direct' ? '*' : LOOPBACK_NO_PROXY.join(','))
  const close = async (): Promise<void> => {}
  return { env, close, [Symbol.asyncDispose]: close }
}
