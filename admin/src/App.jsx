import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { NAV_ITEMS } from "./config/navigation";
import DashboardPage from "./features/dashboard/pages/DashboardPage";
import PagePlaceholder from "./features/dashboard/pages/PagePlaceholder";
import SettingsPage from "./features/settings/pages/SettingsPage";
import AdminLayout from "./layouts/AdminLayout";
import ThemeProvider from "./theme/ThemeProvider";

const PAGE_ELEMENTS = {
  "/": <DashboardPage />,
  "/settings": <SettingsPage />,
};

const adminRoutes = NAV_ITEMS.map((item) => ({
  path: item.to,
  element: PAGE_ELEMENTS[item.to] ?? <PagePlaceholder item={item} />,
}));

const router = createBrowserRouter([
  {
    element: <AdminLayout />,
    children: [
      ...adminRoutes,
      { path: "/dashboard", element: <Navigate to="/" replace /> },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

function App() {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}

export default App;
