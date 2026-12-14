import { useState } from "react";
import Icon from "../../../components/ui/Icon";
import IssuedPinModal from "../../staff/components/IssuedPinModal";
import onboardingApi from "../api/onboardingApi";
import ChoiceCard from "../components/ChoiceCard";
import { FormError, TextField } from "../components/Field";
import StepActions from "../components/StepActions";
import StepFrame from "../components/StepFrame";
import { parseIdentifier } from "../lib/validators";

/**
 * Steps 4 + 5 (one rail item, two screens):
 *   "choice"  – who manages this branch?
 *   "details" – only when someone else manages it: name + email/mobile + invite.
 * When the owner manages the branch, the details screen is skipped entirely.
 */
export default function ManagerStep({ flow }) {
  const existing = flow.manager;
  const branchName = flow.branch?.name || "this branch";

  const [screen, setScreen] = useState("choice");
  const [managerType, setManagerType] = useState(existing ? "assigned" : "owner");
  const [name, setName] = useState(existing?.name ?? "");
  const [identifierInput, setIdentifierInput] = useState(
    existing?.identifier?.value ?? existing?.email ?? existing?.phone ?? "",
  );

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  // PIN the server generated for a new manager: shown once before moving on.
  const [issuedPin, setIssuedPin] = useState(null);

  const clear = (key) => setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const save = async (payload) => {
    setFormError("");
    setBusy(true);
    try {
      const res = await onboardingApi.saveManager(payload);
      flow.applyUser(res.user);
      flow.remember({ manager: payload.managerType === "assigned" ? payload.manager : null });
      if (res.generatedPin) {
        setIssuedPin({
          name: payload.manager?.name ?? "",
          phone: payload.manager?.identifier?.type === "phone" ? payload.manager.identifier.value : "",
          pin: res.generatedPin,
        });
      } else {
        flow.goNext();
      }
    } catch (err) {
      setFormError(err?.message || "Could not save the branch manager.");
    } finally {
      setBusy(false);
    }
  };

  const submitChoice = (e) => {
    e.preventDefault();
    if (managerType === "owner") {
      // Owner is auto-assigned — no extra account, skip the details screen.
      save({ managerType: "owner" });
    } else {
      setScreen("details");
    }
  };

  const submitDetails = (e) => {
    e.preventDefault();
    const parsed = parseIdentifier(identifierInput);
    const next = {};
    if (!name.trim()) next.name = "Enter the manager's name.";
    if (parsed.error) next.identifier = parsed.error;
    setErrors(next);
    if (Object.keys(next).length) return;

    save({
      managerType: "assigned",
      manager: { name: name.trim(), identifier: parsed },
    });
  };

  if (screen === "details") {
    return (
      <StepFrame
        stepKey="manager"
        titleId="onboarding-manager-details-title"
        title="Set up the branch manager"
        subtitle={`We'll send an invitation so they can manage ${branchName}.`}
      >
        <FormError>{formError}</FormError>
        <form onSubmit={submitDetails} className="flex flex-col gap-4" noValidate>
          <TextField
            label="Manager's name"
            autoComplete="off"
            placeholder="Full name"
            value={name}
            error={errors.name}
            onChange={(e) => {
              setName(e.target.value);
              clear("name");
            }}
            autoFocus
          />
          <TextField
            label="Email or mobile number"
            autoComplete="off"
            placeholder="manager@email.com or +91 98765 43210"
            value={identifierInput}
            error={errors.identifier}
            hint="You'll get a login PIN to share with them on the next screen."
            onChange={(e) => {
              setIdentifierInput(e.target.value);
              clear("identifier");
            }}
          />
          <StepActions
            onBack={() => {
              setScreen("choice");
              setFormError("");
              setErrors({});
            }}
            primaryLabel="Send invitation"
            loading={busy}
            loadingText={["Sending invitation…"]}
          />
        </form>
        {issuedPin && (
          <IssuedPinModal
            open
            name={issuedPin.name}
            phone={issuedPin.phone}
            pin={issuedPin.pin}
            onClose={() => {
              setIssuedPin(null);
              flow.goNext();
            }}
          />
        )}
      </StepFrame>
    );
  }

  return (
    <StepFrame
      stepKey="manager"
      titleId="onboarding-manager-title"
      title="Who will manage this branch?"
      subtitle={`Choose who runs day-to-day operations at ${branchName}.`}
    >
      <FormError>{formError}</FormError>
      <form onSubmit={submitChoice} noValidate>
        <div role="radiogroup" aria-label="Branch manager" className="flex flex-col gap-3">
          <ChoiceCard
            icon="user"
            selected={managerType === "owner"}
            onSelect={() => setManagerType("owner")}
            title="I will manage this branch"
            description="You'll be set as the branch manager automatically. No extra account needed."
          />
          <ChoiceCard
            icon="users"
            selected={managerType === "assigned"}
            onSelect={() => setManagerType("assigned")}
            title="Someone else will manage this branch"
            description="Invite a manager by email or mobile number."
          />
        </div>

        {managerType === "owner" && (
          <p className="mt-4 flex items-center gap-2 text-xs text-secondary animate-fade-in">
            <Icon name="check" className="size-3.5 text-success" strokeWidth={2.4} />
            Next up: your menu — the manager step is skipped.
          </p>
        )}

        <StepActions
          onBack={flow.goBack}
          primaryLabel={managerType === "owner" ? "Continue" : "Next"}
          loading={busy}
          loadingText={["Saving…"]}
        />
      </form>
    </StepFrame>
  );
}
