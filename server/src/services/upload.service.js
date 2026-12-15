import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { HttpError } from '../utils/http.js'
import { httpGetPublic } from '../utils/publicUrl.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
export const UPLOADS_ROOT = path.resolve(currentDir, '../../uploads')

// Raster formats only. SVG is not accepted: it can carry scripts that would run on the API origin.
const MIME_TO_EXT = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'image/x-icon': 'ico',
    'image/vnd.microsoft.icon': 'ico',
}

// The file's first bytes must match its declared type, so markup cannot be stored under an image label.
const MAGIC_BYTES = {
    png: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    jpg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    webp: (b) => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
    ico: (b) => b.length > 4 && b[0] === 0 && b[1] === 0 && (b[2] === 1 || b[2] === 2) && b[3] === 0,
}

export function isImageContent(buffer, ext) {
    return Boolean(MAGIC_BYTES[ext]?.(buffer))
}

/** Largest single image accepted from a browser upload. */
export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024

const DATA_URL_RE = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i

/**
 * Saves a base64 image data URL into `server/uploads/<folder>/` and returns
 * its public `/uploads/...` path.
 */
export async function saveBase64Image(dataUrl, { folder = 'general', prefix = 'img' } = {}) {
    const match = DATA_URL_RE.exec(String(dataUrl).trim())
    if (!match) {
        throw new HttpError(400, 'Invalid base64 image data URL.')
    }

    const mime = match[1].toLowerCase()
    const ext = MIME_TO_EXT[mime]
    if (!ext) {
        throw new HttpError(400, `Unsupported image type "${mime}".`)
    }

    const buffer = Buffer.from(match[2], 'base64')
    if (buffer.length === 0) {
        throw new HttpError(400, 'Image payload is empty.')
    }
    if (buffer.length > MAX_UPLOAD_IMAGE_BYTES) {
        throw new HttpError(413, 'Image is too large. Please upload an image of 5 MB or smaller.')
    }
    if (!isImageContent(buffer, ext)) {
        throw new HttpError(400, `The uploaded file is not a valid ${ext.toUpperCase()} image.`)
    }

    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '')
    const targetDir = path.resolve(UPLOADS_ROOT, safeFolder)
    if (!targetDir.startsWith(UPLOADS_ROOT)) {
        throw new HttpError(400, 'Invalid upload folder.')
    }

    await fs.mkdir(targetDir, { recursive: true })

    const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'img'
    const filename = `${safePrefix}-${crypto.randomUUID()}.${ext}`
    const filePath = path.join(targetDir, filename)

    await fs.writeFile(filePath, buffer)

    const urlFolder = safeFolder ? `${safeFolder.replace(/\\/g, '/')}/` : ''
    return `/uploads/${urlFolder}${filename}`
}

const MAX_REMOTE_IMAGE_BYTES = 5 * 1024 * 1024
const REMOTE_IMAGE_TIMEOUT_MS = 10_000

// The download transport, as an object so tests can stand in for the network.
export const remoteTransport = { get: httpGetPublic }

/**
 * Downloads a remote http(s) image and saves it locally into `server/uploads/<folder>/`.
 * Returns `/uploads/...` on success, or `null` if the remote fetch fails.
 */
export async function saveRemoteImage(imageUrl, { folder = 'general', prefix = 'img' } = {}) {
    if (typeof imageUrl !== 'string' || !/^https?:\/\//i.test(imageUrl.trim())) {
        return null
    }

    try {
        // SSRF guard (BUG-016): public addresses only, IP pinned at connect time, every redirect hop
        // checked, at most 5 MB and 10 s.
        const res = await remoteTransport.get(imageUrl.trim(), {
            maxBytes: MAX_REMOTE_IMAGE_BYTES,
            timeoutMs: REMOTE_IMAGE_TIMEOUT_MS,
        })
        if (!res || res.status < 200 || res.status >= 300) return null

        const contentType = (res.contentType || '').split(';')[0].trim().toLowerCase()
        const ext = MIME_TO_EXT[contentType]
        if (!ext) return null

        const buffer = res.body
        if (!buffer || buffer.length === 0 || buffer.length > MAX_REMOTE_IMAGE_BYTES) {
            return null
        }
        if (!isImageContent(buffer, ext)) return null

        const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '')
        const targetDir = path.resolve(UPLOADS_ROOT, safeFolder)
        if (!targetDir.startsWith(UPLOADS_ROOT)) return null

        await fs.mkdir(targetDir, { recursive: true })

        const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'img'
        const filename = `${safePrefix}-${crypto.randomUUID()}.${ext}`
        await fs.writeFile(path.join(targetDir, filename), buffer)

        const urlFolder = safeFolder ? `${safeFolder.replace(/\\/g, '/')}/` : ''
        return `/uploads/${urlFolder}${filename}`
    } catch {
        return null
    }
}

/**
 * Deletes a previously uploaded `/uploads/...` file from disk, but only a file inside the owner's own
 * folder `uploads/admin/<ownerId>/` (BUG-003): a stored path can point at anyone's file, so deletion
 * never trusts it. Without a valid owner id nothing is deleted. Ignores external URLs and missing files.
 */
export async function deleteLocalUpload(publicPath, ownerId) {
    if (typeof publicPath !== 'string' || !publicPath.startsWith('/uploads/')) {
        return
    }
    const owner = ownerId == null ? '' : String(ownerId)
    if (!/^[a-f0-9]{24}$/i.test(owner)) {
        return
    }

    const ownerRoot = path.resolve(UPLOADS_ROOT, 'admin', owner)
    const relative = publicPath.slice('/uploads/'.length)
    const targetPath = path.resolve(UPLOADS_ROOT, relative)
    if (!targetPath.startsWith(ownerRoot + path.sep)) {
        return
    }

    await fs.unlink(targetPath).catch(() => {})
}
