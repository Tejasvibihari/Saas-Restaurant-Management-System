import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { NAV_ITEMS } from "./config/navigation";
import DashboardPage from "./features/admin/pages/DashboardPage";
import PagePlaceholder from "./features/admin/pages/PagePlaceholder";
import LoginPage from "./features/auth/pages/LoginPage";
import RequireSuperAdmin from "./features/auth/components/RequireSuperAdmin";
import FeaturesPage from "./features/featureCatalog/pages/FeaturesPage";
import AppReleasesPage from "./features/appReleases/pages/AppReleasesPage";
import AuditLogsPage from "./features/auditLogs/pages/AuditLogsPage";
import PlansPage from "./features/plans/pages/PlansPage";
import QrAnalyticsPage from "./features/qrAnalytics/pages/QrAnalyticsPage";
import RestaurantOverviewPage from "./features/restaurants/pages/RestaurantOverviewPage";
import RestaurantSetupPage from "./features/restaurants/pages/RestaurantSetupPage";
import RestaurantsPage from "./features/restaurants/pages/RestaurantsPage";
import SettingPage from "./features/settings/pages/SettingPage";
import SubscriptionsPage from "./features/subscriptions/pages/SubscriptionsPage";
import SupportPage from "./features/support/pages/SupportPage";
import UsersPage from "./features/users/pages/UsersPage";
import AdminLayout from "./layouts/AdminLayout";
import ConfirmProvider from "./components/ui/ConfirmProvider";
import ToastProvider from "./components/ui/ToastProvider";
import ThemeProvider from "./theme/ThemeProvider";

// Map a path to its real page. Anything not listed here gets a
// "coming soon" placeholder, so every sidebar item already works.
const PAGE_ELEMENTS = {
  "/dashboard": <DashboardPage />,
  "/restaurants": <RestaurantsPage />,
  "/qr-analytics": <QrAnalyticsPage />,
  "/features": <FeaturesPage />,
  "/plans": <PlansPage />,
  "/app-releases": <AppReleasesPage />,
  "/subscriptions": <SubscriptionsPage />,
  "/users": <UsersPage />,
  "/support": <SupportPage />,
  "/audit-logs": <AuditLogsPage />,
  "/settings": <SettingPage />,
};

const adminRoutes = [
  ...NAV_ITEMS.map((item) => ({
    path: item.to,
    element: PAGE_ELEMENTS[item.to] ?? <PagePlaceholder item={item} />,
  })),
  { path: "/restaurants/:id", element: <RestaurantOverviewPage /> },
  { path: "/restaurants/:id/setup", element: <RestaurantSetupPage /> },
];

const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/login" replace /> },
  { path: "/login", element: <LoginPage /> },
  { element: <RequireSuperAdmin />, children: [{ element: <AdminLayout />, children: adminRoutes }] },
  { path: "*", element: <Navigate to="/login" replace /> },
]);

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
        </ConfirmProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;