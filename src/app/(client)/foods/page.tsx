import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClientHeader } from "@/components/client-header";
import { getClientSettings } from "@/lib/client-settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Food list" };

const GROUPS: Record<string, { label: string; cls: string }> = {
  use_freely: { label: "Use freely", cls: "bg-oak-sage-light/60 text-oak-ink" },
  sparingly: { label: "Use sparingly", cls: "bg-oak-amber-bg text-oak-amber" },
  high_day_sugary: { label: "High days only", cls: "bg-oak-line text-oak-ink" },
  avoid: { label: "Avoid", cls: "bg-oak-required/10 text-oak-required" },
};

export default async function FoodsPage() {
  // Programming-only clients have no food list; in-gym clients only check in.
  const { dietEnabled, inGym } = await getClientSettings();
  if (inGym) redirect("/check-in");
  if (!dietEnabled) redirect("/plan");

  const supabase = await createClient();
  const { data } = await supabase
    .from("foods")
    .select("name, list_category, food_group")
    .not("list_category", "is", null)
    .order("position");
  const foods = data ?? [];
  const categories = [...new Set(foods.map((f) => f.list_category as string))];

  return (
    <>
      <ClientHeader title="Food list" subtitle="Approved foods by group" />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-5">
        <p className="rounded-2xl bg-oak-stone px-4 py-3 text-oak-muted">
          Any zero-calorie drink or condiment is fine as much as you want.
        </p>
        {categories.map((cat) => {
          const inCat = foods.filter((f) => f.list_category === cat);
          const groups = [...new Set(inCat.map((f) => f.food_group as string))];
          return (
            <section key={cat} className="rounded-2xl border border-oak-line bg-white p-5">
              <h2 className="text-xl font-bold">{cat}</h2>
              {groups.map((g) => (
                <div key={g} className="mt-3">
                  <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${GROUPS[g]?.cls ?? "bg-oak-line"}`}>
                    {GROUPS[g]?.label ?? g}
                  </span>
                  <ul className="mt-2 space-y-1">
                    {inCat
                      .filter((f) => f.food_group === g)
                      .map((f) => (
                        <li key={f.name} className="flex gap-2">
                          <span aria-hidden className="text-oak-muted">·</span>
                          {f.name}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </section>
          );
        })}
        {!categories.length && (
          <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">The food list isn&apos;t set up yet.</p>
        )}
      </main>
    </>
  );
}
