// Deletes the upload folders of every restaurant in the E2E database (server/uploads/admin/<id>/).
export default async function globalTeardown() {
    try {
        const res = await fetch('http://127.0.0.1:3020/cleanup', { method: 'POST' })
        const { removed = [] } = await res.json()
        if (removed.length) console.log(`E2E cleanup: removed ${removed.length} upload folder(s)`)
    } catch (error) {
        console.warn(`E2E cleanup skipped: ${error.message}`)
    }
}
