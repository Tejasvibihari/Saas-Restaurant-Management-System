import express from 'express'
import adminAuthRoutes from '../modules/admin/auth/adminAuth.routes.js'
import adminCouponsRoutes from '../modules/admin/coupons/adminCoupons.routes.js'
import adminDashboardRoutes from '../modules/admin/dashboard/adminDashboard.routes.js'
import adminInventoryRoutes from '../modules/admin/inventory/adminInventory.routes.js'
import adminMenuRoutes from '../modules/admin/menu/adminMenu.routes.js'
import adminNotificationsRoutes from '../modules/admin/notifications/adminNotifications.routes.js'
import adminOnboardingRoutes from '../modules/admin/onboarding/adminOnboarding.routes.js'
import adminOrdersRoutes from '../modules/admin/orders/adminOrders.routes.js'
import adminReportsRoutes from '../modules/admin/reports/adminReports.routes.js'
import adminSettingsRoutes from '../modules/admin/settings/adminSettings.routes.js'
import adminStaffRoutes from '../modules/admin/staff/adminStaff.routes.js'
import adminSupportRoutes from '../modules/admin/support/adminSupport.routes.js'
import adminTablesRoutes from '../modules/admin/tables/adminTables.routes.js'
import publicAnalyticsRoutes from '../modules/public/publicAnalytics.routes.js'
import publicAppVersionRoutes from '../modules/public/publicAppVersion.routes.js'
import publicMenuRoutes from '../modules/public/publicMenu.routes.js'
import publicOrdersRoutes from '../modules/public/publicOrders.routes.js'
import superAppReleasesRoutes from '../modules/superAdmin/appReleases/superAppReleases.routes.js'
import superAuditLogsRoutes from '../modules/superAdmin/auditLogs/superAuditLogs.routes.js'
import superDashboardRoutes from '../modules/superAdmin/dashboard/superDashboard.routes.js'
import superAuthRoutes from '../modules/superAdmin/auth/superAuth.routes.js'
import superFeaturesRoutes from '../modules/superAdmin/features/superFeatures.routes.js'
import superPlansRoutes from '../modules/superAdmin/plans/superPlans.routes.js'
import superQrAnalyticsRoutes from '../modules/superAdmin/qrAnalytics/superQrAnalytics.routes.js'
import superSettingsRoutes from '../modules/superAdmin/settings/superSettings.routes.js'
import superSupportRoutes from '../modules/superAdmin/support/superSupport.routes.js'
import superUsersRoutes from '../modules/superAdmin/users/superUsers.routes.js'

const router = express.Router()


router.use('/super-admin/app-releases', superAppReleasesRoutes)
router.use('/super-admin/audit-logs', superAuditLogsRoutes)
router.use('/super-admin/auth', superAuthRoutes)
router.use('/super-admin/dashboard', superDashboardRoutes)
router.use('/super-admin/qr-analytics', superQrAnalyticsRoutes)
router.use('/super-admin/settings', superSettingsRoutes)
router.use('/super-admin/support', superSupportRoutes)
router.use('/super-admin/features', superFeaturesRoutes)
router.use('/super-admin/plans', superPlansRoutes)
router.use('/super-admin/users', superUsersRoutes)

// Public Customer Routes
router.use('/public/analytics', publicAnalyticsRoutes)
router.use('/public/app-version', publicAppVersionRoutes)
router.use('/public/menu', publicMenuRoutes)
router.use('/public/orders', publicOrdersRoutes)

// Admin Routes 
router.use('/admin/auth', adminAuthRoutes)
router.use('/admin/coupons', adminCouponsRoutes)
router.use('/admin/dashboard', adminDashboardRoutes)
router.use('/admin/inventory', adminInventoryRoutes)
router.use('/admin/menu', adminMenuRoutes)
router.use('/admin/notifications', adminNotificationsRoutes)
router.use('/admin/onboarding', adminOnboardingRoutes)
router.use('/admin/orders', adminOrdersRoutes)
router.use('/admin/reports', adminReportsRoutes)
router.use('/admin/settings', adminSettingsRoutes)
router.use('/admin/staff', adminStaffRoutes)
router.use('/admin/support', adminSupportRoutes)
router.use('/admin/tables', adminTablesRoutes)


router.get('/health', (request, response) => {
    response.json({ status: 'ok' })
})

export default router