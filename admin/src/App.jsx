import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { NAV_ITEMS } from "./config/navigation";
import {
  OnboardingRoute,
  ProtectedRoute,
  PublicOnlyRoute,
} from "./features/auth/components/RouteGuards";
import LoginPage from "./features/auth/pages/LoginPage";
import CouponsPage from "./features/coupons/pages/CouponsPage";
import DashboardPage from "./features/dashboard/pages/DashboardPage";
import InventoryDashboardPage from "./features/inventory/pages/InventoryDashboardPage";
import InventoryPage from "./features/inventory/pages/InventoryPage";
import PagePlaceholder from "./features/dashboard/pages/PagePlaceholder";
import MenuPage from "./features/menu/pages/MenuPage";
import OnboardingPage from "./features/onboarding/pages/OnboardingPage";
import CustomersPage from "./features/orders/pages/CustomersPage";
import OrdersPage from "./features/orders/pages/OrdersPage";
import PrinterSetupPage from "./features/printing/pages/PrinterSetupPage";
import TakeOrderPage from "./features/orders/pages/TakeOrderPage";
import ReportsPage from "./features/reports/pages/ReportsPage";
import SettingsPage from "./features/settings/pages/SettingsPage";
import StaffPage from "./features/staff/pages/StaffPage";
import SupportPage from "./features/support/pages/SupportPage";
import BranchThemePage from "./features/tables/pages/BranchThemePage";
import TableStatusPage from "./features/tables/pages/TableStatusPage";
import TablesPage from "./features/tables/pages/TablesPage";
import AdminLayout from "./layouts/AdminLayout";
import { applySeo } from "./lib/seo";

const PAGE_ELEMENTS = {
  "/": <DashboardPage />,
  "/orders": <OrdersPage />,
  "/take-order": <TakeOrderPage />,
  "/table-status": <TableStatusPage />,
  "/tables": <TablesPage />,
  "/menu": <MenuPage />,
  "/inventory": <InventoryPage />,
  "/inventory-dashboard": <InventoryDashboardPage />,
  "/staff": <StaffPage />,
  "/customers": <CustomersPage />,
  "/coupons": <CouponsPage />,
  "/branch-settings": <BranchThemePage />,
  "/reports": <ReportsPage />,
  "/support": <SupportPage />,
  "/settings": <SettingsPage />,
  "/printer": <PrinterSetupPage />,
};

const adminRoutes = NAV_ITEMS.map((item) => ({
  path: item.to,
  element: PAGE_ELEMENTS[item.to] ?? <PagePlaceholder item={item} />,
}));

const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: "/login", element: <LoginPage /> },
      { path: "/signup", element: <OnboardingPage /> },
    ],
  },
  {
    element: <OnboardingRoute />,
    children: [{ path: "/onboarding", element: <OnboardingPage /> }],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          ...adminRoutes,
          { path: "/branch-theme", element: <Navigate to="/branch-settings" replace /> },
          { path: "/dashboard", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

// Keep title, description, canonical and robots in sync with the route.
applySeo(router.state.location.pathname);
router.subscribe((state) => applySeo(state.location.pathname));

function App() {
  return <RouterProvider router={router} />;
}

export default App;
