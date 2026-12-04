import { Provider } from "react-redux";
import CustomerShell from "./components/layout/CustomerShell";
import ConfirmProvider from "./components/ui/ConfirmProvider";
import ToastProvider from "./components/ui/ToastProvider";
import BranchMenuPage from "./features/menu/pages/BranchMenuPage";
import { store } from "./store";

export default function App() {
  return (
    <Provider store={store}>
      <ToastProvider>
        <ConfirmProvider>
          <CustomerShell>
            <BranchMenuPage />
          </CustomerShell>
        </ConfirmProvider>
      </ToastProvider>
    </Provider>
  );
}
