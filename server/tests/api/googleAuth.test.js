import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import Admin from '../../src/models/admin/admin.model.js'
import MobileOAuthTicket from '../../src/models/admin/mobileOAuthTicket.model.js'
import { createGoogleMobileState, readGoogleMobileState } from '../../src/modules/admin/auth/adminAuth.service.js'
import { anon, api } from '../helpers/api.js'
import { createRestaurant } from '../helpers/factories.js'
import { routeFetch } from '../helpers/fetch.js'

const AUTH = '/admin/auth'
const profile = (over = {}) => ({
    aud: 'test-google-client-id',
    sub: 'google-sub-1',
    email: 'Google.User@Example.test',
    email_verified: 'true',
    name: 'Google User',
    picture: 'https://img.example/p.png',
    ...over,
})

describe('POST /admin/auth/google (ID token / access token)', () => {
    it('201 creates a new verified owner from an ID token', async () => {
        routeFetch([['oauth2.googleapis.com/tokeninfo', () => ({ body: profile() })]])
        const res = await anon.post(`${AUTH}/google`).send({ idToken: 'id-token' })
        expect(res.status).toBe(201)
        expect(res.body.user.email).toBe('google.user@example.test')
        expect(res.body.user.emailVerified).toBe(true)
        expect(res.body.user.authProviders).toEqual(['google'])
    })

    it('200 links Google to an existing email account', async () => {
        await createRestaurant({ email: 'google.user@example.test', emailVerified: false })
        routeFetch([['tokeninfo', () => ({ body: profile() })]])
        const res = await anon.post(`${AUTH}/google`).send({ idToken: 'id' })
        expect(res.status).toBe(200)
        const saved = await Admin.findOne({ email: 'google.user@example.test' }).select('+googleId')
        expect(saved.googleId).toBe('google-sub-1')
        expect(saved.authProviders).toEqual(expect.arrayContaining(['local', 'google']))
        expect(saved.emailVerified).toBe(true)
    })

    it('accepts a token for an additional allowed client id (mobile)', async () => {
        routeFetch([['tokeninfo', () => ({ body: profile({ aud: 'test-google-mobile-client-id' }) })]])
        expect((await anon.post(`${AUTH}/google`).send({ idToken: 'id' })).status).toBe(201)
    })

    it('401 for a token issued to another app (audience mismatch)', async () => {
        routeFetch([['tokeninfo', () => ({ body: profile({ aud: 'evil-app' }) })]])
        const res = await anon.post(`${AUTH}/google`).send({ idToken: 'id' })
        expect(res.status).toBe(401)
        expect(res.body.message).toMatch(/audience/)
    })

    it('401 when Google rejects the token', async () => {
        routeFetch([['tokeninfo', () => ({ status: 400, body: { error: 'invalid_token' } })]])
        expect((await anon.post(`${AUTH}/google`).send({ idToken: 'id' })).status).toBe(401)
    })

    it('401 when the Google email is not verified', async () => {
        routeFetch([['tokeninfo', () => ({ body: profile({ email_verified: 'false' }) })]])
        expect((await anon.post(`${AUTH}/google`).send({ idToken: 'id' })).status).toBe(401)
    })

    it('401 when the profile has no sub/email', async () => {
        routeFetch([['tokeninfo', () => ({ body: profile({ sub: undefined }) })]])
        expect((await anon.post(`${AUTH}/google`).send({ idToken: 'id' })).status).toBe(401)
    })

    it('403 for a suspended account', async () => {
        await createRestaurant({ email: 'google.user@example.test', status: 'suspended' })
        routeFetch([['tokeninfo', () => ({ body: profile() })]])
        expect((await anon.post(`${AUTH}/google`).send({ idToken: 'id' })).status).toBe(403)
    })

    it('access-token flow uses the userinfo endpoint', async () => {
        routeFetch([['oauth2/v3/userinfo', () => ({ body: { sub: 'g2', email: 'acc@example.test', email_verified: true, name: 'A' } })]])
        const res = await anon.post(`${AUTH}/google`).send({ accessToken: 'at' })
        expect(res.status).toBe(201)
        const [, init] = fetch.mock.calls[0]
        expect(init.headers.Authorization).toBe('Bearer at')
    })

    it('access-token flow: 401 on rejection and on unverified email', async () => {
        routeFetch([['userinfo', () => ({ status: 401, body: {} })]])
        expect((await anon.post(`${AUTH}/google`).send({ accessToken: 'at' })).status).toBe(401)
        routeFetch([['userinfo', () => ({ body: { sub: 'g', email: 'x@example.test', email_verified: false } })]])
        expect((await anon.post(`${AUTH}/google`).send({ accessToken: 'at' })).status).toBe(401)
    })

    it('400 when neither token is sent', async () => {
        expect((await anon.post(`${AUTH}/google`).send({})).status).toBe(400)
    })
})

describe('GET /admin/auth/google (web redirect) and callbacks', () => {
    it('redirects to Google with the client id and a sanitised state', async () => {
        const res = await anon.get(`${AUTH}/google?redirect=//evil.example`)
        expect(res.status).toBe(302)
        const url = new URL(res.headers.location)
        expect(url.host).toBe('accounts.google.com')
        expect(url.searchParams.get('client_id')).toBe('test-google-client-id')
        expect(url.searchParams.get('state')).toBe('/')
    })

    it('keeps a safe relative redirect in state', async () => {
        const res = await anon.get(`${AUTH}/google?redirect=/orders`)
        expect(new URL(res.headers.location).searchParams.get('state')).toBe('/orders')
    })

    it.each([`${AUTH}/google/callback`, '/../auth/google/callback'])('callback without a code redirects to /login with an error (%s)', async (path) => {
        const url = path.startsWith('/..') ? '/api/auth/google/callback' : `/api/v1${path}`
        const res = await api().get(`${url}?error=access_denied`)
        expect(res.status).toBe(302)
        expect(res.headers.location).toMatch(/^http:\/\/localhost:5174\/login\?error=/)
    })

    it('callback exchanges the code, sets the cookie and redirects to the state path', async () => {
        routeFetch([
            ['tokeninfo', () => ({ body: profile() })],
            ['oauth2.googleapis.com/token', () => ({ body: { id_token: 'idt' } })],
        ])
        const res = await anon.get(`${AUTH}/google/callback?code=abc&state=/menu`)
        expect(res.status).toBe(302)
        expect(res.headers.location).toBe('http://localhost:5174/menu')
        expect(res.headers['set-cookie'].join(';')).toMatch(/adminToken=/)
    })

    it('callback with a failing code exchange redirects with an error', async () => {
        routeFetch([['oauth2.googleapis.com/token', () => ({ status: 400, body: {} })]])
        const res = await anon.get(`${AUTH}/google/callback?code=bad&state=/`)
        expect(res.headers.location).toMatch(/login\?error=Failed/)
    })
})

describe('mobile Google sign-in (state + one-time ticket)', () => {
    const APP_REDIRECT = 'saasrestaurant://oauth/google'

    it('/google/mobile/start returns state and an authorization URL', async () => {
        const res = await anon.post(`${AUTH}/google/mobile/start`).send({ redirectUri: APP_REDIRECT })
        expect(res.status).toBe(200)
        expect(res.body.state).toMatch(/^[a-f0-9]{64}$/)
        const url = new URL(res.body.authorizationUrl)
        expect(url.searchParams.get('state')).toMatch(/^mobile\./)
    })

    it.each(['https://evil.example/cb', 'saasrestaurant://oauth/google?x=1', 'exp://8.8.8.8/--/oauth/google', ''])(
        '/google/mobile/start rejects redirect %s',
        async (redirectUri) => {
            const res = await anon.post(`${AUTH}/google/mobile/start`).send({ redirectUri })
            expect(res.status).toBe(400)
        },
    )

    it('accepts an Expo Go dev redirect on a private LAN IP', async () => {
        const res = await anon.post(`${AUTH}/google/mobile/start`).send({ redirectUri: 'exp://192.168.1.20:8081/--/oauth/google' })
        expect(res.status).toBe(200)
    })

    it('full flow: callback issues a ticket; the ticket can be exchanged exactly once', async () => {
        const clientState = crypto.randomBytes(32).toString('hex')
        const state = createGoogleMobileState(clientState, APP_REDIRECT)
        routeFetch([
            ['tokeninfo', () => ({ body: profile() })],
            ['oauth2.googleapis.com/token', () => ({ body: { id_token: 'idt' } })],
        ])
        const cb = await api().get(`/api/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`)
        expect(cb.status).toBe(302)
        const back = new URL(cb.headers.location)
        expect(back.protocol).toBe('saasrestaurant:')
        expect(back.searchParams.get('state')).toBe(clientState)
        const ticket = back.searchParams.get('ticket')
        expect(ticket).toMatch(/^[a-f0-9]{64}$/)

        const ex = await anon.post(`${AUTH}/google/mobile/exchange`).send({ ticket })
        expect(ex.status).toBe(200)
        expect(ex.body.token).toBeTruthy()
        expect(ex.body.user.email).toBe('google.user@example.test')

        const again = await anon.post(`${AUTH}/google/mobile/exchange`).send({ ticket })
        expect(again.status).toBe(401)
    })

    it('callback with a cancelled sign-in sends the error back to the app', async () => {
        const state = createGoogleMobileState(crypto.randomBytes(32).toString('hex'), APP_REDIRECT)
        const cb = await api().get(`/api/auth/google/callback?error=access_denied&state=${encodeURIComponent(state)}`)
        expect(new URL(cb.headers.location).searchParams.get('error')).toMatch(/cancelled/)
    })

    it('callback where the exchange fails sends the error back to the app', async () => {
        const state = createGoogleMobileState(crypto.randomBytes(32).toString('hex'), APP_REDIRECT)
        routeFetch([['oauth2.googleapis.com/token', () => ({ status: 500, body: {} })]])
        const cb = await api().get(`/api/auth/google/callback?code=x&state=${encodeURIComponent(state)}`)
        expect(new URL(cb.headers.location).searchParams.get('error')).toMatch(/Failed/)
    })

    it('400 for a tampered mobile state', async () => {
        const state = createGoogleMobileState(crypto.randomBytes(32).toString('hex'), APP_REDIRECT)
        const tampered = state.slice(0, -2) + (state.endsWith('AA') ? 'BB' : 'AA')
        const cb = await api().get(`/api/auth/google/callback?code=x&state=${encodeURIComponent(tampered)}`)
        expect(cb.status).toBe(400)
    })

    it('readGoogleMobileState rejects expired, future-dated and malformed states', () => {
        expect(readGoogleMobileState(undefined)).toBeNull()
        expect(readGoogleMobileState('mobile.1.2.3.4')).toBeNull()
        const cs = crypto.randomBytes(32).toString('hex')
        const realNow = Date.now
        try {
            Date.now = () => realNow() - 11 * 60 * 1000
            const old = createGoogleMobileState(cs, APP_REDIRECT)
            Date.now = realNow
            expect(readGoogleMobileState(old)).toBeNull()
            Date.now = () => realNow() + 5 * 60 * 1000
            const future = createGoogleMobileState(cs, APP_REDIRECT)
            Date.now = realNow
            expect(readGoogleMobileState(future)).toBeNull()
        } finally {
            Date.now = realNow
        }
        expect(readGoogleMobileState(createGoogleMobileState(cs, APP_REDIRECT))).toEqual({ clientState: cs, redirectUri: APP_REDIRECT })
    })

    it('createGoogleMobileState rejects a bad client state', () => {
        expect(() => createGoogleMobileState('short', APP_REDIRECT)).toThrow(/mobile OAuth state/)
    })

    it('/google/mobile/exchange: 400 malformed ticket, 401 expired ticket', async () => {
        expect((await anon.post(`${AUTH}/google/mobile/exchange`).send({ ticket: 'abc' })).status).toBe(400)
        const ticket = crypto.randomBytes(32).toString('hex')
        await MobileOAuthTicket.create({
            ticketHash: crypto.createHash('sha256').update(ticket).digest('hex'),
            token: 't',
            user: {},
            expiresAt: new Date(Date.now() - 1000),
        })
        expect((await anon.post(`${AUTH}/google/mobile/exchange`).send({ ticket })).status).toBe(401)
    })
})
