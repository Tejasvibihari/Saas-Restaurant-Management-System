import express from 'express'
import rateLimit from 'express-rate-limit'
import {
    requireManagerOrOwner,
    requirePermission,
    requireSession,
} from '../../../middleware/requireAdmin.js'
import {
    bulkDeleteItems,
    bulkImport,
    createCategory,
    createItem,
    deleteCategory,
    deleteItem,
    extractFromFile,
    generateDescription,
    getAiModels,
    getCategories,
    getItems,
    searchImages,
    seedCategories,
    updateCategory,
    unlockAiModels,
    updateItem,
} from './adminMenu.controller.js'

const router = express.Router()

// Slows down guessing of the premium-AI PIN.
const aiPinRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many PIN attempts. Try again in a few minutes.' },
})

router.use(requireSession)

router.get(
    '/categories',
    requirePermission('menu.view', 'menu.availability', 'orders.view', 'orders.create'),
    getCategories,
)
router.post('/categories', requireManagerOrOwner, createCategory)
router.post('/categories/seed', requireManagerOrOwner, seedCategories)
router.patch('/categories/:id', requireManagerOrOwner, updateCategory)
router.delete('/categories/:id', requireManagerOrOwner, deleteCategory)

router.get(
    '/items',
    requirePermission('menu.view', 'menu.availability', 'orders.view', 'orders.create'),
    getItems,
)
router.post('/items', requireManagerOrOwner, createItem)
router.post('/items/bulk-delete', requireManagerOrOwner, bulkDeleteItems)
router.patch('/items/:id', requireManagerOrOwner, updateItem)
router.delete('/items/:id', requireManagerOrOwner, deleteItem)

router.get('/image-search', requireManagerOrOwner, searchImages)
router.post('/generate-description', requireManagerOrOwner, generateDescription)
router.get('/ai-models', requireManagerOrOwner, getAiModels)
router.post('/ai-models/unlock', requireManagerOrOwner, aiPinRateLimit, unlockAiModels)
router.post('/extract-from-file', requireManagerOrOwner, extractFromFile)
router.post('/bulk-import', requireManagerOrOwner, bulkImport)

export default router
