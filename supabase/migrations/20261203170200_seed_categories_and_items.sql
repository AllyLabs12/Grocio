insert into public.categories (name, sort_order) values
  ('Produce - Vegetables', 10),
  ('Produce - Fruits', 20),
  ('Dairy & Eggs', 30),
  ('Grains, Pulses & Staples', 40),
  ('Spices & Seasoning', 50),
  ('Nuts & Dried Fruits', 60),
  ('Meat & Poultry', 70),
  ('Bakery', 80),
  ('Oils, Sauces & Condiments', 90),
  ('Snacks & Confectionery', 100),
  ('Baby Care', 110),
  ('Personal Care', 120),
  ('Household Cleaning', 130),
  ('Paper & Disposables', 140),
  ('Other', 150);

insert into public.items (name, category_id, default_unit)
select v.name, c.id, v.unit
from (values
  ('Onion','Produce - Vegetables','kg'), ('Potato','Produce - Vegetables','kg'), ('Tomato','Produce - Vegetables','kg'),
  ('Carrot','Produce - Vegetables','kg'), ('Beetroot','Produce - Vegetables','kg'), ('Turnip','Produce - Vegetables','kg'),
  ('Ginger','Produce - Vegetables','kg'), ('Garlic','Produce - Vegetables','kg'), ('Coriander leaves','Produce - Vegetables','pc'),
  ('Spinach (Palak) leaves','Produce - Vegetables','pc'), ('Fenugreek leaves','Produce - Vegetables','pc'), ('Curry leaves','Produce - Vegetables','pc'),
  ('Mint leaves','Produce - Vegetables','pc'), ('French beans','Produce - Vegetables','kg'), ('Cluster beans','Produce - Vegetables','kg'),
  ('Okra','Produce - Vegetables','kg'), ('Green chilly','Produce - Vegetables','kg'),

  ('Banana','Produce - Fruits','kg'), ('Apple','Produce - Fruits','kg'), ('Mandarin','Produce - Fruits','kg'),
  ('Persimmon','Produce - Fruits','pc'), ('Grapes','Produce - Fruits','kg'), ('Dates (fresh)','Produce - Fruits','kg'),
  ('Mango','Produce - Fruits','kg'),

  ('Milk (full cream)','Dairy & Eggs','l'), ('Yoghurt','Dairy & Eggs','g'), ('Flavoured milk','Dairy & Eggs','ml'),
  ('Cheese','Dairy & Eggs','g'), ('Butter','Dairy & Eggs','g'), ('Ghee','Dairy & Eggs','l'), ('Eggs','Dairy & Eggs','pc'),

  ('Basmati rice','Grains, Pulses & Staples','kg'), ('Sugar','Grains, Pulses & Staples','kg'), ('Atta / flour','Grains, Pulses & Staples','kg'),
  ('Corn flour','Grains, Pulses & Staples','g'), ('Salt (iodised)','Grains, Pulses & Staples','kg'), ('Moong dal','Grains, Pulses & Staples','g'),
  ('Masoor dal','Grains, Pulses & Staples','g'), ('Toor dal','Grains, Pulses & Staples','g'), ('Roasted chana','Grains, Pulses & Staples','g'),
  ('Spaghetti / pasta','Grains, Pulses & Staples','g'), ('Puffed rice','Grains, Pulses & Staples','g'),

  ('Cumin seeds','Spices & Seasoning','g'), ('Cardamom','Spices & Seasoning','g'), ('Turmeric powder','Spices & Seasoning','g'),
  ('Cinnamon stick','Spices & Seasoning','g'), ('Chilly powder','Spices & Seasoning','g'), ('Long chilly','Spices & Seasoning','g'),

  ('Cashew nuts','Nuts & Dried Fruits','kg'), ('Almonds','Nuts & Dried Fruits','kg'), ('Walnuts','Nuts & Dried Fruits','kg'),
  ('Golden raisins','Nuts & Dried Fruits','kg'), ('Dates (dried)','Nuts & Dried Fruits','kg'),

  ('Chicken','Meat & Poultry','kg'), ('Mutton leg','Meat & Poultry','kg'), ('Mutton forequarter','Meat & Poultry','kg'),
  ('Veal topside','Meat & Poultry','kg'), ('Veal knuckle','Meat & Poultry','kg'), ('Veal boneless','Meat & Poultry','kg'),

  ('Milk bread','Bakery','pc'), ('Cake slice','Bakery','pc'),

  ('Cooking oil','Oils, Sauces & Condiments','l'), ('Tomato ketchup','Oils, Sauces & Condiments','g'),
  ('Pizza sauce','Oils, Sauces & Condiments','g'), ('Chili garlic sauce','Oils, Sauces & Condiments','ml'),

  ('Chips','Snacks & Confectionery','pc'), ('Fryums','Snacks & Confectionery','g'), ('Dark chocolate','Snacks & Confectionery','g'),

  ('Infant formula','Baby Care','g'), ('Baby bath','Baby Care','ml'), ('Baby wipes','Baby Care','pc'),
  ('Diapers / pads','Baby Care','pc'), ('Baby toothpaste','Baby Care','ml'), ('Feeding bottle nipple/brush','Baby Care','pc'),

  ('Toothpaste','Personal Care','ml'), ('Toothbrush','Personal Care','pc'), ('Soap','Personal Care','g'),
  ('Deodorant','Personal Care','ml'), ('Shampoo','Personal Care','ml'), ('Face wash','Personal Care','ml'),
  ('Petroleum jelly','Personal Care','g'), ('Henna cone','Personal Care','pc'),

  ('Bleach','Household Cleaning','l'), ('Toilet / surface cleaner','Household Cleaning','ml'), ('Multi-purpose cleaner','Household Cleaning','ml'),
  ('Dishwashing liquid','Household Cleaning','ml'), ('Washing powder','Household Cleaning','g'), ('Disinfectant','Household Cleaning','l'),
  ('Scrub / scourer','Household Cleaning','pc'),

  ('Tissue (pocket/facial)','Paper & Disposables','pc'), ('Kitchen / maxi roll','Paper & Disposables','pc'),
  ('Garbage bags','Paper & Disposables','pc'), ('Cling film','Paper & Disposables','pc'),

  ('Charcoal','Other','pc')
) as v(name, category_name, unit)
join public.categories c on c.name = v.category_name;

-- Common brands for items where brand matters
insert into public.brands (item_id, name, household_id)
select i.id, b.brand, null
from (values
  ('Milk (full cream)','Al Rawabi'), ('Milk (full cream)','Al Marai'),
  ('Yoghurt','Al Rawabi'), ('Flavoured milk','Al Marai'), ('Cheese','Marai'),
  ('Butter','Amul'), ('Ghee','GRB'), ('Ghee','Goward'), ('Eggs','Bark'),
  ('Basmati rice','Zaffran'), ('Sugar','LCL'), ('Atta / flour','Baker Chakki'), ('Corn flour','Lulu'),
  ('Salt (iodised)','Nezo'), ('Moong dal','Shahi'), ('Moong dal','Lewa'), ('Masoor dal','Shahi'), ('Toor dal','Shahi'),
  ('Spaghetti / pasta','Alali'), ('Puffed rice','Mina'),
  ('Chicken','Asaffa'), ('Chicken','Al Zain'),
  ('Milk bread','Dahabi'),
  ('Cooking oil','Areej'), ('Tomato ketchup','Hayat'), ('Pizza sauce','Delicio'), ('Chili garlic sauce','Delicio'),
  ('Chips','Oman Chips'), ('Chips','Nabil Salam'), ('Fryums','Nilamels'), ('Dark chocolate','Lindt'), ('Dark chocolate','Valor'),
  ('Infant formula','PS Peptigro'), ('Infant formula','PS Complete'), ('Baby bath','J&J'), ('Baby wipes','Fine'),
  ('Diapers / pads','Alwees Dreamz'), ('Baby toothpaste','A/F'), ('Feeding bottle nipple/brush','Pigeon'),
  ('Toothpaste','Colgate'), ('Toothpaste','Darlie'), ('Toothbrush','Oral-B'), ('Toothbrush','Jordan'),
  ('Soap','Pears'), ('Soap','Chandrika'), ('Soap','Dove'), ('Soap','Voi'),
  ('Deodorant','Rexona'), ('Deodorant','Hubert'), ('Shampoo','Head & Shoulders'), ('Face wash','Garnier'), ('Petroleum jelly','Vaseline'),
  ('Bleach','Clorox'), ('Toilet / surface cleaner','Harpic'), ('Multi-purpose cleaner','Jif'), ('Dishwashing liquid','Fairy'),
  ('Washing powder','Lulu'), ('Washing powder','Bahar'), ('Disinfectant','Lulu'), ('Scrub / scourer','ScotchBrite'),
  ('Tissue (pocket/facial)','Fine'), ('Kitchen / maxi roll','Lulu'), ('Garbage bags','Lulu')
) as b(item_name, brand)
join public.items i on i.name = b.item_name;
