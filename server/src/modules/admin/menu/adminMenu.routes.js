import express from 'express'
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
router.post('/extract-from-file', requireManagerOrOwner, extractFromFile)
router.post('/bulk-import', requireManagerOrOwner, bulkImport)

export default router
