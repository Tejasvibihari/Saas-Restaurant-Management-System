import mongoose from 'mongoose'
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { mongoUri } from '../../src/config/env.js'
import { assertSafeTestDatabase } from './guard.js'
import { mailOutbox } from '../helpers/mail.js'
import dns from 'node:dns'
import { stubLookup } from '../helpers/dns.js'
import { fetchBackedTransport } from '../helpers/remote.js'
import { remoteTransport } from '../../src/services/upload.service.js'

vi.spyOn(remoteTransport, 'get')

// Check what the app itself will use, after config/env.js has run dotenv.
assertSafeTestDatabase(mongoUri)

beforeAll(async () => {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 })
    assertSafeTestDatabase(
        `mongodb://${mongoose.connection.host}:${mongoose.connection.port}/${mongoose.connection.name}`,
    )
    // Build unique indexes up front so duplicate-key tests behave like production.
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()))
})

beforeEach(async () => {
    await Promise.all((globalThis.__rateLimitStores ?? []).map((s) => s.resetAll()))
    mailOutbox.length = 0
    fetch.mockReset()
    fetch.mockImplementation(async (url) => {
        throw new Error(`Unexpected outbound fetch in test: ${String(url)}`)
    })
    dns.promises.lookup.mockImplementation(stubLookup())
    remoteTransport.get.mockImplementation(fetchBackedTransport)
})

afterEach(async () => {
    vi.useRealTimers()
    const collections = await mongoose.connection.db.collections()
    await Promise.all(collections.map((c) => c.deleteMany({})))
})

afterAll(async () => {
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
})
