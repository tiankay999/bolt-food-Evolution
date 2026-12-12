/**
 * Real food photos for the seeded menus. Files live in server/public/food and are served at
 * /static/food (see public/food/CREDITS.md for sources and licences). The app resolves these
 * relative paths against the API URL.
 */
const food = (slug: string) => `/static/food/${slug}.jpg`;

export const MENU_PHOTOS: Record<string, string> = {
  'Kung Pao Chicken': food('kung-pao-chicken'),
  'Vegetable Fried Rice': food('vegetable-fried-rice'),
  'Sweet & Sour Chicken': food('sweet-sour-chicken'),
  'Beef Chow Mein': food('beef-chow-mein'),
  'Szechuan Prawns': food('szechuan-prawns'),
  'Vegetable Spring Rolls (4)': food('spring-rolls'),
  'Hot & Sour Soup': food('hot-sour-soup'),

  '2-Piece Chicken Meal': food('chicken-meal'),
  'Spicy Chicken Burger': food('chicken-burger'),
  '8-Piece Family Bucket': food('family-bucket'),
  'Chicken Wings (6)': food('chicken-wings'),
  'Large Fries': food('fries'),
  'Vanilla Milkshake': food('milkshake'),

  'Margherita (Medium)': food('margherita'),
  'Pepperoni (Medium)': food('pepperoni'),
  'Chicken Suya Pizza (Medium)': food('suya-pizza'),
  'BBQ Chicken (Large)': food('bbq-chicken-pizza'),
  'Veggie Supreme (Medium)': food('veggie-pizza'),
  'Garlic Bread': food('garlic-bread'),

  'Jollof Rice with Chicken': food('jollof-chicken'),
  'Waakye Special': food('waakye'),
  'Groundnut Soup with Omo Tuo': food('groundnut-soup'),
  'Fufu with Light Soup & Goat': food('fufu-light-soup'),
  'Banku with Grilled Tilapia': food('banku-tilapia'),
  'Red Red with Plantain': food('red-red'),
  Kelewele: food('kelewele'),

  'Fried Rice & Chicken': food('fried-rice-chicken'),
  'Noodles with Egg & Sausage': food('noodles-egg'),
  'Kenkey with Fried Fish': food('kenkey-fish'),
  'Yam Chips & Chicken': food('yam-chips-chicken'),
  'Beef Khebab (3 sticks)': food('beef-khebab'),
  'Bofrot (6)': food('bofrot'),
  'Sobolo (500 ml)': food('sobolo'),

  'Chicken Shawarma': food('chicken-shawarma'),
  'Beef Shawarma': food('beef-shawarma'),
  'Falafel Wrap': food('falafel-wrap'),
  'Hummus & Pita': food('hummus-pita'),
  'Mixed Grill Platter': food('mixed-grill'),
  Fries: food('fries'),
};

/** Cover photo per restaurant key: its best-known dish. */
export const RESTAURANT_PHOTOS: Record<string, string> = {
  'golden-wok': food('kung-pao-chicken'),
  'crispy-coop': food('family-bucket'),
  'napoli-corner': food('margherita'),
  'auntie-akos': food('jollof-chicken'),
  'campus-bites': food('fried-rice-chicken'),
  'accra-grill': food('chicken-shawarma'),
};
