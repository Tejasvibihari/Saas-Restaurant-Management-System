import dns from 'node:dns'

/**
 * Tests never do real DNS. dns.promises.lookup (used by the SSRF guard) is stubbed in
 * tests/setup/env.js: "localhost" is loopback, every other name resolves to a public test address.
 * routeDns({ host: address }) overrides names for one test (reset before each test).
 */
export const PUBLIC_TEST_IP = '93.184.215.14'

export function stubLookup(overrides = {}) {
    return async (host, options = {}) => {
        const name = String(host).toLowerCase()
        let address = overrides[name] ?? (name === 'localhost' ? '127.0.0.1' : PUBLIC_TEST_IP)
        if (address instanceof Error) throw address
        const list = (Array.isArray(address) ? address : [address]).map((a) => ({ address: a, family: a.includes(':') ? 6 : 4 }))
        return options.all ? list : list[0]
    }
}

export function routeDns(overrides) {
    dns.promises.lookup.mockImplementation(stubLookup(overrides))
}
