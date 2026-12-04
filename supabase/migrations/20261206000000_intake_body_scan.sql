-- Smart-scale body scan (e.g. Hume Pod) recorded with the intake assessment:
-- metric key → number, keys listed in src/lib/intake.ts (BODY_SCAN).
-- Optional; empty for clients without a scale.
alter table public.intake_assessments
  add column body_scan jsonb not null default '{}'::jsonb check (jsonb_typeof(body_scan) = 'object');
