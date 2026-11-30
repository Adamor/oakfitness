/** Placeholder card for screens built in later steps of SPEC.md. */
export function ComingSoon({ step, children }: { step: number; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-oak-line bg-white p-6">
      <span className="inline-block rounded-full bg-oak-amber-bg px-3 py-1 text-sm font-semibold text-oak-amber">
        Coming in Step {step}
      </span>
      <p className="mt-3 text-oak-muted">{children}</p>
    </div>
  );
}
