import CustomerShell from "./components/layout/CustomerShell";
import ConfirmProvider from "./components/ui/ConfirmProvider";
import ToastProvider from "./components/ui/ToastProvider";
import BranchMenuPage from "./features/menu/pages/BranchMenuPage";

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <CustomerShell>
          <BranchMenuPage />
        </CustomerShell>
      </ConfirmProvider>
    </ToastProvider>
  );
}
