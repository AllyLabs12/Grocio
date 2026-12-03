-- Category-level default allowed units (used when an item has no explicit override)
update public.categories set default_allowed_units = v.units
from (values
  ('Produce - Vegetables', array['kg','g','pc']),
  ('Produce - Fruits', array['kg','g','pc']),
  ('Dairy & Eggs', array['l','ml','g','pc']),
  ('Grains, Pulses & Staples', array['kg','g']),
  ('Spices & Seasoning', array['g']),
  ('Nuts & Dried Fruits', array['kg','g']),
  ('Meat & Poultry', array['kg','g']),
  ('Bakery', array['pc']),
  ('Oils, Sauces & Condiments', array['l','ml','g']),
  ('Snacks & Confectionery', array['pc','g']),
  ('Baby Care', array['g','ml','pc']),
  ('Personal Care', array['ml','g','pc']),
  ('Household Cleaning', array['l','ml','g']),
  ('Paper & Disposables', array['pc']),
  ('Other', array['pc'])
) as v(name, units)
where categories.name = v.name and categories.household_id is null;

-- Item-level overrides where the category default doesn't fit the specific item
-- (the headline case: eggs are never liters/kg)
update public.items set allowed_units = v.units
from (values
  ('Eggs', array['pc']),
  ('Milk (full cream)', array['l','ml']),
  ('Yoghurt', array['g','ml']),
  ('Flavoured milk', array['ml']),
  ('Cheese', array['g']),
  ('Butter', array['g']),
  ('Ghee', array['l','ml','g']),
  ('Coriander leaves', array['pc','g']),
  ('Spinach (Palak) leaves', array['pc','g']),
  ('Fenugreek leaves', array['pc','g']),
  ('Curry leaves', array['pc','g']),
  ('Mint leaves', array['pc','g']),
  ('Persimmon', array['pc','kg']),
  ('Tomato ketchup', array['g','ml']),
  ('Pizza sauce', array['g']),
  ('Chili garlic sauce', array['ml']),
  ('Chips', array['pc','g']),
  ('Fryums', array['g']),
  ('Dark chocolate', array['g']),
  ('Infant formula', array['g']),
  ('Baby bath', array['ml']),
  ('Baby wipes', array['pc']),
  ('Diapers / pads', array['pc']),
  ('Baby toothpaste', array['ml','g']),
  ('Feeding bottle nipple/brush', array['pc']),
  ('Toothpaste', array['ml','g']),
  ('Toothbrush', array['pc']),
  ('Soap', array['g','pc']),
  ('Deodorant', array['ml']),
  ('Shampoo', array['ml']),
  ('Face wash', array['ml']),
  ('Petroleum jelly', array['g']),
  ('Henna cone', array['pc']),
  ('Bleach', array['l','ml']),
  ('Toilet / surface cleaner', array['ml','l']),
  ('Multi-purpose cleaner', array['ml','l']),
  ('Dishwashing liquid', array['ml','l']),
  ('Washing powder', array['g','kg']),
  ('Disinfectant', array['l','ml']),
  ('Scrub / scourer', array['pc']),
  ('Tissue (pocket/facial)', array['pc']),
  ('Kitchen / maxi roll', array['pc']),
  ('Garbage bags', array['pc']),
  ('Cling film', array['pc']),
  ('Charcoal', array['kg','pc'])
) as v(name, units)
where items.name = v.name and items.household_id is null;
