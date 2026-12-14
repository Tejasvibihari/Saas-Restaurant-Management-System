/** Page title block. `actions` (usually a <Button />) sits on the right. */
export default function PageHeader({ title, description, actions }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold leading-tight text-primary sm:text-[30px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-secondary">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </header>
  );
}
