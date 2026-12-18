import { useId } from "react";
import ImageUpload from "../../../components/ui/ImageUpload";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import { CUSTOMER_LOGOS, customerLogoChoice } from "../customerLogo";

const OPTIONS = [...CUSTOMER_LOGOS, { value: "none", label: "No logo" }];

/**
 * Chooses the logo shown to customers from the logos uploaded in settings.
 * With `allowUpload`, the chosen logo can also be uploaded or replaced here.
 *
 * @param {object} appearance values keyed like AdminSetting.appearance
 * @param {(patch: object) => void} onChange receives only the changed keys
 */
export default function CustomerLogoPicker({
  appearance,
  onChange,
  allowUpload = false,
  disabled = false,
  hint,
}) {
  const name = useId();
  const choice = customerLogoChoice(appearance);
  const selected = CUSTOMER_LOGOS.find((logo) => logo.value === choice);

  return (
    <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-3">
      <legend className="mb-2 text-[13px] font-medium text-primary">Logo shown to customers</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {OPTIONS.map((option) => {
          const url = option.key ? appearance?.[option.key] : "";
          return (
            <label
              key={option.value}
              className={cx(
                "flex flex-col items-center gap-2 rounded-xl border p-3 text-center text-xs font-medium transition-colors",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer",
                choice === option.value
                  ? "border-accent bg-accent/10 text-primary"
                  : "border-subtle bg-card-2 text-secondary hover:text-primary",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={choice === option.value}
                onChange={() => onChange({ customerLogo: option.value })}
                className="sr-only"
              />
              <span className="flex h-12 w-full items-center justify-center">
                {url ? (
                  <img
                    src={resolveMediaUrl(url)}
                    alt=""
                    className="max-h-full max-w-full rounded-lg object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-normal text-secondary">
                    {option.key ? "Not uploaded" : "None"}
                  </span>
                )}
              </span>
              {option.label}
            </label>
          );
        })}
      </div>

      {allowUpload && !disabled && selected && (
        <ImageUpload
          key={selected.key}
          label={selected.label}
          ratio={selected.ratio}
          outputSize={selected.outputSize}
          value={appearance?.[selected.key] || ""}
          onChange={(url) => onChange({ [selected.key]: url })}
        />
      )}

      {!allowUpload && selected && !appearance?.[selected.key] && (
        <p className="text-xs text-warning">
          The {selected.label.toLowerCase()} is not uploaded yet. Until it is, customers see
          another uploaded logo, if there is one.
        </p>
      )}
      {hint && <p className="text-xs text-secondary">{hint}</p>}
    </fieldset>
  );
}
