-- Step 5: the food library from templates/Oak Fitness - Sample Client Export.xlsx,
-- and the foods each meal uses, so portions can be worked out from the targets.
--
-- One foods table holds two kinds of rows:
--   * Food Macros rows: macro + grams of that macro per 100 g (or per tbsp).
--     Meals point at these, and portions are sized from them.
--   * Food List rows: list_category + food_group, the approved-foods list
--     clients see. No macro numbers.

-- macro was an enum; it needs 'sugary_carbs' and to be empty for list rows.
alter table public.foods alter column macro type text using macro::text;
drop type public.macro;
alter table public.foods alter column macro drop not null;
alter table public.foods alter column food_group drop not null;
alter table public.foods alter column food_group drop default;
alter table public.foods add column position int not null default 0;
alter table public.foods add constraint foods_macro_check
  check (macro in ('protein', 'carbs', 'sugary_carbs', 'fat'));
comment on column public.foods.grams_per_100g is 'Food Macros: grams of the macro per 100 g of food';
comment on column public.foods.grams_per_tbsp is 'Food Macros: grams of the macro per tablespoon (nut butters)';

-- Test foods from the Step 3 seed that aren't in the template.
delete from public.foods where name in ('95/5 ground beef', 'Tuna (canned in water)', 'Natural peanut butter');

insert into public.foods (name, macro, grams_per_100g, grams_per_tbsp, food_group, list_category, position) values
-- Food Macros tab
  ('Chicken breast (cooked)', 'protein', 30.71, null, null, null, 1),
  ('95/5 ground beef (cooked)', 'protein', 26, null, null, null, 2),
  ('Shrimp (cooked)', 'protein', 20.9, null, null, null, 3),
  ('Tuna (cooked)', 'protein', 30, null, null, null, 4),
  ('Pink salmon (cooked)', 'protein', 25.81, null, null, null, 5),
  ('White rice (cooked)', 'carbs', 28, null, null, null, 6),
  ('Brown rice (cooked)', 'carbs', 23, null, null, null, 7),
  ('Red potatoes', 'carbs', 20, null, null, null, 8),
  ('Sweet potatoes', 'carbs', 23, null, null, null, 9),
  ('Oats (dry)', 'carbs', 66, null, null, null, 10),
  ('Grits (cooked)', 'carbs', 13, null, null, null, 11),
  ('Bananas', 'sugary_carbs', 23, null, null, null, 12),
  ('Grapes', 'sugary_carbs', 17, null, null, null, 13),
  ('Orange juice', 'sugary_carbs', 10, null, null, null, 14),
  ('Natural PB', 'fat', null, 8, null, null, 15),
  ('Avocado', 'fat', 15, null, null, null, 16),
  ('Almonds', 'fat', 49, null, null, null, 17),
-- Food List tab
  ('Chicken breast', null, null, null, 'use_freely'::public.food_group, 'Protein', 1),
  ('Chicken tenderloin', null, null, null, 'use_freely'::public.food_group, 'Protein', 2),
  ('Ground chicken', null, null, null, 'use_freely'::public.food_group, 'Protein', 3),
  ('Turkey breast', null, null, null, 'use_freely'::public.food_group, 'Protein', 4),
  ('96/4 lean ground beef', null, null, null, 'use_freely'::public.food_group, 'Protein', 5),
  ('98/2 ground beef', null, null, null, 'use_freely'::public.food_group, 'Protein', 6),
  ('99/1 ground turkey', null, null, null, 'use_freely'::public.food_group, 'Protein', 7),
  ('Egg whites (6 whites per 1 whole egg)', null, null, null, 'use_freely'::public.food_group, 'Protein', 8),
  ('Tilapia, halibut, cod', null, null, null, 'use_freely'::public.food_group, 'Protein', 9),
  ('Other white fish and shellfish', null, null, null, 'use_freely'::public.food_group, 'Protein', 10),
  ('93/7 ground beef or turkey', null, null, null, 'sparingly'::public.food_group, 'Protein', 11),
  ('Salmon', null, null, null, 'sparingly'::public.food_group, 'Protein', 12),
  ('Lean bison (90/10 is not lean enough)', null, null, null, 'sparingly'::public.food_group, 'Protein', 13),
  ('Whey and other protein powders', null, null, null, 'sparingly'::public.food_group, 'Protein', 14),
  ('Flank steak', null, null, null, 'sparingly'::public.food_group, 'Protein', 15),
  ('Round steak', null, null, null, 'sparingly'::public.food_group, 'Protein', 16),
  ('White or brown rice', null, null, null, 'use_freely'::public.food_group, 'Carbs', 17),
  ('Cream of rice / wheat', null, null, null, 'use_freely'::public.food_group, 'Carbs', 18),
  ('Potatoes (all kinds)', null, null, null, 'use_freely'::public.food_group, 'Carbs', 19),
  ('Yams / sweet potatoes', null, null, null, 'use_freely'::public.food_group, 'Carbs', 20),
  ('Oats', null, null, null, 'use_freely'::public.food_group, 'Carbs', 21),
  ('Grits', null, null, null, 'use_freely'::public.food_group, 'Carbs', 22),
  ('Ezekiel bread or cereal', null, null, null, 'sparingly'::public.food_group, 'Carbs', 23),
  ('Whole wheat bread', null, null, null, 'sparingly'::public.food_group, 'Carbs', 24),
  ('Pasta', null, null, null, 'sparingly'::public.food_group, 'Carbs', 25),
  ('Corn meal', null, null, null, 'sparingly'::public.food_group, 'Carbs', 26),
  ('Bagels', null, null, null, 'sparingly'::public.food_group, 'Carbs', 27),
  ('English muffins', null, null, null, 'sparingly'::public.food_group, 'Carbs', 28),
  ('Fruit and fruit juice', null, null, null, 'high_day_sugary'::public.food_group, 'Carbs', 29),
  ('Bread', null, null, null, 'high_day_sugary'::public.food_group, 'Carbs', 30),
  ('Fat-free candy', null, null, null, 'high_day_sugary'::public.food_group, 'Carbs', 31),
  ('Jelly / jam', null, null, null, 'high_day_sugary'::public.food_group, 'Carbs', 32),
  ('Broccoli', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 33),
  ('Cauliflower', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 34),
  ('Asparagus', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 35),
  ('Cucumbers', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 36),
  ('Pickles', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 37),
  ('Lettuce and spinach', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 38),
  ('Zucchini', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 39),
  ('Onions', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 40),
  ('Peppers', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 41),
  ('Mushrooms', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 42),
  ('Celery', null, null, null, 'use_freely'::public.food_group, 'Vegetables', 43),
  ('Green beans', null, null, null, 'sparingly'::public.food_group, 'Vegetables', 44),
  ('Peas', null, null, null, 'sparingly'::public.food_group, 'Vegetables', 45),
  ('Corn', null, null, null, 'sparingly'::public.food_group, 'Vegetables', 46),
  ('Carrots', null, null, null, 'sparingly'::public.food_group, 'Vegetables', 47),
  ('Avocado / guacamole', null, null, null, 'use_freely'::public.food_group, 'Added fats', 48),
  ('Almonds, cashews, walnuts, macadamias', null, null, null, 'use_freely'::public.food_group, 'Added fats', 49),
  ('Natural peanut or almond butter (max 3 meals a day)', null, null, null, 'use_freely'::public.food_group, 'Added fats', 50),
  ('Olive, sesame or macadamia oil', null, null, null, 'use_freely'::public.food_group, 'Added fats', 51),
  ('Fish oil / omega-3', null, null, null, 'use_freely'::public.food_group, 'Added fats', 52),
  ('MCT or coconut oil', null, null, null, 'use_freely'::public.food_group, 'Added fats', 53),
  ('Butter', null, null, null, 'avoid'::public.food_group, 'Added fats', 54),
  ('Margarine', null, null, null, 'avoid'::public.food_group, 'Added fats', 55),
  ('Lard', null, null, null, 'avoid'::public.food_group, 'Added fats', 56),
  ('Vegetable oil', null, null, null, 'avoid'::public.food_group, 'Added fats', 57),
  ('Black coffee, tea', null, null, null, 'use_freely'::public.food_group, 'Drinks and condiments', 58),
  ('Diet soda, zero-calorie energy drinks', null, null, null, 'use_freely'::public.food_group, 'Drinks and condiments', 59),
  ('Flavored zero-calorie water', null, null, null, 'use_freely'::public.food_group, 'Drinks and condiments', 60),
  ('Mustard, sugar-free ketchup', null, null, null, 'use_freely'::public.food_group, 'Drinks and condiments', 61),
  ('Salt and salt-based spices', null, null, null, 'use_freely'::public.food_group, 'Drinks and condiments', 62),
  ('Cajun and similar seasonings', null, null, null, 'use_freely'::public.food_group, 'Drinks and condiments', 63)
on conflict (name) do update set
  macro = excluded.macro,
  grams_per_100g = excluded.grams_per_100g,
  grams_per_tbsp = excluded.grams_per_tbsp,
  food_group = excluded.food_group,
  list_category = excluded.list_category,
  position = excluded.position;

-- Every food is either a Food Macros row or a Food List row (checked after the
-- load, so the Step 3 test foods are already in shape).
alter table public.foods add constraint foods_lookup_or_list check (
  (macro is not null and (grams_per_100g is not null) <> (grams_per_tbsp is not null))
  or (macro is null and grams_per_100g is null and grams_per_tbsp is null
      and list_category is not null and food_group is not null)
);

-- Each meal's foods. Portion = the meal's target for that macro x
-- (100 / grams_per_100g), or / grams_per_tbsp for tablespoon foods.
-- With a sugary food (high days), carbs split half and half.
alter table public.diet_meals
  add column protein_food_id uuid references public.foods (id) on delete set null,
  add column carb_food_id    uuid references public.foods (id) on delete set null,
  add column sugary_food_id  uuid references public.foods (id) on delete set null,
  add column fat_food_id     uuid references public.foods (id) on delete set null,
  add column timing          text;  -- e.g. "1 to 1.5 hrs before"
comment on column public.diet_meals.example_foods is
  'Free text shown when the meal has no foods picked, e.g. the intra-workout shake';

-- New versions. Both run as the signed-in person, so the usual rules apply:
-- only the client's coach or an admin can copy.
create function public.copy_diet_plan(plan uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.diet_plans (client_id, name, live_from, body_weight, est_body_fat, status,
                                 low_day_notes, med_day_notes, high_day_notes, created_by)
  select client_id, name, null, body_weight, est_body_fat, 'draft',
         low_day_notes, med_day_notes, high_day_notes, auth.uid()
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

-- A new block keeps the days and exercises and the coach's sets x reps,
-- but starts with no logged performance.
create function public.copy_program(program uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  new_id uuid;
  d record;
  e record;
  new_day uuid;
  new_ex uuid;
begin
  insert into public.programs (client_id, name, weeks, injuries, goals_notes, live_from, status, created_by)
  select client_id, name, weeks, injuries, goals_notes, null, 'draft', auth.uid()
  from public.programs where id = program
  returning id into new_id;
  if new_id is null then
    raise exception 'Program not found';
  end if;

  for d in select * from public.program_days where program_id = program order by position loop
    insert into public.program_days (program_id, label, position)
    values (new_id, d.label, d.position) returning id into new_day;
    for e in select * from public.program_exercises where day_id = d.id order by position loop
      insert into public.program_exercises (day_id, name, position)
      values (new_day, e.name, e.position) returning id into new_ex;
      insert into public.program_entries (exercise_id, week, sets_reps)
      select new_ex, week, sets_reps from public.program_entries
      where exercise_id = e.id and sets_reps is not null;
    end loop;
  end loop;
  return new_id;
end;
$$;

grant execute on function public.copy_diet_plan(uuid) to authenticated;
grant execute on function public.copy_program(uuid) to authenticated;
