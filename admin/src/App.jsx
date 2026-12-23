import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import Spinner from "./components/ui/Spinner";
import { NAV_ITEMS } from "./config/navigation";
import {
  OnboardingRoute,
  ProtectedRoute,
  PublicOnlyRoute,
} from "./features/auth/components/RouteGuards";
import LoginPage from "./features/auth/pages/LoginPage";
import PagePlaceholder from "./features/dashboard/pages/PagePlaceholder";
import AdminLayout from "./layouts/AdminLayout";
import { applySeo } from "./lib/seo";

// Each page is its own download, fetched the first time it is opened: the
// first load no longer carries charts, the QR studio or zip export.
const CouponsPage = lazy(() => import("./features/coupons/pages/CouponsPage"));
const DashboardPage = lazy(() => import("./features/dashboard/pages/DashboardPage"));
const InventoryDashboardPage = lazy(() => import("./features/inventory/pages/InventoryDashboardPage"));
const InventoryPage = lazy(() => import("./features/inventory/pages/InventoryPage"));
const MenuPage = lazy(() => import("./features/menu/pages/MenuPage"));
const OnboardingPage = lazy(() => import("./features/onboarding/pages/OnboardingPage"));
const CustomersPage = lazy(() => import("./features/orders/pages/CustomersPage"));
const OrdersPage = lazy(() => import("./features/orders/pages/OrdersPage"));
const PrinterSetupPage = lazy(() => import("./features/printing/pages/PrinterSetupPage"));
const TakeOrderPage = lazy(() => import("./features/orders/pages/TakeOrderPage"));
const ReportsPage = lazy(() => import("./features/reports/pages/ReportsPage"));
const SettingsPage = lazy(() => import("./features/settings/pages/SettingsPage"));
const StaffPage = lazy(() => import("./features/staff/pages/StaffPage"));
const SupportPage = lazy(() => import("./features/support/pages/SupportPage"));
const BranchThemePage = lazy(() => import("./features/tables/pages/BranchThemePage"));
const TableStatusPage = lazy(() => import("./features/tables/pages/TableStatusPage"));
const TablesPage = lazy(() => import("./features/tables/pages/TablesPage"));

function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner size="md" />
    </div>
  );
}

const page = (element) => <Suspense fallback={<PageFallback />}>{element}</Suspense>;

const PAGE_ELEMENTS = {
  "/": page(<DashboardPage />),
  "/orders": page(<OrdersPage />),
  "/take-order": page(<TakeOrderPage />),
  "/table-status": page(<TableStatusPage />),
  "/tables": page(<TablesPage />),
  "/menu": page(<MenuPage />),
  "/inventory": page(<InventoryPage />),
  "/inventory-dashboard": page(<InventoryDashboardPage />),
  "/staff": page(<StaffPage />),
  "/customers": page(<CustomersPage />),
  "/coupons": page(<CouponsPage />),
  "/branch-settings": page(<BranchThemePage />),
  "/reports": page(<ReportsPage />),
  "/support": page(<SupportPage />),
  "/settings": page(<SettingsPage />),
  "/printer": page(<PrinterSetupPage />),
};

const adminRoutes = NAV_ITEMS.map((item) => ({
  path: item.to,
  element: PAGE_ELEMENTS[item.to] ?? page(<PagePlaceholder item={item} />),
}));

const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: "/login", element: <LoginPage /> },
      { path: "/signup", element: page(<OnboardingPage />) },
    ],
  },
  {
    element: <OnboardingRoute />,
    children: [{ path: "/onboarding", element: page(<OnboardingPage />) }],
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
