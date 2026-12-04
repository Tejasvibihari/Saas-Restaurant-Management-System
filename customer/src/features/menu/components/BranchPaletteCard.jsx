import Card from "../../../components/ui/Card";
import Icon from "../../../components/ui/Icon";
import StatusBadge from "../../../components/ui/StatusBadge";
import { PALETTE_SWATCHES, resolveBranchTheme } from "../../../theme/branchTheme";

export default function BranchPaletteCard({ customerTheme }) {
  const theme = resolveBranchTheme(customerTheme);

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex size-9 items-center justify-center rounded-2xl text-white"
            style={{ backgroundColor: "var(--cust-primary)" }}
          >
            <Icon name="palette" className="size-4" />
          </div>
          <div>
            <h2 className="text-base font-bold">Branch Color Palette</h2>
            <p className="text-xs opacity-75">
              Preset:{" "}
              <span className="font-semibold capitalize">{theme.preset}</span>
            </p>
          </div>
        </div>
        <StatusBadge tone="primary">QR Verified</StatusBadge>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {PALETTE_SWATCHES.map((swatch) => (
          <div
            key={swatch.key}
            className="flex flex-col gap-2 rounded-2xl border border-black/10 p-2.5"
          >
            <div
              className="h-12 w-full rounded-xl border border-black/10"
              style={{ backgroundColor: theme[swatch.key] }}
            />
            <div>
              <p className="text-xs font-semibold">{swatch.label}</p>
              <p className="font-mono text-[11px] uppercase opacity-75">
                {theme[swatch.key]}
              </p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
