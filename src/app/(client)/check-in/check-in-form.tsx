"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatSentAt } from "@/lib/format";
import { MAX_PHOTOS, processPhoto } from "@/lib/photos/process";
import type { PhotoView } from "@/lib/photos/signed";
import { createClient } from "@/lib/supabase/client";
import { saveCheckIn, type CheckInInput } from "./actions";

export type ExistingCheckIn = {
  id: string;
  week: number;
  sent_at: string;
  current_goals: string | null;
  goal_changes: string | null;
  current_weight: number | null;
  previous_weight: number | null;
  strength_energy: string | null;
  supplements: string | null;
  has_deviations: boolean;
  deviations: string | null;
  additional_info: string | null;
  coach_reply: string | null;
  reviewed_at: string | null;
};

type Props = {
  coachName: string | null;
  initialGoals: string | null;
  lockedPreviousWeight: number | null;
  /** Weight the coach recorded at intake: prefills the first check-in's "Last week's". */
  startWeight: number | null;
  lastSupplements: string | null;
  existing: ExistingCheckIn | null;
  existingPhotos: PhotoView[];
};

type NewPhoto = {
  key: string;
  status: "processing" | "ready" | "error";
  blob?: Blob;
  preview?: string;
};

// Which field to jump to when the server says something is missing.
const FIELD_IDS: Record<string, string> = {
  "Current goals": "current_goals",
  "Current weight": "current_weight",
  "Last week's weight": "previous_weight",
  "Strength and energy": "strength_energy",
  "Current supplements": "supplements",
  Deviations: "deviations",
};

function initialValues(e: ExistingCheckIn | null, startWeight: number | null): CheckInInput {
  return {
    current_goals: e?.current_goals ?? "",
    goal_changes: e?.goal_changes ?? "",
    current_weight: e?.current_weight != null ? String(e.current_weight) : "",
    previous_weight: e?.previous_weight != null ? String(e.previous_weight) : !e && startWeight != null ? String(startWeight) : "",
    strength_energy: e?.strength_energy ?? "",
    supplements: e?.supplements ?? "",
    has_deviations: e?.has_deviations ?? false,
    deviations: e?.deviations ?? "",
    additional_info: e?.additional_info ?? "",
  };
}

export function CheckInForm(props: Props) {
  const { existing } = props;
  const [editing, setEditing] = useState(!existing);
  const [notice, setNotice] = useState<string | null>(null);

  if (existing && !editing) {
    return (
      <SentSummary
        checkIn={existing}
        photos={props.existingPhotos}
        coachName={props.coachName}
        notice={notice}
        onEdit={() => {
          setNotice(null);
          setEditing(true);
        }}
      />
    );
  }

  return (
    <Form
      {...props}
      onSent={(msg) => {
        setNotice(msg);
        setEditing(false);
      }}
      onCancel={existing ? () => setEditing(false) : undefined}
    />
  );
}

function Form({
  coachName,
  initialGoals,
  lockedPreviousWeight,
  startWeight,
  lastSupplements,
  existing,
  existingPhotos,
  onSent,
  onCancel,
}: Props & { onSent: (notice: string | null) => void; onCancel?: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState<CheckInInput>(() => initialValues(existing, startWeight));
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([]);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const queue = useRef(Promise.resolve());

  // Free the in-memory previews when leaving the page.
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const kept = existingPhotos.filter((p) => !removed.has(p.id));
  const photoCount = kept.length + newPhotos.filter((p) => p.status !== "error").length;

  const set = <K extends keyof CheckInInput>(k: K, v: CheckInInput[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    setMissing((m) => m.filter((label) => FIELD_IDS[label] !== k));
  };

  function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PHOTOS - photoCount;
    const list = Array.from(files).slice(0, Math.max(0, room));
    setPhotoNote(
      files.length > room
        ? `${MAX_PHOTOS} photos is the limit. ${files.length - Math.max(0, room)} not added.`
        : null,
    );
    for (const file of list) {
      const key = crypto.randomUUID();
      setNewPhotos((p) => [...p, { key, status: "processing" }]);
      // One at a time, so a phone doesn't run out of memory on 15 big photos.
      queue.current = queue.current.then(async () => {
        try {
          const blob = await processPhoto(file);
          const preview = URL.createObjectURL(blob);
          previews.current.push(preview);
          setNewPhotos((p) => p.map((x) => (x.key === key ? { ...x, status: "ready", blob, preview } : x)));
        } catch {
          setNewPhotos((p) => p.map((x) => (x.key === key ? { ...x, status: "error" } : x)));
        }
      });
    }
  }

  function validate() {
    const m: string[] = [];
    if (!values.current_goals.trim()) m.push("Current goals");
    if (!values.current_weight.trim()) m.push("Current weight");
    if (lockedPreviousWeight == null && !values.previous_weight.trim()) m.push("Last week's weight");
    if (!values.strength_energy.trim()) m.push("Strength and energy");
    if (!values.supplements.trim()) m.push("Current supplements");
    if (values.has_deviations && !values.deviations.trim()) m.push("Deviations");
    return m;
  }

  function showMissing(m: string[], message?: string) {
    setMissing(m);
    setError(message ?? `Fill in: ${m.join(", ")}.`);
    const el = document.getElementById(FIELD_IDS[m[0]]);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus({ preventScroll: true });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const m = validate();
    if (m.length) return showMissing(m);
    if (newPhotos.some((p) => p.status === "processing")) {
      setError("Your photos are still being prepared. Give it a few seconds.");
      return;
    }

    setSending(true);
    try {
      const res = await saveCheckIn(values);
      if (!res.ok) {
        if (res.missing?.length) showMissing(res.missing, res.error);
        else setError(res.error);
        return;
      }

      const supabase = createClient();
      const bucket = supabase.storage.from("progress-photos");
      let failed = 0;

      const toRemove = existingPhotos.filter((p) => removed.has(p.id));
      if (toRemove.length) {
        await supabase.from("check_in_photos").delete().in("id", toRemove.map((p) => p.id));
        await bucket.remove(toRemove.map((p) => p.path));
      }

      const used = new Set(kept.map((p) => p.position));
      const free = Array.from({ length: MAX_PHOTOS }, (_, i) => i + 1).filter((n) => !used.has(n));
      for (const photo of newPhotos.filter((p) => p.status === "ready")) {
        const position = free.shift();
        if (!position || !photo.blob) break;
        const path = `${res.clientId}/${res.id}/${crypto.randomUUID()}.jpg`;
        const up = await bucket.upload(path, photo.blob, { contentType: "image/jpeg" });
        if (up.error) {
          failed++;
          continue;
        }
        const row = await supabase
          .from("check_in_photos")
          .insert({ check_in_id: res.id, storage_path: path, position });
        if (row.error) {
          failed++;
          await bucket.remove([path]);
        }
      }

      router.refresh();
      onSent(
        failed
          ? `Your answers were sent, but ${failed} photo${failed > 1 ? "s" : ""} didn't upload. Tap Edit to add ${failed > 1 ? "them" : "it"} again.`
          : null,
      );
    } catch {
      setError("Couldn't send your check-in. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const coach = coachName ?? "your coach";
  const fieldCls = (name: string) =>
    `mt-2 w-full rounded-xl border bg-white px-4 py-3 text-base outline-none placeholder:text-oak-muted/70 focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20 ${
      missing.some((l) => FIELD_IDS[l] === name) ? "border-oak-required" : "border-oak-line"
    }`;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Card title="Goals">
        {initialGoals && (
          <div className="rounded-xl bg-oak-stone px-4 py-3">
            <p className="text-sm font-semibold tracking-wide text-oak-muted uppercase">
              Initial goals · <span className="normal-case">from your intake</span>
            </p>
            <p className="mt-1">{initialGoals}</p>
          </div>
        )}
        <Field label="Current goals" required htmlFor="current_goals">
          <textarea
            id="current_goals"
            rows={2}
            value={values.current_goals}
            onChange={(e) => set("current_goals", e.target.value)}
            placeholder="Upcoming contest, weight target, etc."
            className={fieldCls("current_goals")}
          />
        </Field>
        <Field label="Changes to your goals" htmlFor="goal_changes">
          <textarea
            id="goal_changes"
            rows={2}
            value={values.goal_changes}
            onChange={(e) => set("goal_changes", e.target.value)}
            placeholder={`Anything new ${coachName ?? "your coach"} might not know yet`}
            className={fieldCls("goal_changes")}
          />
        </Field>
      </Card>

      <Card>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Current weight" required htmlFor="current_weight">
            <input
              id="current_weight"
              inputMode="decimal"
              value={values.current_weight}
              onChange={(e) => set("current_weight", e.target.value)}
              placeholder="lb"
              className={fieldCls("current_weight")}
            />
          </Field>
          <Field label="Last week's" required htmlFor="previous_weight">
            {lockedPreviousWeight != null ? (
              <input
                id="previous_weight"
                readOnly
                value={lockedPreviousWeight}
                className="mt-2 w-full rounded-xl border border-oak-line bg-oak-stone px-4 py-3 text-base text-oak-muted"
              />
            ) : (
              <input
                id="previous_weight"
                inputMode="decimal"
                value={values.previous_weight}
                onChange={(e) => set("previous_weight", e.target.value)}
                placeholder="lb"
                className={fieldCls("previous_weight")}
              />
            )}
          </Field>
        </div>
        <p className="text-sm text-oak-muted">
          {lockedPreviousWeight != null
            ? "Last week's weight is filled in from your previous check-in."
            : startWeight != null && !existing
              ? "Your first check-in: last week's weight is the starting weight your coach recorded. Change it if it's off."
              : "Your first check-in: enter last week's weight if you know it."}
        </p>
      </Card>

      <Card>
        <Field label="How are strength and energy?" required htmlFor="strength_energy">
          <textarea
            id="strength_energy"
            rows={3}
            value={values.strength_energy}
            onChange={(e) => set("strength_energy", e.target.value)}
            placeholder="Lifts going up, down or flat? Energy in and out of the gym?"
            className={fieldCls("strength_energy")}
          />
        </Field>
      </Card>

      <Card>
        <div className="flex items-end justify-between gap-3">
          <label htmlFor="supplements" className="font-semibold">
            Current supplements <span className="text-oak-required">*</span>
          </label>
          {lastSupplements && (
            <button
              type="button"
              onClick={() => set("supplements", lastSupplements)}
              className="shrink-0 rounded-lg border border-oak-line px-3 py-1.5 text-sm font-semibold hover:bg-oak-stone"
            >
              Same as last week
            </button>
          )}
        </div>
        <textarea
          id="supplements"
          rows={2}
          value={values.supplements}
          onChange={(e) => set("supplements", e.target.value)}
          placeholder="Everything you're taking, with doses"
          className={fieldCls("supplements")}
        />
      </Card>

      <Card>
        <p className="font-semibold">
          Any deviations from the plan? <span className="text-oak-required">*</span>
        </p>
        <div role="radiogroup" className="grid grid-cols-2 gap-2 rounded-xl bg-oak-stone p-1">
          {[
            { v: false, label: "None" },
            { v: true, label: "Yes" },
          ].map(({ v, label }) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={values.has_deviations === v}
              onClick={() => set("has_deviations", v)}
              className={`rounded-lg py-2.5 font-semibold ${
                values.has_deviations === v ? "bg-oak-ink text-white" : "text-oak-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {values.has_deviations && (
          <textarea
            id="deviations"
            rows={3}
            value={values.deviations}
            onChange={(e) => set("deviations", e.target.value)}
            placeholder="What happened? Missed meals, extra meals, missed sessions…"
            className={fieldCls("deviations")}
            aria-label="Describe the deviations"
          />
        )}
      </Card>

      <Card>
        <Field label="Anything else?" htmlFor="additional_info">
          <textarea
            id="additional_info"
            rows={3}
            value={values.additional_info}
            onChange={(e) => set("additional_info", e.target.value)}
            placeholder="Travel, sleep, stress, questions for your coach"
            className={fieldCls("additional_info")}
          />
        </Field>
      </Card>

      <Card>
        <div className="flex items-baseline justify-between">
          <p className="font-semibold">Progress photos</p>
          <p className="text-sm text-oak-muted">
            {photoCount} of {MAX_PHOTOS}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {kept.map((p) => (
            <Thumb key={p.id} src={p.url} onRemove={() => setRemoved((s) => new Set(s).add(p.id))} />
          ))}
          {newPhotos.map((p) =>
            p.status === "error" ? (
              <div
                key={p.key}
                className="flex aspect-square items-center justify-center rounded-xl bg-oak-amber-bg p-2 text-center text-xs font-semibold text-oak-amber"
              >
                Couldn&apos;t read this photo
              </div>
            ) : (
              <Thumb
                key={p.key}
                src={p.preview ?? null}
                loading={p.status === "processing"}
                onRemove={() => setNewPhotos((all) => all.filter((x) => x.key !== p.key))}
              />
            ),
          )}
          {photoCount < MAX_PHOTOS && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-oak-line text-sm font-semibold text-oak-muted hover:bg-oak-stone">
              <span className="text-2xl leading-none">+</span>
              Add photos
              <input
                type="file"
                accept="image/*,.heic,.heif"
                multiple
                className="sr-only"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
        {photoNote && <p className="text-sm font-medium text-oak-amber">{photoNote}</p>}
        <p className="text-sm text-oak-muted">Only you, {coach === "your coach" ? "your coach" : `Coach ${coach}`} and Oak&apos;s admins can see these.</p>
      </Card>

      {error && (
        <p role="alert" className="rounded-xl bg-oak-amber-bg px-4 py-3 font-medium text-oak-amber">
          {error}
        </p>
      )}

      <div className="flex gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={sending}
            className="rounded-xl border border-oak-line bg-white px-5 py-3.5 font-semibold hover:bg-oak-stone"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={sending}
          className="flex-1 rounded-xl bg-oak-olive px-4 py-3.5 text-lg font-semibold text-white transition hover:bg-oak-olive/90 disabled:opacity-60"
        >
          {sending ? "Sending…" : existing ? "Save changes" : `Send to ${coachName ? `Coach ${coachName}` : "your coach"}`}
        </button>
      </div>
    </form>
  );
}

function SentSummary({
  checkIn: c,
  photos,
  coachName,
  notice,
  onEdit,
}: {
  checkIn: ExistingCheckIn;
  photos: PhotoView[];
  coachName: string | null;
  notice: string | null;
  onEdit: () => void;
}) {
  const coach = coachName ? `Coach ${coachName}` : "your coach";
  const rows: [string, string | null][] = [
    ["Current goals", c.current_goals],
    ["Changes to goals", c.goal_changes],
    ["Current weight", c.current_weight != null ? `${c.current_weight} lb` : null],
    ["Last week", c.previous_weight != null ? `${c.previous_weight} lb` : null],
    ["Strength and energy", c.strength_energy],
    ["Current supplements", c.supplements],
    ["Deviations", c.has_deviations ? c.deviations || "Yes" : "None"],
    ["Anything else", c.additional_info],
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <p role="status" className="rounded-xl bg-oak-amber-bg px-4 py-3 font-medium text-oak-amber">
          {notice}
        </p>
      )}
      <Card>
        <p className="text-lg font-semibold">
          {c.reviewed_at ? `${coach} replied` : `Sent to ${coach}`}
        </p>
        <p className="text-oak-muted">
          {c.reviewed_at
            ? c.coach_reply
            : `Sent ${formatSentAt(c.sent_at)}. You can change it until ${coach} reviews it.`}
        </p>
        {!c.reviewed_at && (
          <button
            type="button"
            onClick={onEdit}
            className="self-start rounded-xl border border-oak-line bg-white px-4 py-2 font-semibold hover:bg-oak-stone"
          >
            Edit check-in
          </button>
        )}
      </Card>
      <dl className="divide-y divide-oak-line rounded-2xl border border-oak-line bg-white">
        {rows.map(([label, value]) => (
          <div key={label} className="px-5 py-3">
            <dt className="text-sm font-semibold text-oak-muted">{label}</dt>
            <dd className="mt-0.5 whitespace-pre-line">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {photos.length > 0 && (
        <Card title={`Photos · ${photos.length}`}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p) => (
              <Thumb key={p.id} src={p.url} />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-oak-line bg-white p-5">
      {title && <h2 className="text-xl font-bold">{title}</h2>}
      {children}
    </section>
  );
}

function Field({
  label,
  required,
  htmlFor,
  children,
}: {
  label: string;
  required?: boolean;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="font-semibold">
        {label} {required && <span className="text-oak-required">*</span>}
      </label>
      {children}
    </div>
  );
}

function Thumb({
  src,
  loading,
  onRemove,
}: {
  src: string | null;
  loading?: boolean;
  onRemove?: () => void;
}) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-xl bg-oak-mist">
      {src && (
        <a href={src} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived links */}
          <img src={src} alt="Progress photo" className="size-full object-cover" />
        </a>
      )}
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-oak-muted">
          Preparing…
        </div>
      )}
      {onRemove && !loading && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove photo"
          className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-oak-ink/80 text-white"
        >
          ×
        </button>
      )}
    </div>
  );
}
