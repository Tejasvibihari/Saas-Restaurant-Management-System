import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MongoMemoryServer } from 'mongodb-memory-server'

const here = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_ROOT = path.resolve(here, '../../uploads')

function listFiles(dir) {
    if (!fs.existsSync(dir)) return []
    const out = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) out.push(full, ...listFiles(full))
        else out.push(full)
    }
    return out
}

/**
 * Starts one in-memory MongoDB for the whole run and hands its URI to the
 * test files. Also snapshots server/uploads so files written by tests can be
 * removed afterwards (the app has no way to redirect its upload folder).
 */
export default async function setup({ provide }) {
    const mongod = await MongoMemoryServer.create()
    provide('mongoUri', mongod.getUri())

    const before = new Set(listFiles(UPLOADS_ROOT))

    return async () => {
        await mongod.stop()
        // Delete files and folders that did not exist before the run, deepest first.
        const created = listFiles(UPLOADS_ROOT)
            .filter((p) => !before.has(p))
            .sort((a, b) => b.length - a.length)
        for (const p of created) {
            try {
                const stat = fs.statSync(p)
                if (stat.isDirectory()) fs.rmdirSync(p)
                else fs.unlinkSync(p)
            } catch {
                // already gone or not empty; ignore
            }
        }
    }
}
