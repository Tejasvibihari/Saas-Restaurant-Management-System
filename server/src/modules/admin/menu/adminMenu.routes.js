import express from 'express'
import { requirePermission, requireSession } from '../../../middleware/requireAdmin.js'
import {
    bulkDeleteItems,
    bulkImport,
    createCategory,
    createItem,
    deleteCategory,
    deleteItem,
    extractFromFile,
    generateDescription,
    getCategories,
    getItems,
    searchImages,
    seedCategories,
    updateCategory,
    updateItem,
} from './adminMenu.controller.js'

const router = express.Router()

router.use(requireSession)

router.get(
    '/categories',
    requirePermission('menu.view', 'menu.availability', 'orders.view', 'orders.create'),
    getCategories,
)
router.post('/categories', requirePermission('menu.availability'), createCategory)
router.post('/categories/seed', requirePermission('menu.availability'), seedCategories)
router.patch('/categories/:id', requirePermission('menu.availability'), updateCategory)
router.delete('/categories/:id', requirePermission('menu.availability'), deleteCategory)

router.get(
    '/items',
    requirePermission('menu.view', 'menu.availability', 'orders.view', 'orders.create'),
    getItems,
)
router.post('/items', requirePermission('menu.availability'), createItem)
router.post('/items/bulk-delete', requirePermission('menu.availability'), bulkDeleteItems)
router.patch('/items/:id', requirePermission('menu.availability'), updateItem)
router.delete('/items/:id', requirePermission('menu.availability'), deleteItem)

router.get('/image-search', requirePermission('menu.availability'), searchImages)
router.post(
    '/generate-description',
    requirePermission('menu.availability'),
    generateDescription,
)
router.post('/extract-from-file', requirePermission('menu.availability'), extractFromFile)
router.post('/bulk-import', requirePermission('menu.availability'), bulkImport)

export default router
