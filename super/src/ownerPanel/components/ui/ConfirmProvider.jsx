import { useCallback, useMemo, useRef, useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import { ConfirmContext } from "./confirmContext";

export default function ConfirmProvider({ children }) {
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const resolver = useRef(null);

  const confirm = useCallback((next) => {
    return new Promise((resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setLoading(false);
      setError("");
      setOptions(next ?? {});
    });
  }, []);

  const finish = (answer) => {
    const resolve = resolver.current;
    resolver.current = null;
    setOptions(null);
    setLoading(false);
    resolve?.(answer);
  };

  const handleCancel = () => {
    if (!loading) finish(false);
  };

  const handleConfirm = async () => {
    if (!options?.onConfirm) {
      finish(true);
      return;
    }
    setLoading(true);
    setError("");
    try {
      await options.onConfirm();
      finish(true);
    } catch (err) {
      setLoading(false);
      setError(err?.message || "Something went wrong. Please try again.");
    }
  };

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={options !== null}
        tone={options?.tone}
        title={options?.title}
        message={options?.message}
        confirmLabel={options?.confirmLabel}
        cancelLabel={options?.cancelLabel}
        loadingLabel={options?.loadingLabel}
        loading={loading}
        error={error}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </ConfirmContext.Provider>
  );
}
