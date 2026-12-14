/**
 * Answers the app's outbound fetch calls. Each route is [matcher, responder]:
 * matcher is a string (substring of the URL) or RegExp; responder returns
 * { status, body } or throws to simulate a network failure.
 */
export function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

export function routeFetch(routes) {
    fetch.mockImplementation(async (input, init) => {
        const url = typeof input === 'string' ? input : input?.url ?? String(input)
        for (const [match, respond] of routes) {
            const hit = typeof match === 'string' ? url.includes(match) : match.test(url)
            if (hit) {
                const out = await respond(url, init)
                if (out instanceof Response) return out
                return jsonResponse(out?.body ?? {}, out?.status ?? 200)
            }
        }
        throw new Error(`Unexpected outbound fetch in test: ${url}`)
    })
}

export function fetchCalls(substring) {
    return fetch.mock.calls.filter(([u]) => String(typeof u === 'string' ? u : u?.url).includes(substring))
}
