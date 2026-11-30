export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action="/auth/sign-out" method="post">
      <button
        type="submit"
        className={
          className ??
          "rounded-xl border border-oak-line bg-white px-4 py-2 font-semibold hover:bg-oak-stone"
        }
      >
        Sign out
      </button>
    </form>
  );
}
