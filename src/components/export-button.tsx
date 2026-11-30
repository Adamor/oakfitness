/** Downloads the client's plan as an Excel file (see src/app/export). */
export function ExportButton({
  clientId,
  draft,
  label = "Excel",
  className,
}: {
  clientId: string;
  draft?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <a
      href={`/export/${clientId}${draft ? "?draft=1" : ""}`}
      download
      className={
        className ??
        "inline-flex items-center gap-2 rounded-xl border border-oak-line bg-white px-4 py-2.5 font-semibold hover:bg-oak-stone"
      }
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
      </svg>
      {label}
    </a>
  );
}
