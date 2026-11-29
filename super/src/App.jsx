import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import LoginPage from "./features/auth/pages/LoginPage";

// Temporary placeholder. Replace with your real dashboard route/page.
function DashboardPlaceholder() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-app px-6 text-primary">
      Dashboard
    </main>
  );
}

const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/login" replace /> },
  { path: "/login", element: <LoginPage /> },
  { path: "/dashboard", element: <DashboardPlaceholder /> },
  { path: "*", element: <Navigate to="/login" replace /> },
]);

function App() {
  return <RouterProvider router={router} />;
}

export default App;