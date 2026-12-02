import { useContext } from "react";
import { ToastContext } from "../components/ui/toastContext";

/** const toast = useToast(); toast.success("Saved"); toast.error("Failed"); */
export default function useToast() {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>");
  return api;
}
