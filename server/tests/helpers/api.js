import request from 'supertest'
import app from '../../index.js'

export { app }
export const api = () => request(app)
export const V1 = '/api/v1'

/** Owner/manager/staff requests: Bearer token. */
export function asUser(token) {
    const agent = request(app)
    const wrap = (method) => (path) => agent[method](`${V1}${path}`).set('Authorization', `Bearer ${token}`)
    return { get: wrap('get'), post: wrap('post'), patch: wrap('patch'), put: wrap('put'), delete: wrap('delete') }
}

/** Super admin requests: cookie only (that is all requireSuperAdmin reads). */
export function asSuper(token) {
    const agent = request(app)
    const wrap = (method) => (path) => agent[method](`${V1}${path}`).set('Cookie', `superAdminToken=${encodeURIComponent(token)}`)
    return { get: wrap('get'), post: wrap('post'), patch: wrap('patch'), put: wrap('put'), delete: wrap('delete') }
}

/** Unauthenticated requests. */
export const anon = {
    get: (p) => request(app).get(`${V1}${p}`),
    post: (p) => request(app).post(`${V1}${p}`),
    patch: (p) => request(app).patch(`${V1}${p}`),
    put: (p) => request(app).put(`${V1}${p}`),
    delete: (p) => request(app).delete(`${V1}${p}`),
}

/** A tiny valid PNG as a data URL (1x1 pixel). */
export const PNG_DATA_URL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
