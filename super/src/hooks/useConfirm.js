import { useContext } from "react";
import { ConfirmContext } from "../components/ui/confirmContext";

/**
 * const confirm = useConfirm();
 * const ok = await confirm({ title, message, tone, confirmLabel, onConfirm });
 * See components/ui/ConfirmProvider.jsx for every option.
 */
export default function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return confirm;
}
