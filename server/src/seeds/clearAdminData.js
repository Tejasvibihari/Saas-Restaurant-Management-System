import mongoose from 'mongoose'
import { mongoUri } from '../config/env.js'
import Admin from '../models/admin/admin.model.js'
import AdminSetting from '../models/admin/adminSetting.model.js'
import Branch from '../models/admin/branch.model.js'
import BranchManager from '../models/admin/branchManager.model.js'
import BranchStaff from '../models/admin/branchStaff.model.js'
import InventoryItem from '../models/admin/inventoryItem.model.js'
import InventoryTransaction from '../models/admin/inventoryTransaction.model.js'
import MenuCategory from '../models/admin/menuCategory.model.js'
import MenuItem from '../models/admin/menuItem.model.js'
import Notification from '../models/admin/notification.model.js'
import Order from '../models/admin/order.model.js'
import QrEvent from '../models/admin/qrEvent.model.js'
import SignupOtp from '../models/admin/signupOtp.model.js'
import Table from '../models/admin/table.model.js'

if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to clear admin data in production mode.')
    process.exit(1)
}

const TARGETS = [
    ['orders (customer & order data)', Order],
    ['inventory_transactions', InventoryTransaction],
    ['inventory_items', InventoryItem],
    ['notifications', Notification],
    ['menu_items', MenuItem],
    ['menu_categories', MenuCategory],
    ['tables', Table],
    ['qr_events', QrEvent],
    ['branch_staff', BranchStaff],
    ['branch_managers', BranchManager],
    ['branches', Branch],
    ['admin_settings', AdminSetting],
    ['signup_otps', SignupOtp],
    ['admins', Admin],
]

async function clearAdminData() {
    await mongoose.connect(mongoUri)
    console.log('Connected to MongoDB. Clearing all admin & customer data...')

    try {
        for (const [label, Model] of TARGETS) {
            const res = await Model.deleteMany({})
            console.log(`- Deleted ${res.deletedCount} from ${label}`)
        }
        console.log('Done! Super Admin, Plans, Features, and Platform Settings were preserved.')
    } finally {
        await mongoose.disconnect()
    }
}

clearAdminData().catch((err) => {
    console.error('Failed to clear admin data:', err)
    process.exit(1)
})
