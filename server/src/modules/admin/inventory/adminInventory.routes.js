import express from 'express'
import {
    requirePermission,
    requireSession,
} from '../../../middleware/requireAdmin.js'
import * as inventoryService from './adminInventory.service.js'

const router = express.Router()

router.use(requireSession)

function actorBranchId(request) {
    return request.userType !== 'admin' ? request.branchId : null
}

function actorName(request) {
    return request.authUser?.name || request.admin?.name || 'Admin'
}

router.get(
    '/',
    requirePermission('inventory.view', 'inventory.update'),
    async (request, response) => {
        const data = await inventoryService.getInventoryOverview(
            request.admin._id,
            request.query,
            actorBranchId(request),
        )
        response.json(data)
    },
)

router.get(
    '/transactions',
    requirePermission('inventory.view', 'inventory.update'),
    async (request, response) => {
        const data = await inventoryService.getInventoryTransactions(
            request.admin._id,
            request.query,
            actorBranchId(request),
        )
        response.json(data)
    },
)

router.get(
    '/expenses',
    requirePermission('inventory.view', 'inventory.update'),
    async (request, response) => {
        const data = await inventoryService.listInventoryExpenses(
            request.admin._id,
            request.query,
            actorBranchId(request),
        )
        response.json(data)
    },
)

router.post(
    '/expenses',
    requirePermission('inventory.update'),
    async (request, response) => {
        const expense = await inventoryService.createInventoryExpense(
            request.admin._id,
            request.body ?? {},
            actorBranchId(request),
            actorName(request),
        )
        response.status(201).json({ expense })
    },
)

router.patch(
    '/expenses/:id/settle',
    requirePermission('inventory.update'),
    async (request, response) => {
        const expense = await inventoryService.settleInventoryExpense(
            request.admin._id,
            request.params.id,
            actorBranchId(request),
            actorName(request),
        )
        response.json({ expense })
    },
)

router.delete(
    '/expenses/:id',
    requirePermission('inventory.update'),
    async (request, response) => {
        await inventoryService.deleteInventoryExpense(
            request.admin._id,
            request.params.id,
            actorBranchId(request),
        )
        response.json({ message: 'Expense record deleted.' })
    },
)

router.post(
    '/',
    requirePermission('inventory.update'),
    async (request, response) => {
        const item = await inventoryService.createInventoryItem(
            request.admin._id,
            request.body ?? {},
            actorBranchId(request),
            actorName(request),
        )
        response.status(201).json({ item })
    },
)

router.patch(
    '/:id',
    requirePermission('inventory.update'),
    async (request, response) => {
        const item = await inventoryService.updateInventoryItem(
            request.admin._id,
            request.params.id,
            request.body ?? {},
            actorBranchId(request),
        )
        response.json({ item })
    },
)

router.post(
    '/:id/adjust',
    requirePermission('inventory.update'),
    async (request, response) => {
        const item = await inventoryService.adjustInventoryStock(
            request.admin._id,
            request.params.id,
            request.body ?? {},
            actorBranchId(request),
            actorName(request),
        )
        response.json({ item })
    },
)

router.delete(
    '/:id',
    requirePermission('inventory.update'),
    async (request, response) => {
        await inventoryService.deleteInventoryItem(
            request.admin._id,
            request.params.id,
            actorBranchId(request),
        )
        response.json({ message: 'Inventory item deleted.' })
    },
)

export default router
