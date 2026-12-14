import { httpGetPublic } from '../../src/utils/publicUrl.js'
import { remoteTransport } from '../../src/services/upload.service.js'

/**
 * saveRemoteImage downloads through remoteTransport.get (src/utils/publicUrl.js). tests/setup/db.js
 * routes it through the stubbed global fetch so routeFetch() answers it like any outbound call.
 * The guard itself is tested against real local servers in tests/unit/publicUrl.test.js.
 */
export async function fetchBackedTransport(url) {
    const res = await fetch(url)
    return {
        status: res.status,
        contentType: res.headers.get('content-type') || '',
        body: Buffer.from(await res.arrayBuffer()),
    }
}

/** Use the real guarded transport in this test (only refused URLs may be used: no real network). */
export function useRealTransport() {
    remoteTransport.get.mockImplementation((url, options) => httpGetPublic(url, options))
}
