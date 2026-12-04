import { useCallback, useState } from "react";
import { ConfirmContext } from "./confirmContext";
import ConfirmDialog from "./ConfirmDialog";

export default function ConfirmProvider({ children }) {
  const [state, setState] = useState({ open: false, loading: false });

  const confirm = useCallback((options = {}) => {
    setState({ open: true, loading: false, ...options });
  }, []);

  const close = useCallback(() => {
    setState((prev) => ({ ...prev, open: false, loading: false }));
  }, []);

  const handleConfirm = async () => {
    if (typeof state.onConfirm !== "function") {
      close();
      return;
    }
    setState((prev) => ({ ...prev, loading: true }));
    try {
      await state.onConfirm();
      close();
    } catch {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog
        open={state.open}
        tone={state.tone}
        title={state.title}
        message={state.message}
        confirmLabel={state.confirmLabel}
        cancelLabel={state.cancelLabel}
        loading={state.loading}
        onConfirm={handleConfirm}
        onCancel={() => {
          state.onCancel?.();
          close();
        }}
      />
    </ConfirmContext.Provider>
  );
}
