import express from 'express'
import { requireSuperAdmin } from '../../../middleware/requireSuperAdmin.js'
import {
    exportAuditLogs,
    getAuditLog,
    getAuditLogs,
} from './superAuditLogs.controller.js'

const router = express.Router()

router.use(requireSuperAdmin)
router.get('/', getAuditLogs)
router.get('/export', exportAuditLogs)
router.get('/:id', getAuditLog)

export default router
