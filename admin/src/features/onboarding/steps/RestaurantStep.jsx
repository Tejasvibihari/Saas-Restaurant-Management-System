import { useState } from "react";
import Icon from "../../../components/ui/Icon";
import Pressable from "../../../components/ui/Pressable";
import cx from "../../../lib/cx";
import onboardingApi from "../api/onboardingApi";
import { Field, FormError, SelectField, TextField } from "../components/Field";
import { controlClass } from "../components/fieldStyles";
import StepActions from "../components/StepActions";
import StepFrame from "../components/StepFrame";
import {
  BUSINESS_TYPES,
  COUNTRIES,
  CUISINES_BY_TYPE,
  getBusinessType,
} from "../config/onboardingConfig";

const OTHER = "Other";

/** Step 2: restaurant / café identity. */
export default function RestaurantStep({ flow }) {
  const saved = flow.user?.restaurant ?? {};
  const [category, setCategory] = useState(saved.category || "restaurant");

  const initialList = CUISINES_BY_TYPE[saved.category || "restaurant"];
  const savedIsListed = initialList.includes(saved.cuisine);
  const [cuisine, setCuisine] = useState(saved.cuisine ? (savedIsListed ? saved.cuisine : OTHER) : "");
  const [otherCuisine, setOtherCuisine] = useState(saved.cuisine && !savedIsListed ? saved.cuisine : "");

  const [name, setName] = useState(saved.name ?? "");
  const [country, setCountry] = useState(saved.country || "India");
  const [city, setCity] = useState(saved.city ?? "");

  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const clear = (key) => setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const type = getBusinessType(category);
  const cuisines = CUISINES_BY_TYPE[category];

  const pickType = (value) => {
    setCategory(value);
    // Keep the cuisine only if it exists for the new type.
    if (cuisine && !CUISINES_BY_TYPE[value].includes(cuisine)) setCuisine("");
  };

  const submit = async (e) => {
    e.preventDefault();
    const finalCuisine = cuisine === OTHER ? otherCuisine.trim() : cuisine;
    const next = {};
    if (!name.trim()) next.name = `Enter your ${type.noun}'s name.`;
    if (!finalCuisine) next.cuisine = cuisine === OTHER ? "Describe your cuisine." : "Choose a cuisine.";
    if (!country.trim()) next.country = "Enter your country.";
    if (!city.trim()) next.city = "Enter your city.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setFormError("");
    setBusy(true);
    try {
      const res = await onboardingApi.saveRestaurant({
        name: name.trim(),
        category,
        cuisine: finalCuisine,
        country: country.trim(),
        city: city.trim(),
      });
      flow.applyUser(res.user);
      flow.goNext();
    } catch (err) {
      setFormError(err?.message || "Could not save your details.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepFrame
      stepKey="restaurant"
      titleId="onboarding-restaurant-title"
      title={`Create your ${type.noun}`}
      subtitle="Tell us what you run. This is the main identity customers and staff will see."
    >
      <FormError>{formError}</FormError>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div>
          <p id="biz-type-label" className="mb-1.5 text-[13px] font-medium text-primary">
            What type of place is it?
          </p>
          <div role="radiogroup" aria-labelledby="biz-type-label" className="grid grid-cols-2 gap-2.5">
            {BUSINESS_TYPES.map((t) => {
              const active = t.value === category;
              return (
                <Pressable
                  key={t.value}
                  role="radio"
                  aria-checked={active}
                  onClick={() => pickType(t.value)}
                  className={cx(
                    "flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition-[border-color,background-color] duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active
                      ? "border-accent/60 bg-accent/[0.07]"
                      : "border-subtle bg-card-2 hover:border-hairline hover:bg-elevated",
                  )}
                >
                  <span
                    className={cx(
                      "flex size-9 items-center justify-center rounded-xl border border-subtle",
                      active ? "bg-accent/15 text-accent" : "bg-card text-secondary",
                    )}
                  >
                    <Icon name={t.icon} className="size-[18px]" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-primary">{t.label}</span>
                    <span className="block text-xs leading-snug text-secondary">{t.description}</span>
                  </span>
                </Pressable>
              );
            })}
          </div>
        </div>

        <TextField
          label={`${type.label} name`}
          placeholder={`e.g. ${type.example}`}
          autoComplete="organization"
          value={name}
          error={errors.name}
          onChange={(e) => {
            setName(e.target.value);
            clear("name");
          }}
        />

        <SelectField
          label="Cuisine / category"
          value={cuisine}
          error={errors.cuisine && cuisine !== OTHER ? errors.cuisine : undefined}
          onChange={(e) => {
            setCuisine(e.target.value);
            clear("cuisine");
          }}
          options={[
            { value: "", label: "Select a cuisine" },
            ...cuisines.map((c) => ({ value: c, label: c })),
          ]}
          hint={cuisine ? undefined : `Example: ${type.example}, ${cuisines[0]}.`}
        />
        {cuisine === OTHER && (
          <TextField
            label="Describe your cuisine"
            placeholder="e.g. Litti chokha & Bihari thali"
            value={otherCuisine}
            error={errors.cuisine}
            onChange={(e) => {
              setOtherCuisine(e.target.value);
              clear("cuisine");
            }}
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Country" error={errors.country}>
            {(aria) => (
              <>
                <input
                  {...aria}
                  list="onboarding-countries"
                  autoComplete="country-name"
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    clear("country");
                  }}
                  className={controlClass(!!errors.country)}
                />
                <datalist id="onboarding-countries">
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <TextField
            label="City"
            placeholder="Patna"
            autoComplete="address-level2"
            value={city}
            error={errors.city}
            onChange={(e) => {
              setCity(e.target.value);
              clear("city");
            }}
          />
        </div>

        <StepActions
          primaryLabel="Continue"
          loading={busy}
          loadingText={["Saving…"]}
        />
      </form>
    </StepFrame>
  );
}
