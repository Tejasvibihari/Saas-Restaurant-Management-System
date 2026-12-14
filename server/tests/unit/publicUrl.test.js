// BUG-016: the SSRF guard used for remote images (src/utils/publicUrl.js), against real local servers.
// "Public" server: 127.0.0.2, allowed only through ALLOW_PUBLIC (a test-only policy).
// "Internal" server: 127.0.0.1, which must never receive a request.
// DNS is the stubbed dns.promises.lookup (tests/helpers/dns.js); nothing leaves the machine.
import dns from 'node:dns'
import http from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { httpGetPublic, isPublicAddress } from '../../src/utils/publicUrl.js'
import { routeDns } from '../helpers/dns.js'

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
const ALLOW_PUBLIC = (address) => address === '127.0.0.2' || isPublicAddress(address)

let publicServer
let internalServer
let publicHits = []
let internalHits = []
let pub // http://127.0.0.2:<port>
let internalPort

function listen(handler, host) {
    return new Promise((resolve) => {
        const server = http.createServer(handler)
        server.listen(0, host, () => resolve(server))
    })
}

beforeAll(async () => {
    publicServer = await listen((req, res) => {
        publicHits.push(req.url)
        const [route, arg] = req.url.split('?')
        if (route === '/ok.png') {
            res.writeHead(200, { 'Content-Type': 'image/png' })
            return res.end(PNG)
        }
        if (route === '/redirect') {
            res.writeHead(302, { Location: decodeURIComponent(arg) })
            return res.end()
        }
        if (route === '/loop') {
            res.writeHead(302, { Location: '/loop' })
            return res.end()
        }
        if (route === '/declared-big') {
            res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': String(6 * 1024 * 1024) })
            return res.end() // the client must give up before reading
        }
        if (route === '/stream-big') {
            res.writeHead(200, { 'Content-Type': 'image/png' }) // chunked, no Content-Length
            const chunk = Buffer.alloc(256 * 1024)
            let sent = 0
            const pump = () => {
                while (sent < Number(arg)) {
                    sent += chunk.length
                    if (!res.write(chunk)) return res.once('drain', pump)
                }
                res.end()
            }
            return pump()
        }
        if (route === '/hang') return // never answers
        res.writeHead(404)
        res.end()
    }, '127.0.0.2')
    internalServer = await listen((req, res) => {
        internalHits.push(req.url)
        res.writeHead(200, { 'Content-Type': 'image/png' })
        res.end(PNG)
    }, '127.0.0.1')
    pub = `http://127.0.0.2:${publicServer.address().port}`
    internalPort = internalServer.address().port
})

afterAll(async () => {
    publicServer.closeAllConnections?.()
    internalServer.closeAllConnections?.()
    await Promise.all([publicServer, internalServer].map((s) => new Promise((r) => s.close(r))))
})

const reset = () => {
    publicHits = []
    internalHits = []
}

describe('httpGetPublic (BUG-016)', () => {
    it('downloads from an allowed address, by IP or by hostname', async () => {
        reset()
        routeDns({ 'cdn.test': '127.0.0.2' })
        const byIp = await httpGetPublic(`${pub}/ok.png`, { isAllowed: ALLOW_PUBLIC })
        expect(byIp).toMatchObject({ status: 200, contentType: 'image/png' })
        expect(byIp.body.equals(PNG)).toBe(true)
        const byName = await httpGetPublic(`http://cdn.test:${publicServer.address().port}/ok.png`, { isAllowed: ALLOW_PUBLIC })
        expect(byName.status).toBe(200)
    })

    it('with the default policy, loopback / private / metadata addresses are never connected to', async () => {
        reset()
        routeDns({ 'internal.evil.test': '127.0.0.1', 'mixed.evil.test': ['93.184.215.14', '127.0.0.1'], 'v6.evil.test': '::ffff:127.0.0.1' })
        for (const url of [
            `http://127.0.0.1:${internalPort}/`,
            `http://internal.evil.test:${internalPort}/`,
            `http://mixed.evil.test:${internalPort}/`,
            `http://v6.evil.test:${internalPort}/`,
            `http://localhost:${internalPort}/`,
            `http://0x7f000001:${internalPort}/`,
            `http://2130706433:${internalPort}/`,
            `http://[::1]:${internalPort}/`,
            'http://169.254.169.254/latest/meta-data/',
            'http://10.0.0.5/admin',
            'http://user:pw@cdn.test/a.png',
            'ftp://cdn.test/a.png',
        ]) {
            expect(await httpGetPublic(url)).toBeNull()
        }
        expect(internalHits).toEqual([])
    })

    it('a public URL that redirects to 127.0.0.1 or 169.254.169.254 is refused at the redirect', async () => {
        reset()
        const toLoopback = `${pub}/redirect?${encodeURIComponent(`http://127.0.0.1:${internalPort}/secret`)}`
        const toMetadata = `${pub}/redirect?${encodeURIComponent('http://169.254.169.254/latest/meta-data/iam/')}`
        routeDns({ 'internal.evil.test': '127.0.0.1' })
        const toInternalName = `${pub}/redirect?${encodeURIComponent(`http://internal.evil.test:${internalPort}/secret`)}`

        expect(await httpGetPublic(toLoopback, { isAllowed: ALLOW_PUBLIC })).toBeNull()
        expect(await httpGetPublic(toMetadata, { isAllowed: ALLOW_PUBLIC })).toBeNull()
        expect(await httpGetPublic(toInternalName, { isAllowed: ALLOW_PUBLIC })).toBeNull()
        expect(publicHits).toHaveLength(3) // the public first hops were made…
        expect(internalHits).toEqual([]) // …but no redirect target was ever contacted
    })

    it('a public-to-public redirect is followed; a redirect loop stops after 3 redirects', async () => {
        reset()
        const ok = await httpGetPublic(`${pub}/redirect?${encodeURIComponent('/ok.png')}`, { isAllowed: ALLOW_PUBLIC })
        expect(ok.status).toBe(200)
        reset()
        expect(await httpGetPublic(`${pub}/loop`, { isAllowed: ALLOW_PUBLIC })).toBeNull()
        expect(publicHits).toHaveLength(4) // first request + 3 redirects
    })

    it('DNS rebinding: one lookup per connection, and the socket uses the address that passed the check', async () => {
        reset()
        let calls = 0
        dns.promises.lookup.mockImplementation(async (host, options) => {
            calls += 1
            // First answer is "public"; every later answer is internal.
            const address = calls === 1 ? '127.0.0.2' : '127.0.0.1'
            const list = [{ address, family: 4 }]
            return options?.all ? list : list[0]
        })
        const port = publicServer.address().port
        const res = await httpGetPublic(`http://rebind.test:${port}/ok.png`, { isAllowed: ALLOW_PUBLIC })
        expect(res.status).toBe(200)
        expect(calls).toBe(1)
        expect(publicHits).toEqual(['/ok.png'])

        // A second connection to the same name is looked up and checked again: now internal, refused.
        reset()
        expect(await httpGetPublic(`http://rebind.test:${port}/ok.png`, { isAllowed: ALLOW_PUBLIC })).toBeNull()
        expect(internalHits).toEqual([])
    })

    it('size cap: a declared or streamed body over the limit is dropped (default 5 MB)', async () => {
        reset()
        expect(await httpGetPublic(`${pub}/declared-big`, { isAllowed: ALLOW_PUBLIC })).toBeNull()
        expect(await httpGetPublic(`${pub}/stream-big?${5 * 1024 * 1024 + 256 * 1024}`, { isAllowed: ALLOW_PUBLIC })).toBeNull()
        const small = await httpGetPublic(`${pub}/stream-big?${1024 * 1024}`, { isAllowed: ALLOW_PUBLIC })
        expect(small.body.length).toBeLessThanOrEqual(5 * 1024 * 1024)
        expect(await httpGetPublic(`${pub}/stream-big?${1024 * 1024}`, { isAllowed: ALLOW_PUBLIC, maxBytes: 1000 })).toBeNull()
    })

    it('timeout: a server that never answers is abandoned at the deadline', async () => {
        const started = Date.now()
        expect(await httpGetPublic(`${pub}/hang`, { isAllowed: ALLOW_PUBLIC, timeoutMs: 300 })).toBeNull()
        expect(Date.now() - started).toBeLessThan(3000)
    })
})

describe('isPublicAddress', () => {
    it.each([
        ['8.8.8.8', true], ['93.184.215.14', true], ['2606:4700::1111', true], ['172.32.0.1', true],
        ['127.0.0.1', false], ['127.0.0.2', false], ['10.0.0.1', false], ['172.16.5.4', false], ['192.168.1.1', false],
        ['169.254.169.254', false], ['100.64.0.1', false], ['0.0.0.0', false], ['224.0.0.1', false], ['255.255.255.255', false],
        ['::1', false], ['::', false], ['fc00::1', false], ['fd00::1', false], ['fe80::1', false],
        ['::ffff:10.0.0.1', false], ['::ffff:7f00:1', false], ['64:ff9b::a9fe:a9fe', false], ['not-an-ip', false],
    ])('%s → %s', (address, expected) => {
        expect(isPublicAddress(address)).toBe(expected)
    })
})
