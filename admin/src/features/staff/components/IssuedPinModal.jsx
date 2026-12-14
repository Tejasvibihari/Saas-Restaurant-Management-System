import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";

/**
 * Shows a login PIN the server generated. The server keeps only a hash, so this is the one time
 * the owner can see it: they must pass it on to the person, privately.
 */
export default function IssuedPinModal({ open, name, phone, pin, onClose }) {
  const titleId = useId();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pin);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} dismissible={false} labelledBy={titleId} size="sm">
      <div className="border-b border-subtle px-5 py-4">
        <h2 id={titleId} className="text-base font-semibold text-primary">
          Login PIN for {name || "this account"}
        </h2>
      </div>
      <div className="flex flex-col gap-4 px-5 py-5">
        <p className="text-sm text-secondary">
          {phone ? `They sign in with ${phone} and this PIN.` : "They sign in with their mobile number and this PIN."}
        </p>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-4 py-3">
          <span className="font-mono text-2xl font-semibold tracking-[0.35em] text-primary" aria-label={`PIN ${pin.split("").join(" ")}`}>
            {pin}
          </span>
          <Button variant="secondary" size="sm" onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <p className="text-xs text-secondary">
          This PIN is shown only once. Share it with them privately. If it gets lost, use Reset PIN to issue a new one.
        </p>
      </div>
      <div className="flex justify-end border-t border-subtle px-5 py-4">
        <Button size="sm" onClick={onClose}>
          I&apos;ve noted the PIN
        </Button>
      </div>
    </Modal>
  );
}
