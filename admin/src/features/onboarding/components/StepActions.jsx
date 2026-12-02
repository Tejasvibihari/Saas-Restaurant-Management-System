import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";

/** Back + primary action row used at the bottom of every step form. */
export default function StepActions({
  onBack,
  backLabel = "Back",
  primaryLabel = "Continue",
  loading = false,
  loadingText,
  disabled = false,
  note,
}) {
  return (
    <div className="mt-7 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        {onBack && (
          <Button
            variant="ghost"
            onClick={onBack}
            disabled={loading}
            leftIcon={<Icon name="arrowLeft" className="size-4" />}
          >
            {backLabel}
          </Button>
        )}
        <Button
          type="submit"
          fullWidth
          loading={loading}
          loadingText={loadingText}
          disabled={disabled}
          className="flex-1"
        >
          {primaryLabel}
        </Button>
      </div>
      {note && <p className="text-center text-xs text-secondary">{note}</p>}
    </div>
  );
}
