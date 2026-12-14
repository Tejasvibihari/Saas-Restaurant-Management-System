/** Shared input styling (design tokens from DESIGN_SYSTEM.md). */
export const inputBase =
  "w-full rounded-xl border bg-card-2 text-sm text-primary placeholder:text-secondary/70 " +
  "outline-none transition-[border-color,box-shadow] duration-150 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

export const inputState = (invalid) =>
  invalid
    ? "border-error/70 focus:border-error focus:ring-2 focus:ring-error/20"
    : "border-subtle focus:border-accent focus:ring-2 focus:ring-accent/20";
