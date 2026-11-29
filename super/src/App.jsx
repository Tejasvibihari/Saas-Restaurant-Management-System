import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { NAV_ITEMS } from "./config/navigation";
import DashboardPage from "./features/admin/pages/DashboardPage";
import PagePlaceholder from "./features/admin/pages/PagePlaceholder";
import LoginPage from "./features/auth/pages/LoginPage";
import SettingPage from "./features/settings/pages/SettingPage";
import AdminLayout from "./layouts/AdminLayout";
import ThemeProvider from "./theme/ThemeProvider";

// Map a path to its real page. Anything not listed here gets a
// "coming soon" placeholder, so every sidebar item already works.
const PAGE_ELEMENTS = {
  "/dashboard": <DashboardPage />,
  "/settings": <SettingPage />,
  // "/plans": <PlansPage />,
};

const adminRoutes = NAV_ITEMS.map((item) => ({
  path: item.to,
  element: PAGE_ELEMENTS[item.to] ?? <PagePlaceholder item={item} />,
}));

const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/login" replace /> },
  { path: "/login", element: <LoginPage /> },
  { element: <AdminLayout />, children: adminRoutes },
  { path: "*", element: <Navigate to="/login" replace /> },
]);

function App() {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}

export default App;