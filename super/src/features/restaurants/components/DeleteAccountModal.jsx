import { useState } from "react";
import { Field, TextInput } from "../../../components/ui/FormControls";
import apiMessage from "../../../lib/apiMessage";
import { manageApi } from "../api/manageApi";
import FormModal from "./FormModal";

const WIPED = [
  "Owner account, login and subscription",
  "All branches, branch managers and staff",
  "Menu categories, dishes and every uploaded image",
  "Tables, QR codes, orders and customer history",
  "Inventory, expenses, coupons, notifications, settings and support chats",
];

/**
 * Permanent account deletion. The super admin must type the owner's email
 * (or phone) to enable the button; the server checks it again.
 */
export default function DeleteAccountModal({ admin, onClose, onDeleted }) {
  const identifier = admin.email || admin.phone || "";
  const [typed, setTyped] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const matches = typed.trim().toLowerCase() === identifier.trim().toLowerCase() && identifier !== "";

  const submit = async () => {
    if (!matches) return;
    setSaving(true);
    setError("");
    try {
      const result = await manageApi.deleteAccount(admin.id, typed.trim());
      onDeleted(result);
    } catch (err) {
      setError(apiMessage(err, "Couldn't delete this account."));
      setSaving(false);
    }
  };

  return (
    <FormModal
      open
      onClose={onClose}
      title="Delete account permanently"
      description={admin.restaurantName || admin.name || identifier}
      onSubmit={submit}
      saving={saving}
      error={error}
      size="sm"
      submitLabel="Delete forever"
      submitVariant="danger"
      submitDisabled={!matches}
    >
      <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-[13px] text-error">
        <p className="font-semibold">This cannot be undone. Everything below is erased:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {WIPED.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-2">
          If this person signs up again with the same email or phone, a brand-new empty account is created.
        </p>
      </div>
      <Field label={<>Type <span className="font-mono">{identifier}</span> to confirm</>}>
        {(p) => <TextInput {...p} value={typed} onChange={setTyped} autoFocus placeholder={identifier} />}
      </Field>
    </FormModal>
  );
}
