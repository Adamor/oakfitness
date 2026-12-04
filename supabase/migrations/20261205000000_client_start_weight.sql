-- The client's weight at intake, in lb, so coaches have a weight before the
-- first check-in. The diet calculator uses it until a check-in weight
-- exists, and the first check-in offers it as "Last week's weight".
-- Same range the check-in accepts.
alter table public.clients
  add column start_weight numeric(5,1) check (start_weight between 40 and 700);
