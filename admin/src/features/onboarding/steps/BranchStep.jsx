import { useState } from "react";
import onboardingApi from "../api/onboardingApi";
import { FormError, TextAreaField, TextField } from "../components/Field";
import StepActions from "../components/StepActions";
import StepFrame from "../components/StepFrame";
import { normalizePhone, validatePhone } from "../lib/validators";

/** Step 3: first branch (mandatory — every restaurant needs at least one). */
export default function BranchStep({ flow }) {
  const saved = flow.branch;
  const restaurant = flow.user?.restaurant ?? {};

  const [name, setName] = useState(saved?.name || "Main Branch");
  const [address, setAddress] = useState(
    typeof saved?.address === "string" ? saved.address : (saved?.address?.fullAddress ?? ""),
  );
  const [contact, setContact] = useState(saved?.contactNumber ?? "");

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const clear = (key) => setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!name.trim()) next.name = "Enter a branch name.";
    if (!String(address).trim()) next.address = "Enter the branch address.";
    const phoneProblem = validatePhone(contact);
    if (phoneProblem) next.contact = phoneProblem;
    setErrors(next);
    if (Object.keys(next).length) return;

    setFormError("");
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        address: {
          fullAddress: String(address).trim(),
          city: restaurant.city ?? "",
          country: restaurant.country ?? "",
        },
        contactNumber: normalizePhone(contact),
      };
      const res = await onboardingApi.saveBranch(payload);
      flow.applyUser(res.user);
      flow.remember({ branch: res.branch ?? payload });
      flow.goNext();
    } catch (err) {
      setFormError(err?.message || "Could not save the branch.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepFrame
      stepKey="branch"
      titleId="onboarding-branch-title"
      title="Create your first branch"
      subtitle="Every business needs at least one branch. Running a single location? This is all you need."
    >
      <FormError>{formError}</FormError>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField
          label="Branch name"
          value={name}
          error={errors.name}
          hint="Defaults to “Main Branch” — rename it any time."
          onChange={(e) => {
            setName(e.target.value);
            clear("name");
          }}
        />
        <TextAreaField
          label="Address"
          rows={3}
          autoComplete="street-address"
          placeholder={
            restaurant.city
              ? `Street, area, landmark, ${restaurant.city}`
              : "Street, area, landmark, city"
          }
          value={address}
          error={errors.address}
          onChange={(e) => {
            setAddress(e.target.value);
            clear("address");
          }}
        />
        <TextField
          label="Contact number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+91 98765 43210"
          value={contact}
          error={errors.contact}
          hint="Shown to customers and delivery partners for this branch."
          onChange={(e) => {
            setContact(e.target.value);
            clear("contact");
          }}
        />
        <StepActions
          onBack={flow.canGoBack ? flow.goBack : undefined}
          loading={busy}
          loadingText={["Saving branch…"]}
        />
      </form>
    </StepFrame>
  );
}
