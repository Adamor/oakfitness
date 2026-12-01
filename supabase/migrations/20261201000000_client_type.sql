-- Online clients use the whole app. In-gym clients train with their coach in
-- person and only use the app for weekly check-ins (and their history): no
-- My plan, food list or Excel download. Their coach still builds and exports
-- their plans. The client's coach or an admin can switch it (the existing
-- "Coach or admin updates" rule on clients).
alter table public.clients
  add column client_type text not null default 'online'
  check (client_type in ('online', 'in_gym'));
