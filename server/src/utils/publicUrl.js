import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'

/**
 * SSRF guard for URLs the server fetches on a user's behalf (BUG-016).
 *
 * httpGetPublic() connects only to public addresses. The DNS lookup is done once, inside the socket's
 * own `lookup` hook: every address is checked and the connection uses exactly those addresses, so a
 * second lookup cannot swap in an internal address (DNS rebinding). Redirects are followed by hand and
 * each hop goes through the same check. Response size and total time are capped.
 */

const BLOCKED = new net.BlockList()
for (const [address, prefix] of [
    ['0.0.0.0', 8], // "this" network
    ['10.0.0.0', 8], // private
    ['100.64.0.0', 10], // carrier-grade NAT
    ['127.0.0.0', 8], // loopback
    ['169.254.0.0', 16], // link-local, cloud metadata (169.254.169.254)
    ['172.16.0.0', 12], // private
    ['192.0.0.0', 24], // IETF protocol assignments
    ['192.168.0.0', 16], // private
    ['198.18.0.0', 15], // benchmarking
    ['224.0.0.0', 4], // multicast
    ['240.0.0.0', 4], // reserved, broadcast
]) {
    BLOCKED.addSubnet(address, prefix, 'ipv4')
}
for (const [address, prefix] of [
    ['::', 128], // unspecified
    ['::1', 128], // loopback
    ['fc00::', 7], // unique local
    ['fe80::', 10], // link-local
    ['ff00::', 8], // multicast
]) {
    BLOCKED.addSubnet(address, prefix, 'ipv6')
}

/** IPv4 hidden inside an IPv6 address (::ffff:a.b.c.d, ::a.b.c.d, NAT64 64:ff9b::a.b.c.d). */
function embeddedIpv4(address) {
    const lower = address.toLowerCase()
    const dotted = lower.match(/^(?:::ffff:|::|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/)
    if (dotted) return dotted[1]
    const hex = lower.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
    if (hex) {
        const hi = parseInt(hex[1], 16)
        const lo = parseInt(hex[2], 16)
        return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
    }
    return null
}

export function isPublicAddress(address) {
    const family = net.isIP(address)
    if (family === 4) return !BLOCKED.check(address, 'ipv4')
    if (family === 6) {
        const v4 = embeddedIpv4(address)
        if (v4) return isPublicAddress(v4)
        return !BLOCKED.check(address, 'ipv6')
    }
    return false
}

function blockedError(host) {
    const error = new Error(`Refusing to connect to a non-public address for ${host}`)
    error.code = 'ERR_BLOCKED_ADDRESS'
    return error
}

/**
 * A `lookup` for http.request: resolves once, refuses the whole host if any address is not allowed,
 * and hands the checked addresses straight to the socket.
 */
export function pinnedLookup(isAllowed = isPublicAddress) {
    return (hostname, options, callback) => {
        dns.promises.lookup(hostname, { all: true, verbatim: true }).then(
            (list) => {
                if (!list.length || !list.every((a) => isAllowed(a.address))) {
                    callback(blockedError(hostname))
                } else if (options?.all) {
                    callback(null, list)
                } else {
                    callback(null, list[0].address, list[0].family)
                }
            },
            (error) => callback(error),
        )
    }
}

function parseHttpUrl(raw) {
    let url
    try {
        url = new URL(raw)
    } catch {
        return null
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.username || url.password) return null
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (!host || host === 'localhost' || host.endsWith('.localhost')) return null
    return url
}

function requestOnce(url, { isAllowed, maxBytes, timeoutMs }) {
    return new Promise((resolve) => {
        if (timeoutMs <= 0) return resolve(null)
        // Literal IPs never reach `lookup`, so check them here.
        const host = url.hostname.replace(/^\[|\]$/g, '')
        if (net.isIP(host) && !isAllowed(host)) return resolve(null)

        let settled = false
        const done = (value) => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            resolve(value)
        }
        const client = url.protocol === 'https:' ? https : http
        const req = client.request(
            url,
            {
                method: 'GET',
                agent: false,
                lookup: pinnedLookup(isAllowed),
                headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'image/*' },
            },
            (res) => {
                const status = res.statusCode ?? 0
                if (status >= 300 && status < 400) {
                    res.resume()
                    req.destroy()
                    return done({ status, location: res.headers.location ?? null })
                }
                const declared = Number(res.headers['content-length'])
                if (Number.isFinite(declared) && declared > maxBytes) {
                    req.destroy()
                    return done(null)
                }
                const chunks = []
                let size = 0
                res.on('data', (chunk) => {
                    size += chunk.length
                    if (size > maxBytes) {
                        req.destroy()
                        done(null)
                        return
                    }
                    chunks.push(chunk)
                })
                res.on('end', () =>
                    done({
                        status,
                        contentType: String(res.headers['content-type'] || ''),
                        body: Buffer.concat(chunks),
                    }),
                )
                res.on('error', () => done(null))
            },
        )
        const timer = setTimeout(() => {
            req.destroy()
            done(null)
        }, timeoutMs)
        req.on('error', () => done(null))
        req.end()
    })
}

/**
 * GET a URL from a public address only. Returns { status, contentType, body } for the final response,
 * or null when the URL is refused, a hop is blocked, it is too big, too slow or fails.
 * `isAllowed` exists for tests (local servers); callers must leave it as the default.
 */
export async function httpGetPublic(
    rawUrl,
    { maxBytes = 5 * 1024 * 1024, timeoutMs = 10_000, maxRedirects = 3, isAllowed = isPublicAddress } = {},
) {
    const deadline = Date.now() + timeoutMs
    let target = rawUrl
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
        const url = parseHttpUrl(target)
        if (!url) return null
        const res = await requestOnce(url, { isAllowed, maxBytes, timeoutMs: deadline - Date.now() })
        if (!res) return null
        if (res.status >= 300 && res.status < 400) {
            if (!res.location) return null
            target = new URL(res.location, url).href
            continue
        }
        return res
    }
    return null
}
