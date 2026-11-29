export function SectionHeader({ eyebrow, title, description, action }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="mt-2 text-xl font-semibold tracking-tight text-text">
          {title}
        </h2>
        {description ? (
          <p className="mt-2 text-sm leading-6 text-muted-text">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
