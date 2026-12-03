import { useContext } from "react";
import { ConfirmContext } from "../components/ui/confirmContext";

export default function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) {
    throw new Error("useConfirm must be used inside <ConfirmProvider>");
  }
  return confirm;
}
