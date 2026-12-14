import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import { anon } from '../helpers/api.js'
import { mongoUri } from '../../src/config/env.js'

describe('test harness', () => {
    it('uses an in-memory *_test database, never server/.env', () => {
        expect(mongoUri).toMatch(/^mongodb:\/\/127\.0\.0\.1:\d+\/rms_.*_test$/)
        expect(mongoose.connection.name).toMatch(/_test$/)
        expect(mongoose.connection.name).not.toBe('saas_restaurant_management')
    })

    it('GET /health returns ok', async () => {
        const res = await anon.get('/health')
        expect(res.status).toBe(200)
        expect(res.body).toEqual({ status: 'ok' })
    })

    it('blocks real outbound HTTP', async () => {
        await expect(fetch('https://example.com')).rejects.toThrow(/Unexpected outbound fetch/)
    })
})
