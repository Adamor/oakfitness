-- Some clients only want programming. When diet_enabled is off, the client's
-- app hides the Diet tab and the Food list; any diet plan is kept, so turning
-- it back on brings it back. The client's coach or an admin can change it
-- (the existing "Coach or admin updates" rule on clients).
alter table public.clients add column diet_enabled boolean not null default true;
