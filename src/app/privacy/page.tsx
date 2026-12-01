import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { contactEmail } from "@/lib/contact";

export const metadata: Metadata = { title: "Privacy" };

/** The short privacy note SPEC.md's launch checklist asks for. Public: no sign-in needed. */
export default function PrivacyPage() {
  const email = contactEmail();
  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <Logo className="h-12 w-auto" />
      <h1 className="mt-6 text-3xl font-bold tracking-tight">Privacy</h1>
      <div className="mt-4 space-y-5 text-lg leading-relaxed">
        <section>
          <h2 className="font-semibold">What we collect</h2>
          <p className="text-oak-muted">
            Your name and email, and what you send in your weekly check-ins: weight, goals, how training is going, supplements
            (including anything else you choose to tell us), deviations from your plan, and progress photos. Your coach adds your
            diet plan, program and assessment notes, and you can log your training.
          </p>
        </section>
        <section>
          <h2 className="font-semibold">Who can see it</h2>
          <p className="text-oak-muted">
            Only you, your coach and Oak Fitness&apos;s owners. Other clients can&apos;t see anything of yours. Progress photos
            are kept in private storage and shown only through links that expire.
          </p>
        </section>
        <section>
          <h2 className="font-semibold">Where it&apos;s kept</h2>
          <p className="text-oak-muted">
            In our database and file storage (Supabase, in the US). Emails are sent through Resend. We don&apos;t sell your data
            or use it for advertising.
          </p>
        </section>
        <section>
          <h2 className="font-semibold">Deleting your data</h2>
          <p className="text-oak-muted">
            If you leave and want your account, check-ins and photos deleted, ask{" "}
            {email ? (
              <a href={`mailto:${email}`} className="font-semibold text-oak-olive underline">
                {email}
              </a>
            ) : (
              "your coach"
            )}
            . We&apos;ll delete them and confirm.
          </p>
        </section>
      </div>
      <Link href="/sign-in" className="mt-8 inline-block font-semibold text-oak-olive underline">
        Back to sign in
      </Link>
    </main>
  );
}
