// Pure helpers and shared services: semver, http utils, staff permissions, notification dispatch,
// image uploads, local food image matching.
import fs from 'node:fs'
import path from 'node:path'
import nodemailer from 'nodemailer'
import { describe, expect, it, vi } from 'vitest'
import AdminSetting from '../../src/models/admin/adminSetting.model.js'
import SuperSetting from '../../src/models/superAdmin/superSetting.model.js'
import { sanitizePermissions, ROLE_DEFAULT_PERMISSIONS, VALID_PERMISSION_KEYS } from '../../src/modules/admin/staff/staffPermissions.js'
import { canonicalFoodTokens, listLocalFoodImages, LOCAL_STRONG_SCORE, normalizeFoodText, rankLocalFoodImages, tokenSimilarity } from '../../src/services/localFoodImages.service.js'
import {
    dispatchExternalOrderAlerts,
    isOrderEventEnabled,
    renderUniversalTemplate,
    sendAuthOtpEmail,
    sendSmtpEmail,
    sendWhatsAppAlert,
} from '../../src/services/notificationDispatch.service.js'
import { deleteLocalUpload, remoteTransport, saveBase64Image, saveRemoteImage, UPLOADS_ROOT } from '../../src/services/upload.service.js'
import { assertKnownFields, assertObjectId, escapeRegExp, HttpError, isObjectId, isPlainObject, parseBooleanQuery, parseStringQuery } from '../../src/utils/http.js'
import { compareVersions, parseVersion } from '../../src/utils/semver.js'
import { PNG_DATA_URL } from '../helpers/api.js'
import { useRealTransport } from '../helpers/remote.js'
import { createRestaurant } from '../helpers/factories.js'
import { fetchCalls, routeFetch } from '../helpers/fetch.js'
import { mailOutbox } from '../helpers/mail.js'

const OWNER = 'aaaaaaaaaaaaaaaaaaaaaaaa'
const onDisk = (p) => path.join(UPLOADS_ROOT, p.replace(/^\/uploads\//, ''))
const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`

describe('semver', () => {
    it('parses 1 / 1.2 / v1.2.3 and rejects suffixes', () => {
        expect(parseVersion('1')).toMatchObject({ normalized: '1.0.0' })
        expect(parseVersion(' v1.2.3 ')).toMatchObject({ major: 1, minor: 2, patch: 3, sortKey: 100020003 })
        for (const bad of ['1.2.3-beta', '1.2.3+4', '1.2.3.4', '', 'abc', '12345', null, 3]) expect(parseVersion(bad)).toBeNull()
    })

    it('compares numerically, not as text', () => {
        expect(compareVersions('1.10.0', '1.9.9')).toBe(1)
        expect(compareVersions('1.2', '1.2.0')).toBe(0)
        expect(compareVersions('0.9', '1')).toBe(-1)
        expect(() => compareVersions('x', '1')).toThrow('Invalid version.')
    })
})

describe('utils/http', () => {
    it('HttpError carries a status', () => {
        const e = new HttpError(418, 'teapot')
        expect(e).toBeInstanceOf(Error)
        expect(e).toMatchObject({ statusCode: 418, message: 'teapot' })
    })

    it('object id helpers', () => {
        expect(isObjectId('a'.repeat(24))).toBe(true)
        expect(isObjectId('g'.repeat(24))).toBe(false)
        expect(isObjectId(123)).toBe(false)
        expect(() => assertObjectId('x', 'menu id')).toThrow('Invalid menu id.')
    })

    it('query parsers', () => {
        expect(parseBooleanQuery(undefined, 'x')).toBeUndefined()
        expect(parseBooleanQuery('true', 'x')).toBe(true)
        expect(parseBooleanQuery('false', 'x')).toBe(false)
        expect(() => parseBooleanQuery('1', 'x')).toThrow(/"x" must be/)
        expect(parseStringQuery(' a ', 's')).toBe('a')
        expect(() => parseStringQuery(['a', 'b'], 's')).toThrow(/single value/)
    })

    it('escapeRegExp makes user text literal', () => {
        expect(new RegExp(escapeRegExp('a.b*(c)')).test('a.b*(c)')).toBe(true)
        expect(new RegExp(`^${escapeRegExp('.*')}$`).test('anything')).toBe(false)
    })

    it('isPlainObject / assertKnownFields', () => {
        expect(isPlainObject({})).toBe(true)
        expect(isPlainObject([])).toBe(false)
        expect(isPlainObject(new Date())).toBe(false)
        expect(isPlainObject(null)).toBe(false)
        expect(() => assertKnownFields({ name: 1, _id: 'x', createdAt: 1 }, ['name'])).not.toThrow()
        expect(() => assertKnownFields({ evil: 1 }, ['name'])).toThrow('Unknown field "evil".')
    })
})

describe('staff permissions', () => {
    it('role defaults when no list is given; unknown keys dropped; duplicates removed', () => {
        expect(sanitizePermissions('kitchen')).toEqual(ROLE_DEFAULT_PERMISSIONS.kitchen)
        expect(sanitizePermissions('mystery')).toEqual(ROLE_DEFAULT_PERMISSIONS.other)
        expect(sanitizePermissions('waiter', ['orders.view', 'orders.view', 'admin.everything', '*'])).toEqual(['orders.view'])
        expect(sanitizePermissions('waiter', [])).toEqual([])
    })

    it('every role default only uses catalogue keys', () => {
        for (const perms of Object.values(ROLE_DEFAULT_PERMISSIONS)) {
            for (const p of perms) expect(VALID_PERMISSION_KEYS.has(p)).toBe(true)
        }
    })

    it('the returned list is a copy (callers cannot mutate the defaults)', () => {
        sanitizePermissions('kitchen').push('staff.manage')
        expect(ROLE_DEFAULT_PERMISSIONS.kitchen).not.toContain('staff.manage')
    })
})

describe('notification dispatch', () => {
    it('renderUniversalTemplate fills known vars and blanks unknown/null ones', () => {
        expect(renderUniversalTemplate('Hi {{name}}, order {{no}} {{missing}}{{nul}}', { name: 'Asha', no: 7, nul: null })).toBe('Hi Asha, order 7 ')
        expect(renderUniversalTemplate(undefined)).toBe('')
    })

    it('isOrderEventEnabled honours the owner switches', () => {
        expect(isOrderEventEnabled(null, 'order_created')).toBe(true)
        expect(isOrderEventEnabled({ notifications: { events: { newOrder: false } } }, 'order_created')).toBe(false)
        expect(isOrderEventEnabled({ notifications: { events: { orderCancelled: false } } }, 'order_cancelled')).toBe(false)
        expect(isOrderEventEnabled({ notifications: { events: { newOrder: false } } }, 'payment_submitted')).toBe(true)
    })

    it('sendSmtpEmail: env fallback, platform settings override, port 587 forces STARTTLS', async () => {
        expect(await sendSmtpEmail({ to: 'a@x.test', subject: 's', text: 't' })).toBe(true)
        expect(mailOutbox.at(-1)).toMatchObject({ to: 'a@x.test', subject: 's' })

        nodemailer.createTransport.mockClear()
        await sendSmtpEmail({
            to: 'b@x.test',
            subject: 's',
            text: 't',
            html: '<b>t</b>',
            superSettings: { notifications: { fromName: 'Plat', fromEmail: 'no@plat.test', replyToEmail: 'help@plat.test', smtp: { host: 'mail.plat.test', port: 587, secure: true, user: 'u', pass: 'p' } } },
        })
        expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({ host: 'mail.plat.test', port: 587, secure: false, auth: { user: 'u', pass: 'p' } }))
        expect(mailOutbox.at(-1)).toMatchObject({ from: '"Plat" <no@plat.test>', replyTo: 'help@plat.test', html: '<b>t</b>' })
        expect(await sendSmtpEmail({ to: '', subject: 's' })).toBe(false)
    })

    it('BUG-014: sendSmtpEmail decrypts the saved password; a bad one fails without falling back or leaking', async () => {
        const { encryptSecret } = await import('../../src/utils/secretBox.js')
        const smtp = { host: 'mail.plat.test', port: 465, secure: true, user: 'u' }
        nodemailer.createTransport.mockClear()
        await sendSmtpEmail({ to: 'c@x.test', subject: 's', text: 't', superSettings: { notifications: { smtp: { ...smtp, pass: encryptSecret('real-pass') } } } })
        expect(nodemailer.createTransport).toHaveBeenLastCalledWith(expect.objectContaining({ auth: { user: 'u', pass: 'real-pass' } }))

        // nothing saved: SMTP_PASS from the environment, as before
        await sendSmtpEmail({ to: 'c@x.test', subject: 's', text: 't', superSettings: { notifications: { smtp: { ...smtp, pass: '' } } } })
        expect(nodemailer.createTransport).toHaveBeenLastCalledWith(expect.objectContaining({ auth: { user: 'u', pass: 'not-a-real-password' } }))

        const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
        const calls = nodemailer.createTransport.mock.calls.length
        const bad = encryptSecret('real-pass').replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))
        const err = await sendSmtpEmail({ to: 'c@x.test', subject: 's', text: 't', superSettings: { notifications: { smtp: { ...smtp, pass: bad } } } }).catch((e) => e)
        expect(err).toBeInstanceOf(Error)
        expect(err.message).not.toContain('real-pass')
        expect(nodemailer.createTransport.mock.calls.length).toBe(calls) // never tried SMTP_PASS instead
        expect(JSON.stringify(errors.mock.calls)).not.toContain('real-pass')
        errors.mockRestore()
    })

    it('sendAuthOtpEmail uses the platform settings', async () => {
        await SuperSetting.getSettings()
        expect(await sendAuthOtpEmail({ to: 'otp@x.test', subject: 'Code', text: '123456' })).toBe(true)
    })

    it('sendWhatsAppAlert posts a template or text message; skips without credentials', async () => {
        let body
        routeFetch([['graph.facebook.com', (u, init) => {
            body = JSON.parse(init.body)
            expect(init.headers.Authorization).toBe('Bearer tok')
            return { body: {} }
        }]])
        const cfg = { phoneNumberId: '123', accessToken: 'tok' }
        expect(await sendWhatsAppAlert({ to: '+91 98765-43210', templateName: 'order_alert', whatsappConfig: cfg })).toBe(true)
        expect(body).toMatchObject({ to: '919876543210', type: 'template', template: { name: 'order_alert' } })
        await sendWhatsAppAlert({ to: '98765', bodyText: 'hello', whatsappConfig: cfg })
        expect(body).toMatchObject({ type: 'text', text: { body: 'hello' } })
        expect(await sendWhatsAppAlert({ to: '98765', whatsappConfig: {} })).toBe(false)
        expect(fetchCalls('graph.facebook.com')).toHaveLength(2)
    })

    it('dispatchExternalOrderAlerts sends WhatsApp to owner and customer only when enabled; never throws', async () => {
        const { admin, branch } = await createRestaurant({ restaurantName: 'Chai Point' })
        routeFetch([['graph.facebook.com', () => ({ body: {} })]])
        const args = { adminId: admin._id, branch: branch.toObject(), eventType: 'order_created', title: 't', message: 'm', orderData: { customerPhone: '9000000001', orderNumber: 'ORD-1', total: 100 } }

        await dispatchExternalOrderAlerts(args)
        expect(fetchCalls('graph.facebook.com')).toHaveLength(0) // owner has not enabled WhatsApp

        await AdminSetting.create({ adminId: admin._id, notifications: { whatsappEnabled: true, whatsapp: { phoneNumberId: '1', accessToken: 't', recipientPhone: '9000000002' } } })
        await dispatchExternalOrderAlerts(args)
        expect(fetchCalls('graph.facebook.com')).toHaveLength(2)

        routeFetch([['graph.facebook.com', () => { throw new Error('network down') }]])
        await expect(dispatchExternalOrderAlerts(args)).resolves.toBeUndefined()
    })
})

describe('upload.service', () => {
    it('saves a PNG data URL under the folder and deletes it again', async () => {
        const url = await saveBase64Image(PNG_DATA_URL, { folder: `admin/${OWNER}/logos`, prefix: 'logo' })
        expect(url).toMatch(new RegExp(`^/uploads/admin/${OWNER}/logos/logo-[0-9a-f-]{36}\\.png$`))
        expect(fs.existsSync(onDisk(url))).toBe(true)
        await deleteLocalUpload(url, OWNER)
        expect(fs.existsSync(onDisk(url))).toBe(false)
    })

    it.each([
        ['not a data url'],
        ['data:text/html;base64,PGgxPg=='],
        ['data:image/gif;base64,R0lGODlhAQABAAAAACw='],
        ['data:image/png;base64,'],
        ['data:image/png;base64,***'],
    ])('rejects %s with 400', async (input) => {
        await expect(saveBase64Image(input)).rejects.toMatchObject({ statusCode: 400 })
    })

    it('folder and prefix cannot escape the uploads root', async () => {
        await expect(saveBase64Image(PNG_DATA_URL, { folder: '../../etc' })).rejects.toMatchObject({ statusCode: 400 })
        const url = await saveBase64Image(PNG_DATA_URL, { folder: 'admin/unit-prefix', prefix: '../evil' })
        expect(url).toMatch(/^\/uploads\/admin\/unit-prefix\/evil-/)
        expect(path.resolve(onDisk(url)).startsWith(UPLOADS_ROOT)).toBe(true)
        fs.rmSync(onDisk(url))
    })

    it('deleteLocalUpload ignores outside paths, traversal and external URLs', async () => {
        const outside = path.join(UPLOADS_ROOT, '..', 'package.json')
        expect(fs.existsSync(outside)).toBe(true)
        await deleteLocalUpload('/uploads/../package.json')
        await deleteLocalUpload('/uploads/..%2F..%2Fpackage.json')
        await deleteLocalUpload('https://cdn.test/uploads/a.png')
        await deleteLocalUpload(null)
        await deleteLocalUpload('/uploads/does-not-exist.png')
        await deleteLocalUpload('/uploads/../package.json', OWNER)
        expect(fs.existsSync(outside)).toBe(true)
    })

    // BUG-003 (FIXED): deletion only ever touches the owner's own folder.
    it('BUG-003: deleteLocalUpload deletes only inside uploads/admin/<owner>/', async () => {
        const other = 'bbbbbbbbbbbbbbbbbbbbbbbb'
        const mine = await saveBase64Image(PNG_DATA_URL, { folder: `admin/${OWNER}/menu` })
        const theirs = await saveBase64Image(PNG_DATA_URL, { folder: `admin/${other}/menu` })
        const shared = await saveBase64Image(PNG_DATA_URL, { folder: 'admin/menu' })
        try {
            await deleteLocalUpload(theirs, OWNER) // someone else's folder
            await deleteLocalUpload(shared, OWNER) // legacy shared folder
            await deleteLocalUpload(`/uploads/admin/${OWNER}/../${other}/menu/${path.basename(theirs)}`, OWNER) // traversal
            await deleteLocalUpload(mine) // no owner given
            await deleteLocalUpload(mine, '../..') // not an id
            for (const u of [mine, theirs, shared]) expect(fs.existsSync(onDisk(u))).toBe(true)

            await deleteLocalUpload(mine, OWNER)
            expect(fs.existsSync(onDisk(mine))).toBe(false)
        } finally {
            for (const u of [mine, theirs, shared]) fs.rmSync(onDisk(u), { force: true })
        }
    })

    it('saveRemoteImage stores an image response and ignores bad ones', async () => {
        const png = Buffer.from(PNG_DATA_URL.split(',')[1], 'base64')
        routeFetch([
            ['img.test/ok.png', () => new Response(png, { headers: { 'Content-Type': 'image/png; charset=binary' } })],
            ['img.test/page', () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } })],
            ['img.test/404', () => new Response('', { status: 404 })],
            ['img.test/down', () => { throw new Error('timeout') }],
        ])
        const url = await saveRemoteImage('https://img.test/ok.png', { folder: 'admin/unit-remote' })
        expect(fs.existsSync(onDisk(url))).toBe(true)
        fs.rmSync(onDisk(url))
        expect(await saveRemoteImage('https://img.test/page')).toBeNull()
        expect(await saveRemoteImage('https://img.test/404')).toBeNull()
        expect(await saveRemoteImage('https://img.test/down')).toBeNull()
        expect(await saveRemoteImage('file:///etc/passwd')).toBeNull()
        expect(await saveRemoteImage(42)).toBeNull()
    })

    // BUG-002 (FIXED): only raster images are stored, and the bytes must match the declared type.
    it('BUG-002: SVG data URLs are rejected', async () => {
        await expect(saveBase64Image(svgDataUrl, { folder: 'admin/unit-svg' })).rejects.toMatchObject({ statusCode: 400 })
    })

    it('BUG-002: markup disguised as png/jpeg/webp/ico is rejected', async () => {
        const svg = svgDataUrl.split(',')[1]
        const folder = `admin/unit-disguised-${Date.now()}`
        for (const type of ['png', 'jpeg', 'webp', 'x-icon']) {
            await expect(saveBase64Image(`data:image/${type};base64,${svg}`, { folder })).rejects.toMatchObject({ statusCode: 400 })
        }
        expect(fs.existsSync(path.join(UPLOADS_ROOT, folder))).toBe(false) // nothing written
    })

    it('BUG-002: real jpeg, webp and ico headers are accepted', async () => {
        const samples = {
            jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]),
            webp: Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x1a, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(4)]),
            'x-icon': Buffer.from([0, 0, 1, 0, 1, 0, 16, 16]),
        }
        for (const [type, bytes] of Object.entries(samples)) {
            const url = await saveBase64Image(`data:image/${type};base64,${bytes.toString('base64')}`, { folder: 'admin/unit-raster' })
            expect(fs.existsSync(onDisk(url))).toBe(true)
            fs.rmSync(onDisk(url))
        }
    })

    it('BUG-002: saveRemoteImage does not store SVG or markup served as an image', async () => {
        const svg = Buffer.from(svgDataUrl.split(',')[1], 'base64')
        routeFetch([
            ['img.test/a.svg', () => new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } })],
            ['img.test/fake.png', () => new Response(svg, { headers: { 'Content-Type': 'image/png' } })],
        ])
        expect(await saveRemoteImage('https://img.test/a.svg')).toBeNull()
        expect(await saveRemoteImage('https://img.test/fake.png')).toBeNull()
    })

    // BUG-016 (FIXED): the guard itself (IP pinning, redirects, size, timeout) is tested in tests/unit/publicUrl.test.js.
    it('BUG-016: saveRemoteImage downloads only through the guarded transport, capped at 5 MB and 10 s', async () => {
        useRealTransport()
        expect(await saveRemoteImage('http://169.254.169.254/latest/meta-data/')).toBeNull()
        expect(remoteTransport.get).toHaveBeenCalledWith('http://169.254.169.254/latest/meta-data/', { maxBytes: 5 * 1024 * 1024, timeoutMs: 10_000 })
        expect(fetch).not.toHaveBeenCalled()
    })
})

describe('upload size limit', () => {
    it('an image over 5 MB is refused with a clear 413', async () => {
        const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(5 * 1024 * 1024)])
        await expect(saveBase64Image(`data:image/png;base64,${png.toString('base64')}`, { folder: 'admin/unit-size' }))
            .rejects.toMatchObject({ statusCode: 413, message: expect.stringMatching(/5 MB or smaller/) })
    })
})

describe('local food image matching', () => {
    it('normalises dish names and maps synonyms', () => {
        expect(normalizeFoodText('  Paneer-Tikka (Spicy)!! ')).toMatch(/^paneer tikka spicy$/)
        expect(canonicalFoodTokens('Chicken Biryani').length).toBeGreaterThan(0)
        expect(tokenSimilarity('paneer', 'paneer')).toBe(1)
        expect(tokenSimilarity('paneer', 'pizza')).toBeLessThan(0.5)
    })

    it('ranks the closest catalogue images first', () => {
        const catalog = ['paneer-tikka.webp', 'chicken-biryani.webp', 'masala-dosa.webp'].map((file) => ({
            file,
            name: file.replace(/\.webp$/, '').replace(/-/g, ' '),
            url: `/food/${file}`,
            tokens: canonicalFoodTokens(file.replace(/\.webp$/, '').replace(/-/g, ' ')),
        }))
        const ranked = rankLocalFoodImages('Paneer Tikka Masala', catalog)
        expect(ranked[0]?.file ?? ranked[0]?.entry?.file ?? JSON.stringify(ranked[0])).toMatch(/paneer-tikka/)
        expect(rankLocalFoodImages('Ice cream sundae', catalog)).toHaveLength(0)
    })

    it('every image in public/food is the best match for its own name (or ties with a photo of the same dish)', () => {
        const catalog = listLocalFoodImages()
        expect(catalog.length).toBeGreaterThan(0)
        for (const entry of catalog) {
            const [top] = rankLocalFoodImages(entry.baseName, catalog)
            expect(top?.entry.normSingular, entry.filename).toBe(entry.normSingular)
        }
    })

    it.each([
        ['Kadai Chicken', 'Chicken Kaadhi.webp'],
        ['BBQ Chicken Chilli', 'Barbeque Chicken Chilli.jpg'],
        ['Barbecue Chicken', 'Barbeque Chicken Chilli.jpg'],
        ['Chicken Rara', 'Ra Ra Chicken.jpg'],
        ['Mutton Roganjosh', 'Mutton Rogan Josh.jpg'],
        ['Mutton Kali Mirch', 'Mutton Kali Mirch (Mutton Black Pepper).webp'],
        ['Kung Pao Mushroom', 'Kung Pao Baby Corn Mushroom.jpg'],
        ['Kadai Paneer', 'Kadai Paneer.webp'],
        ['Pav Bhaji', 'Pav Bhaji.webp'],
        ['Aloo Matar', 'Aaloo Muttor.jpg'],
        ['Mushroom Matar Masala', 'Mushroom Muttor Masala.jpg'],
        ['Mutton Masala Curry', 'Mutton Curry.webp'],
        ['Mushroom Matar', 'Mushroom Muttor Masala.jpg'],
        ['Moong Dal', 'Dal Tadka.webp'],
        ['Veg Korma', 'Veg Khurma.jpg'],
        ['Veg Jalfrezi', 'Veg Jalfreji.jpg'],
        ['Paneer Jalfrezi', 'Paneer Jhalfreji.jpg'],
        ['Chicken Manchow Soup', 'Chicken Munchow Soup.jpg'],
        ['Moong Dal Halwa', 'Mung Dal Halwa.jpg'],
        ['Boondi Raita', 'Bundi Raita.jpg'],
        ['Paneer Makhani', 'Paneer Makhan Wala.jpg'],
        ['Sweet Corn Soup', 'Veg Sweet Corn Soup.jpg'],
        ['Hot and Sour Soup', 'Veg Hot & Sour Soup.jpg'],
        ['Paneer Tikka', 'Paneer Tikka.jpg'],
        ['Paneer Tikka Masala', 'Paneer Tikka Masala.webp'],
    ])('library photo for "%s" is %s', (dish, filename) => {
        const [top] = rankLocalFoodImages(dish, listLocalFoodImages())
        expect(top.entry.filename).toBe(filename)
        expect(top.score).toBeGreaterThanOrEqual(LOCAL_STRONG_SCORE)
    })
})
