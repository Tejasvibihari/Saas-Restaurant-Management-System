import { useEffect, useId, useState } from "react";
import Button from "../../../../components/ui/Button";
import StatusBadge from "../../../../components/ui/StatusBadge";
import useConfirm from "../../../../hooks/useConfirm";
import useToast from "../../../../hooks/useToast";
import apiMessage from "../../../../lib/apiMessage";
import axiosClient from "../../../../lib/axiosClient";
import PinInput from "../../../auth/components/PinInput";
import BentoCard from "../BentoCard";
import { SubHeading } from "../FormFields";

const ENDPOINT = "/api/v1/super-admin/settings/ai-pin";
const PIN_LENGTH = 6;
const emptyPin = () => Array(PIN_LENGTH).fill("");

function formatDate(value) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return "";
  }
}

/**
 * Premium AI models (ChatGPT) cost more than Gemini, so restaurants must
 * enter this PIN before they can pick one when importing a menu.
 * Saved on its own endpoint (not through the page's Save bar): the PIN is
 * hashed on the server and can never be read back.
 */
export default function AiModelsSection({ className }) {
  const id = useId();
  const toast = useToast();
  const confirm = useConfirm();

  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pin, setPin] = useState(emptyPin);
  const [confirmPin, setConfirmPin] = useState(emptyPin);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    axiosClient
      .get(ENDPOINT)
      .then(({ data }) => {
        if (!cancelled) setStatus(data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiMessage(err, "Could not load the AI model settings."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pinValue = pin.join("");
  const confirmValue = confirmPin.join("");
  const complete = pinValue.length === PIN_LENGTH && confirmValue.length === PIN_LENGTH;

  const handleSave = async () => {
    setError("");
    if (!/^\d{6}$/.test(pinValue)) {
      setError(`Enter all ${PIN_LENGTH} digits.`);
      return;
    }
    if (pinValue !== confirmValue) {
      setError("The two PINs don't match.");
      return;
    }
    setSaving(true);
    try {
      const { data } = await axiosClient.put(ENDPOINT, { pin: pinValue });
      setStatus(data);
      setPin(emptyPin());
      setConfirmPin(emptyPin());
      toast.success(status?.pinSet ? "PIN changed" : "PIN set");
    } catch (err) {
      setError(apiMessage(err, "Could not save the PIN."));
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    const ok = await confirm({
      title: "Remove the PIN?",
      message:
        "No restaurant will be able to use ChatGPT until you set a new PIN. Gemini keeps working.",
      tone: "danger",
      confirmLabel: "Remove PIN",
    });
    if (!ok) return;
    setSaving(true);
    setError("");
    try {
      const { data } = await axiosClient.delete(ENDPOINT);
      setStatus(data);
      toast.success("PIN removed");
    } catch (err) {
      setError(apiMessage(err, "Could not remove the PIN."));
    } finally {
      setSaving(false);
    }
  };

  const openai = status?.providers?.find((p) => p.id === "openai");

  return (
    <BentoCard
      icon="lock"
      title="AI models"
      description="Gemini is the default for menu import. ChatGPT costs more, so restaurants need this PIN to use it."
      className={className}
    >
      <div className="flex flex-wrap items-center gap-2">
        {loading ? (
          <StatusBadge>Loading…</StatusBadge>
        ) : (
          <>
            <StatusBadge variant={status?.pinSet ? "success" : "warning"} dot>
              {status?.pinSet ? "PIN is set" : "No PIN: ChatGPT is locked for everyone"}
            </StatusBadge>
            {status?.providers?.map((p) => (
              <StatusBadge key={p.id} variant={p.configured ? "neutral" : "error"}>
                {p.label}: {p.configured ? "API key found" : "API key missing in server .env"}
              </StatusBadge>
            ))}
          </>
        )}
      </div>
      {status?.pinSet && status.updatedAt && (
        <p className="text-xs text-secondary">Last changed {formatDate(status.updatedAt)}.</p>
      )}
      {openai && !openai.configured && (
        <p className="text-xs leading-relaxed text-secondary">
          Add <code className="rounded bg-card-2 px-1">OPENAI_API_KEY</code> to{" "}
          <code className="rounded bg-card-2 px-1">server/.env</code> and restart the server to
          enable ChatGPT.
        </p>
      )}

      <div className="grid gap-5 @2xl:grid-cols-2">
        <div className="flex flex-col gap-2">
          <SubHeading>
            <span id={`${id}-pin-label`}>{status?.pinSet ? "New 6-digit PIN" : "6-digit PIN"}</span>
          </SubHeading>
          <PinInput
            id={`${id}-pin`}
            length={PIN_LENGTH}
            value={pin}
            onChange={setPin}
            disabled={saving || loading}
            invalid={Boolean(error)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <SubHeading>
            <span id={`${id}-confirm-label`}>Confirm PIN</span>
          </SubHeading>
          <PinInput
            id={`${id}-confirm`}
            length={PIN_LENGTH}
            value={confirmPin}
            onChange={setConfirmPin}
            disabled={saving || loading}
            invalid={Boolean(error)}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-error">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={handleSave} loading={saving} disabled={!complete || loading}>
          {status?.pinSet ? "Change PIN" : "Set PIN"}
        </Button>
        {status?.pinSet && (
          <Button variant="ghost" onClick={handleRemove} disabled={saving}>
            Remove PIN
          </Button>
        )}
        <p className="text-xs text-secondary">
          Changing the PIN signs every restaurant out of ChatGPT.
        </p>
      </div>
    </BentoCard>
  );
}
