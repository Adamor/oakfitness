import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="w-full max-w-sm rounded-3xl border border-oak-line bg-white p-7 shadow-sm">
        <Logo className="h-12 w-auto" />
        <h1 className="mt-6 text-3xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-1 mb-6 text-oak-muted">
          Enter your email and we&apos;ll send you a one-tap sign-in link.
        </p>
        <SignInForm linkError={error === "link"} />
        <p className="mt-6 border-t border-oak-line pt-4 text-sm text-oak-muted">
          We keep your check-ins, weights and progress photos private: only you, your coach and Oak Fitness&apos;s owners can
          see them. You can ask us to delete them any time.{" "}
          <Link href="/privacy" className="font-semibold text-oak-olive underline">
            Privacy
          </Link>
        </p>
      </div>
    </main>
  );
}
