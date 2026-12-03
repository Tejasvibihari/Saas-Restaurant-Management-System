import express from 'express'
import { requireSession } from '../../../middleware/requireAdmin.js'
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

router.get('/categories', getCategories)
router.post('/categories', createCategory)
router.post('/categories/seed', seedCategories)
router.patch('/categories/:id', updateCategory)
router.delete('/categories/:id', deleteCategory)

router.get('/items', getItems)
router.post('/items', createItem)
router.post('/items/bulk-delete', bulkDeleteItems)
router.patch('/items/:id', updateItem)
router.delete('/items/:id', deleteItem)

router.get('/image-search', searchImages)
router.post('/generate-description', generateDescription)
router.post('/extract-from-file', extractFromFile)
router.post('/bulk-import', bulkImport)

export default router
