import { useState } from "react";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";
import useTheme from "../../../hooks/useTheme";
import onboardingApi from "../api/onboardingApi";
import ChoiceCard from "../components/ChoiceCard";
import { FormError } from "../components/Field";
import StepActions from "../components/StepActions";
import StepFrame from "../components/StepFrame";
import { MENU_CHOICES } from "../config/onboardingConfig";

const MAX_ROWS = 20;
let rowSeq = 0;
const newRow = (category = "") => ({ id: `row-${++rowSeq}`, name: "", price: "", category });

const SMALL_INPUT = "h-10 px-3";

/** Step 6: quick menu start. Nothing here is mandatory. */
export default function MenuStep({ flow }) {
  const { isDark } = useTheme();
  const [choice, setChoice] = useState(flow.user?.onboarding?.menuSetupChoice ?? null);
  const [categories, setCategories] = useState([]);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [rows, setRows] = useState(() => [newRow(), newRow()]);

  const [rowErrors, setRowErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const withCategories = choice === "categories_and_items";
  const building = choice === "manual_items" || withCategories;

  const addCategory = () => {
    const value = categoryDraft.trim();
    if (!value) return;
    if (categories.some((c) => c.toLowerCase() === value.toLowerCase())) {
      setCategoryDraft("");
      return;
    }
    setCategories((prev) => [...prev, value]);
    setRows((prev) => prev.map((r) => (r.category ? r : { ...r, category: value })));
    setCategoryDraft("");
  };

  const removeCategory = (value) => {
    const remaining = categories.filter((c) => c !== value);
    setCategories(remaining);
    setRows((prev) =>
      prev.map((r) => (r.category === value ? { ...r, category: remaining[0] ?? "" } : r)),
    );
  };

  const patchRow = (id, patch) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setRowErrors((prev) => (prev[id] ? { ...prev, [id]: undefined } : prev));
  };

  const addRow = () =>
    setRows((prev) =>
      prev.length >= MAX_ROWS ? prev : [...prev, newRow(withCategories ? (categories[0] ?? "") : "")],
    );

  const removeRow = (id) => setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));

  const submit = async (e) => {
    e.preventDefault();
    if (!choice) {
      setFormError("Pick an option, or choose “Skip for now”.");
      return;
    }

    const items = [];
    const errs = {};
    if (building) {
      for (const r of rows) {
        const name = r.name.trim();
        const priceText = String(r.price).trim();
        if (!name && !priceText) continue; // untouched row
        const price = Number(priceText);
        if (!name) errs[r.id] = "Add a name";
        else if (priceText === "" || Number.isNaN(price) || price < 0) errs[r.id] = "Enter a valid price";
        else items.push({ name, price, category: withCategories ? r.category || null : null });
      }
    }
    setRowErrors(errs);
    if (Object.keys(errs).length) return;

    setFormError("");
    setBusy(true);
    try {
      const res = await onboardingApi.saveMenu({
        choice,
        categories: withCategories ? categories : [],
        items,
      });
      flow.applyUser(res.user);
      flow.goNext();
    } catch (err) {
      setFormError(err?.message || "Could not save your menu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepFrame
      stepKey="menu"
      titleId="onboarding-menu-title"
      title="Set up your menu"
      subtitle="Get a quick start — you don't need to finish the whole menu now."
    >
      <FormError>{formError}</FormError>
      <form onSubmit={submit} noValidate>
        <div role="radiogroup" aria-label="Menu setup" className="flex flex-col gap-2.5">
          {MENU_CHOICES.map((opt) => (
            <ChoiceCard
              key={opt.value}
              compact
              icon={opt.icon}
              selected={choice === opt.value}
              onSelect={() => {
                setChoice(opt.value);
                setFormError("");
              }}
              title={opt.label}
              description={opt.description}
            />
          ))}
        </div>

        {building && (
          <div className="mt-6 flex flex-col gap-5 animate-fade-in">
            {withCategories && (
              <div>
                <label htmlFor="menu-category" className="mb-1.5 block text-[13px] font-medium text-primary">
                  Categories
                </label>
                <div className="flex gap-2">
                  <input
                    id="menu-category"
                    value={categoryDraft}
                    placeholder="e.g. Starters, Mains, Beverages"
                    onChange={(e) => setCategoryDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCategory();
                      }
                    }}
                    className={cx(inputBase, inputState(false), "h-11 px-3.5")}
                  />
                  <button
                    type="button"
                    onClick={addCategory}
                    className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-subtle bg-card-2 px-4 text-[13px] font-semibold text-primary transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Icon name="plus" className="size-4" />
                    Add
                  </button>
                </div>
                {categories.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {categories.map((c) => (
                      <li
                        key={c}
                        className="flex items-center gap-1.5 rounded-full border border-subtle bg-card-2 py-1 pl-3 pr-1.5 text-[13px] text-primary animate-pop"
                      >
                        {c}
                        <button
                          type="button"
                          onClick={() => removeCategory(c)}
                          aria-label={`Remove ${c}`}
                          className="flex size-5 items-center justify-center rounded-full text-secondary transition-colors hover:bg-elevated hover:text-primary"
                        >
                          <Icon name="close" className="size-3" strokeWidth={2.4} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div>
              <p className="mb-1.5 text-[13px] font-medium text-primary">
                Menu items <span className="font-normal text-secondary">· optional</span>
              </p>
              <ul className="flex flex-col gap-2.5">
                {rows.map((r, i) => (
                  <li key={r.id}>
                    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                      <input
                        aria-label={`Item ${i + 1} name`}
                        value={r.name}
                        placeholder="Item name"
                        onChange={(e) => patchRow(r.id, { name: e.target.value })}
                        className={cx(inputBase, inputState(!!rowErrors[r.id]), SMALL_INPUT, "min-w-0 flex-1 basis-40")}
                      />
                      <input
                        aria-label={`Item ${i + 1} price`}
                        value={r.price}
                        inputMode="decimal"
                        placeholder="Price"
                        onChange={(e) => patchRow(r.id, { price: e.target.value })}
                        className={cx(inputBase, inputState(!!rowErrors[r.id]), SMALL_INPUT, "w-24! shrink-0")}
                      />
                      {withCategories && (
                        <div className="relative w-36 shrink-0">
                          <select
                            aria-label={`Item ${i + 1} category`}
                            value={r.category}
                            disabled={categories.length === 0}
                            onChange={(e) => patchRow(r.id, { category: e.target.value })}
                            style={{ colorScheme: isDark ? "dark" : "light" }}
                            className={cx(inputBase, inputState(false), SMALL_INPUT, "cursor-pointer appearance-none pr-8")}
                          >
                            {categories.length === 0 && <option value="">Add a category</option>}
                            {categories.map((c) => (
                              <option key={c} value={c} className="bg-card text-primary">
                                {c}
                              </option>
                            ))}
                          </select>
                          <Icon
                            name="chevronDown"
                            className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => removeRow(r.id)}
                        disabled={rows.length === 1}
                        aria-label={`Remove item ${i + 1}`}
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl text-secondary transition-colors hover:bg-card-2 hover:text-error disabled:pointer-events-none disabled:opacity-30"
                      >
                        <Icon name="trash" className="size-4" />
                      </button>
                    </div>
                    {rowErrors[r.id] && (
                      <p role="alert" className="mt-1 text-xs text-error">
                        {rowErrors[r.id]}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={addRow}
                disabled={rows.length >= MAX_ROWS}
                className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-accent transition-opacity hover:opacity-80 disabled:opacity-40"
              >
                <Icon name="plus" className="size-4" />
                Add another item
              </button>
            </div>
          </div>
        )}

        <StepActions
          onBack={flow.goBack}
          primaryLabel={choice === "skipped" || !choice ? "Skip for now" : "Save & continue"}
          loading={busy}
          loadingText={["Saving menu…"]}
          note="You can add or edit everything later from Menu in the dashboard."
        />
      </form>
    </StepFrame>
  );
}
