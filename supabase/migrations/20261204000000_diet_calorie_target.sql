-- Coaches can set training-day calories directly instead of a percentage
-- from maintenance. When set, it wins over calorie_adjust_pct.
alter table public.diet_plans
  add column calorie_target int check (calorie_target between 800 and 8000);

create or replace function public.copy_diet_plan(plan uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.diet_plans (client_id, name, live_from, body_weight, est_body_fat, status,
                                 low_day_notes, med_day_notes, high_day_notes, created_by,
                                 goal, experience, activity_multiplier, calorie_adjust_pct, calorie_target, protein_per_lb, fat_pct)
  select client_id, name, null, body_weight, est_body_fat, 'draft',
         low_day_notes, med_day_notes, high_day_notes, auth.uid(),
         goal, experience, activity_multiplier, calorie_adjust_pct, calorie_target, protein_per_lb, fat_pct
  from public.diet_plans where id = plan
  returning id into new_id;
  if new_id is null then
    raise exception 'Plan not found';
  end if;

  insert into public.diet_meals (plan_id, day_type, section, name, position, protein, carbs, added_fat,
                                 example_foods, protein_food_id, carb_food_id, sugary_food_id, fat_food_id, timing)
  select new_id, day_type, section, name, position, protein, carbs, added_fat,
         example_foods, protein_food_id, carb_food_id, sugary_food_id, fat_food_id, timing
  from public.diet_meals where plan_id = plan;
  return new_id;
end;
$$;
