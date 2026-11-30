import { Logo } from "./logo";

/** White header used on client screens: logo, optional right-side slot, title, subtitle. */
export function ClientHeader({
  title,
  subtitle,
  aside,
}: {
  title: string;
  subtitle?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <header className="border-b border-oak-line bg-white">
      <div className="mx-auto max-w-xl px-5 pt-5 pb-5">
        <div className="flex items-center justify-between">
          <Logo className="h-11 w-auto" />
          {aside}
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-oak-muted">{subtitle}</p>}
      </div>
    </header>
  );
}
