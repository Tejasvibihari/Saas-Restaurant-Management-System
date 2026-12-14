import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { HttpError } from '../utils/http.js'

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

/**
 * Downloads a remote http(s) image and saves it locally into `server/uploads/<folder>/`.
 * Returns `/uploads/...` on success, or `null` if the remote fetch fails.
 */
export async function saveRemoteImage(imageUrl, { folder = 'general', prefix = 'img' } = {}) {
    if (typeof imageUrl !== 'string' || !/^https?:\/\//i.test(imageUrl.trim())) {
        return null
    }

    try {
        const res = await fetch(imageUrl.trim(), {
            signal: AbortSignal.timeout(8000),
            headers: { 'User-Agent': 'Mozilla/5.0' },
        })
        if (!res.ok) return null

        const contentType = (res.headers.get('content-type') || '')
            .split(';')[0]
            .trim()
            .toLowerCase()
        const ext = MIME_TO_EXT[contentType]
        if (!ext) return null

        const arrayBuf = await res.arrayBuffer()
        const buffer = Buffer.from(arrayBuf)
        if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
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
 * Deletes a previously uploaded `/uploads/...` file from disk.
 * Ignores external URLs and missing files.
 */
export async function deleteLocalUpload(publicPath) {
    if (typeof publicPath !== 'string' || !publicPath.startsWith('/uploads/')) {
        return
    }

    const relative = publicPath.slice('/uploads/'.length)
    const targetPath = path.resolve(UPLOADS_ROOT, relative)
    if (!targetPath.startsWith(UPLOADS_ROOT + path.sep)) {
        return
    }

    await fs.unlink(targetPath).catch(() => {})
}
