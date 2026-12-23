import bodyParser from 'body-parser'
import compression from 'compression'
import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { port } from './src/config/env.js'
import corsMiddleware from './src/config/cors.js'
import connectDatabase from './src/config/database.js'
import routes from './src/routes/index.js'
import { googleCallback } from './src/modules/admin/auth/adminAuth.controller.js'
import { ADMIN_FOOD_DIR } from './src/services/localFoodImages.service.js'
import { UPLOADS_ROOT } from './src/services/upload.service.js'

const app = express()

app.use(corsMiddleware)
// Gzip JSON responses: the menu and POS payloads shrink ~5-8x on mobile data.
app.use(compression({ threshold: 1024 }))
app.use(bodyParser.json({ limit: '15mb' }))
app.use(bodyParser.urlencoded({ extended: false, limit: '15mb' }))

// Uploaded files are never run as pages: no content sniffing, and a sandbox CSP that blocks scripts
// (this also covers any SVG stored before SVG uploads were refused).
app.use(
    '/uploads',
    (request, response, next) => {
        response.setHeader('X-Content-Type-Options', 'nosniff')
        response.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox")
        next()
    },
    // Uploaded file names carry a random UUID and never change, so phones and
    // browsers may keep them; dish photos then load instantly on the next visit.
    express.static(UPLOADS_ROOT, { maxAge: '30d', immutable: true }),
)
app.use('/food', express.static(ADMIN_FOOD_DIR, { maxAge: '7d' }))
app.get('/api/auth/google/callback', googleCallback)
app.use('/api/v1', routes)
app.use((error, request, response, next) => {
    if (response.headersSent) {
        return next(error)
    }

    if (error.code === 11000) {
        const dupFields = Object.keys(error.keyPattern ?? error.keyValue ?? {})
        let message = 'A record with this value already exists.'
        if (dupFields.includes('email')) {
            message = 'An account with this email already exists.'
        } else if (dupFields.includes('phone')) {
            message = 'An account with this mobile number already exists.'
        } else if (dupFields.includes('slug')) {
            message = 'A category or item with this name already exists.'
        } else if (dupFields.includes('tableNumber')) {
            message = 'This table number already exists in the branch.'
        }
        return response.status(409).json({ message })
    }

    if (error.name === 'ValidationError' || error.name === 'CastError') {
        return response.status(400).json({ message: error.message })
    }

    // Body parser limit: its own text is "request entity too large".
    if (error.type === 'entity.too.large') {
        return response.status(413).json({
            message: 'The upload is too large. Please choose a smaller file and try again.',
        })
    }

    const statusCode = error.statusCode ?? error.status
    if (statusCode >= 400 && statusCode < 600) {
        if (statusCode >= 500) console.error('Upstream/service error:', error)
        return response.status(statusCode).json({ message: error.message })
    }

    console.error('Request failed:', error)
    return response.status(500).json({ message: 'Internal server error.' })
})

async function startServer() {
    await connectDatabase()

    const server = app.listen(port, () => {
        console.log(`Server listening on port ${port}`)
    })

    server.on('error', (error) => {
        console.error('HTTP server failed to start:', error)
        process.exitCode = 1
    })

    return server
}

if (
    process.argv[1] &&
    fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
    startServer().catch((error) => {
        console.error('Server startup failed:', error)
        process.exitCode = 1
    })
}

export { startServer }
export default app
