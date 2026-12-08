/**
 * Seeded mock data: Accra restaurants, menus, couriers and demo accounts.
 * All names are made up. No real brands.
 */
import type { Allergen, Pesewas, Role, SavedAddress, VehicleType } from '../types/domain';

/** GH¢ → pesewas. Only used to keep this file readable; everything stored is integer pesewas. */
export const ghs = (cedis: number): Pesewas => Math.round(cedis * 100);

export const DEMO_PASSWORD = 'demo1234';
/** Demo controls send couriers to this account first, so the courier app has something to show. */
export const DEMO_COURIER_EMAIL = 'courier@demo.com';

interface SeedIngredient {
  name: string;
  included?: boolean;
  required?: boolean;
  removable?: boolean;
  extraPrice?: Pesewas;
  allergens?: Allergen[];
}

/** Included, cannot be removed. */
const base = (name: string, allergens: Allergen[] = []): SeedIngredient => ({
  name,
  required: true,
  removable: false,
  allergens,
});

/** Included; removing it takes `refund` off the price. */
const removable = (name: string, refund: number, allergens: Allergen[] = []): SeedIngredient => ({
  name,
  removable: true,
  extraPrice: ghs(refund),
  allergens,
});

/** Not included; adding it costs `price`. */
const extra = (name: string, price: number, allergens: Allergen[] = []): SeedIngredient => ({
  name,
  included: false,
  removable: true,
  extraPrice: ghs(price),
  allergens,
});

export interface SeedMenuItem {
  name: string;
  description: string;
  category: string;
  basePrice: Pesewas;
  ingredients: SeedIngredient[];
}

export interface SeedRestaurant {
  key: string;
  name: string;
  cuisine: string;
  rating: number;
  branches: { name: string; lat: number; lng: number; opensAt: string; closesAt: string }[];
  prepHistoryMinutes: number[];
  menu: SeedMenuItem[];
}

export const restaurants: SeedRestaurant[] = [
  {
    key: 'golden-wok',
    name: 'Golden Wok',
    cuisine: 'Chinese',
    rating: 4.6,
    branches: [
      { name: 'Osu, Oxford Street', lat: 5.5571, lng: -0.1818, opensAt: '11:00', closesAt: '22:30' },
      { name: 'East Legon, Lagos Avenue', lat: 5.6357, lng: -0.1612, opensAt: '11:00', closesAt: '22:00' },
    ],
    prepHistoryMinutes: [18, 22, 20, 25, 19, 21, 23, 18, 20, 24, 22, 19],
    menu: [
      {
        name: 'Kung Pao Chicken',
        description: 'Wok-fried chicken with dried chilli, spring onion and roasted peanuts. Served with steamed rice.',
        category: 'Mains',
        basePrice: ghs(45),
        ingredients: [
          base('Chicken'),
          base('Steamed rice'),
          removable('Roasted peanuts', 5, ['peanuts']),
          removable('Dried chilli', 0),
          removable('Soy glaze', 0, ['soy']),
          extra('Extra chicken', 12),
          extra('Cashew nuts', 7, ['tree_nuts']),
        ],
      },
      {
        name: 'Vegetable Fried Rice',
        description: 'Fried rice with carrots, peas, spring onion and egg.',
        category: 'Rice & Noodles',
        basePrice: ghs(55),
        ingredients: [
          base('Rice'),
          base('Mixed vegetables'),
          removable('Egg', 0, ['egg']),
          removable('Soy sauce', 0, ['soy']),
          extra('Grilled chicken', 15),
          extra('Shrimp', 20, ['shellfish']),
        ],
      },
      {
        name: 'Sweet & Sour Chicken',
        description: 'Crispy battered chicken with peppers and pineapple in sweet and sour sauce.',
        category: 'Mains',
        basePrice: ghs(65),
        ingredients: [
          base('Battered chicken', ['gluten', 'egg']),
          base('Sweet & sour sauce'),
          removable('Pineapple', 0),
          removable('Green pepper', 0),
          extra('Egg fried rice', 15, ['egg', 'soy']),
        ],
      },
      {
        name: 'Beef Chow Mein',
        description: 'Egg noodles tossed with beef strips, cabbage and toasted sesame oil.',
        category: 'Rice & Noodles',
        basePrice: ghs(70),
        ingredients: [
          base('Egg noodles', ['gluten', 'egg']),
          base('Beef strips'),
          removable('Sesame oil', 0, ['sesame']),
          removable('Bean sprouts', 0, ['soy']),
          extra('Fried egg', 5, ['egg']),
        ],
      },
      {
        name: 'Szechuan Prawns',
        description: 'Spicy prawns with peppers, garlic and crushed peanuts.',
        category: 'Mains',
        basePrice: ghs(95),
        ingredients: [
          base('Prawns', ['shellfish']),
          base('Szechuan sauce', ['soy']),
          removable('Crushed peanuts', 5, ['peanuts']),
          removable('Chilli', 0),
          extra('Steamed rice', 10),
        ],
      },
      {
        name: 'Vegetable Spring Rolls (4)',
        description: 'Crispy rolls filled with cabbage and carrot, with sweet chilli dip.',
        category: 'Starters',
        basePrice: ghs(30),
        ingredients: [
          base('Wheat wrapper', ['gluten']),
          base('Vegetable filling'),
          removable('Sweet chilli dip', 0),
        ],
      },
      {
        name: 'Hot & Sour Soup',
        description: 'Spicy, tangy soup with tofu, mushrooms and egg ribbons.',
        category: 'Starters',
        basePrice: ghs(35),
        ingredients: [
          base('Broth', ['soy']),
          removable('Tofu', 0, ['soy']),
          removable('Egg ribbons', 0, ['egg']),
          extra('Chicken pieces', 8),
        ],
      },
    ],
  },
  {
    key: 'crispy-coop',
    name: 'Crispy Coop',
    cuisine: 'Fried chicken',
    rating: 4.3,
    branches: [
      { name: 'Airport, near the mall', lat: 5.6214, lng: -0.1736, opensAt: '10:00', closesAt: '23:00' },
      { name: 'Spintex Road', lat: 5.6339, lng: -0.1121, opensAt: '10:00', closesAt: '22:00' },
    ],
    prepHistoryMinutes: [10, 12, 9, 14, 11, 10, 13, 8, 12, 11, 10, 12],
    menu: [
      {
        name: '2-Piece Chicken Meal',
        description: 'Two pieces of crispy fried chicken with fries and coleslaw.',
        category: 'Meals',
        basePrice: ghs(65),
        ingredients: [
          base('Fried chicken (2 pcs)', ['gluten']),
          removable('Fries', 0),
          removable('Coleslaw', 0, ['egg']),
          extra('Extra piece', 25, ['gluten']),
          extra('Spicy pepper sauce', 3),
        ],
      },
      {
        name: 'Spicy Chicken Burger',
        description: 'Crispy spicy chicken fillet, lettuce and mayo in a sesame bun.',
        category: 'Burgers',
        basePrice: ghs(55),
        ingredients: [
          base('Sesame bun', ['gluten', 'sesame']),
          base('Spicy chicken fillet', ['gluten']),
          removable('Mayo', 0, ['egg']),
          removable('Lettuce', 0),
          extra('Cheese slice', 5, ['dairy']),
          extra('Fries', 15),
        ],
      },
      {
        name: '8-Piece Family Bucket',
        description: 'Eight pieces of fried chicken, large fries and two dips.',
        category: 'Sharing',
        basePrice: ghs(185),
        ingredients: [
          base('Fried chicken (8 pcs)', ['gluten']),
          removable('Large fries', 0),
          removable('Garlic dip', 0, ['egg', 'dairy']),
          extra('Large coleslaw', 20, ['egg']),
        ],
      },
      {
        name: 'Chicken Wings (6)',
        description: 'Six crispy wings with a spicy peanut dip.',
        category: 'Sides',
        basePrice: ghs(50),
        ingredients: [
          base('Chicken wings (6)', ['gluten']),
          removable('Spicy peanut dip', 3, ['peanuts']),
          extra('Extra wings (3)', 20, ['gluten']),
        ],
      },
      {
        name: 'Large Fries',
        description: 'Golden fries, lightly salted.',
        category: 'Sides',
        basePrice: ghs(20),
        ingredients: [base('Fries'), removable('Salt', 0), extra('Cheese sauce', 6, ['dairy'])],
      },
      {
        name: 'Vanilla Milkshake',
        description: 'Thick vanilla milkshake.',
        category: 'Drinks',
        basePrice: ghs(25),
        ingredients: [base('Milk & ice cream', ['dairy']), extra('Biscuit crumbs', 5, ['gluten', 'dairy'])],
      },
    ],
  },
  {
    key: 'napoli-corner',
    name: 'Napoli Corner',
    cuisine: 'Pizza',
    rating: 4.5,
    branches: [{ name: 'Labone, 2nd Close', lat: 5.5664, lng: -0.1705, opensAt: '12:00', closesAt: '23:00' }],
    prepHistoryMinutes: [16, 18, 20, 15, 22, 17, 19, 18, 21, 16, 18, 20],
    menu: [
      {
        name: 'Margherita (Medium)',
        description: 'Tomato sauce, mozzarella and fresh basil.',
        category: 'Pizzas',
        basePrice: ghs(95),
        ingredients: [
          base('Pizza dough', ['gluten']),
          base('Tomato sauce'),
          removable('Mozzarella', 0, ['dairy']),
          removable('Basil', 0),
          extra('Extra cheese', 15, ['dairy']),
        ],
      },
      {
        name: 'Pepperoni (Medium)',
        description: 'Tomato sauce, mozzarella and beef pepperoni.',
        category: 'Pizzas',
        basePrice: ghs(120),
        ingredients: [
          base('Pizza dough', ['gluten']),
          base('Tomato sauce'),
          base('Beef pepperoni'),
          removable('Mozzarella', 0, ['dairy']),
          extra('Jalapeños', 8),
          extra('Extra cheese', 15, ['dairy']),
        ],
      },
      {
        name: 'Chicken Suya Pizza (Medium)',
        description: 'Spicy suya chicken, red onion and peppers. Suya spice contains ground peanuts.',
        category: 'Pizzas',
        basePrice: ghs(135),
        ingredients: [
          base('Pizza dough', ['gluten']),
          base('Suya chicken'),
          removable('Suya spice (yaji)', 0, ['peanuts']),
          removable('Red onion', 0),
          removable('Mozzarella', 0, ['dairy']),
          extra('Extra suya chicken', 25),
        ],
      },
      {
        name: 'BBQ Chicken (Large)',
        description: 'BBQ sauce, grilled chicken, sweetcorn and mozzarella.',
        category: 'Pizzas',
        basePrice: ghs(160),
        ingredients: [
          base('Pizza dough', ['gluten']),
          base('BBQ sauce', ['soy']),
          base('Grilled chicken'),
          removable('Sweetcorn', 0),
          removable('Mozzarella', 0, ['dairy']),
          extra('Extra chicken', 25),
        ],
      },
      {
        name: 'Veggie Supreme (Medium)',
        description: 'Peppers, mushrooms, onion, olives and sweetcorn.',
        category: 'Pizzas',
        basePrice: ghs(110),
        ingredients: [
          base('Pizza dough', ['gluten']),
          base('Tomato sauce'),
          removable('Mushrooms', 0),
          removable('Olives', 0),
          removable('Mozzarella', 0, ['dairy']),
          extra('Feta cheese', 12, ['dairy']),
        ],
      },
      {
        name: 'Garlic Bread',
        description: 'Toasted bread with garlic butter and herbs.',
        category: 'Sides',
        basePrice: ghs(35),
        ingredients: [base('Bread', ['gluten']), base('Garlic butter', ['dairy']), extra('Mozzarella', 8, ['dairy'])],
      },
    ],
  },
  {
    key: 'auntie-akos',
    name: "Auntie Ako's Kitchen",
    cuisine: 'Ghanaian',
    rating: 4.7,
    branches: [
      { name: 'Madina, Zongo Junction', lat: 5.6681, lng: -0.1664, opensAt: '07:00', closesAt: '21:00' },
      { name: 'Achimota, near the station', lat: 5.6135, lng: -0.2293, opensAt: '07:00', closesAt: '21:00' },
    ],
    prepHistoryMinutes: [14, 12, 16, 15, 13, 18, 14, 12, 15, 17, 13, 14],
    menu: [
      {
        name: 'Jollof Rice with Chicken',
        description: 'Smoky party jollof with grilled chicken, coleslaw and shito on the side.',
        category: 'Rice',
        basePrice: ghs(60),
        ingredients: [
          base('Jollof rice'),
          base('Grilled chicken'),
          removable('Coleslaw', 0, ['egg']),
          removable('Shito', 0, ['fish', 'shellfish']),
          extra('Fried plantain', 10),
          extra('Boiled egg', 5, ['egg']),
        ],
      },
      {
        name: 'Waakye Special',
        description: 'Waakye with spaghetti, gari, egg, fried fish, wele and shito.',
        category: 'Rice',
        basePrice: ghs(50),
        ingredients: [
          base('Waakye (rice & beans)'),
          removable('Spaghetti', 3, ['gluten']),
          removable('Gari', 0),
          removable('Boiled egg', 5, ['egg']),
          removable('Fried fish', 10, ['fish']),
          removable('Shito', 0, ['fish', 'shellfish']),
          extra('Wele', 8),
          extra('Avocado', 6),
        ],
      },
      {
        name: 'Groundnut Soup with Omo Tuo',
        description: 'Rich groundnut (peanut) soup with chicken and rice balls.',
        category: 'Soups',
        basePrice: ghs(65),
        ingredients: [
          base('Groundnut soup', ['peanuts']),
          base('Rice balls (omo tuo)'),
          removable('Chicken', 15),
          extra('Extra chicken', 15),
        ],
      },
      {
        name: 'Fufu with Light Soup & Goat',
        description: 'Pounded cassava and plantain with spicy tomato light soup and goat meat.',
        category: 'Soups',
        basePrice: ghs(70),
        ingredients: [base('Fufu'), base('Light soup'), removable('Goat meat', 20), extra('Extra goat meat', 20)],
      },
      {
        name: 'Banku with Grilled Tilapia',
        description: 'Banku with whole grilled tilapia, pepper and onions.',
        category: 'Grills',
        basePrice: ghs(85),
        ingredients: [base('Banku'), base('Grilled tilapia', ['fish']), removable('Fresh pepper', 0), removable('Onions', 0)],
      },
      {
        name: 'Red Red with Plantain',
        description: 'Black-eyed bean stew in palm oil with fried ripe plantain and gari.',
        category: 'Vegetarian',
        basePrice: ghs(40),
        ingredients: [base('Bean stew'), base('Fried plantain'), removable('Gari', 0), extra('Fried fish', 10, ['fish'])],
      },
      {
        name: 'Kelewele',
        description: 'Spicy fried plantain cubes with roasted peanuts.',
        category: 'Sides',
        basePrice: ghs(20),
        ingredients: [base('Spiced plantain'), removable('Roasted peanuts', 3, ['peanuts'])],
      },
    ],
  },
  {
    key: 'campus-bites',
    name: 'Campus Bites',
    cuisine: 'Student meals',
    rating: 4.2,
    branches: [{ name: 'Legon, near Night Market', lat: 5.6502, lng: -0.1869, opensAt: '08:00', closesAt: '23:30' }],
    prepHistoryMinutes: [11, 13, 10, 12, 15, 11, 12, 10, 14, 12, 11, 13],
    menu: [
      {
        name: 'Fried Rice & Chicken',
        description: 'Fried rice with fried chicken, salad and shito.',
        category: 'Rice',
        basePrice: ghs(45),
        ingredients: [
          base('Fried rice', ['egg', 'soy']),
          base('Fried chicken'),
          removable('Salad', 0),
          removable('Shito', 0, ['fish', 'shellfish']),
          extra('Extra chicken', 12),
        ],
      },
      {
        name: 'Noodles with Egg & Sausage',
        description: 'Stir-fried instant noodles with egg, sausage and vegetables.',
        category: 'Noodles',
        basePrice: ghs(30),
        ingredients: [
          base('Instant noodles', ['gluten']),
          removable('Fried egg', 4, ['egg']),
          removable('Sausage', 5),
          extra('Extra egg', 4, ['egg']),
        ],
      },
      {
        name: 'Kenkey with Fried Fish',
        description: 'Ga kenkey with fried fish, pepper and onions.',
        category: 'Local',
        basePrice: ghs(35),
        ingredients: [base('Kenkey'), base('Fried fish', ['fish']), removable('Pepper', 0), removable('Onions', 0)],
      },
      {
        name: 'Yam Chips & Chicken',
        description: 'Fried yam chips with grilled chicken and pepper sauce.',
        category: 'Local',
        basePrice: ghs(45),
        ingredients: [base('Yam chips'), base('Grilled chicken'), removable('Pepper sauce', 0)],
      },
      {
        name: 'Beef Khebab (3 sticks)',
        description: 'Spicy grilled beef sticks with onion and pepper.',
        category: 'Grills',
        basePrice: ghs(15),
        ingredients: [base('Beef'), removable('Khebab spice', 0, ['peanuts']), removable('Onions', 0)],
      },
      {
        name: 'Bofrot (6)',
        description: 'Sweet Ghanaian doughnuts.',
        category: 'Snacks',
        basePrice: ghs(15),
        ingredients: [base('Dough', ['gluten', 'egg', 'dairy'])],
      },
      {
        name: 'Sobolo (500 ml)',
        description: 'Chilled hibiscus drink with ginger.',
        category: 'Drinks',
        basePrice: ghs(10),
        ingredients: [base('Hibiscus drink')],
      },
    ],
  },
  {
    key: 'accra-grill',
    name: 'Accra Grill House',
    cuisine: 'Shawarma & grills',
    rating: 4.4,
    branches: [{ name: 'Dzorwulu, Fertilizer Road', lat: 5.6091, lng: -0.1993, opensAt: '11:00', closesAt: '00:00' }],
    prepHistoryMinutes: [12, 10, 14, 13, 11, 15, 12, 13, 10, 14, 12, 11],
    menu: [
      {
        name: 'Chicken Shawarma',
        description: 'Grilled chicken, garlic sauce, fries and pickles wrapped in pita.',
        category: 'Wraps',
        basePrice: ghs(50),
        ingredients: [
          base('Pita bread', ['gluten']),
          base('Grilled chicken'),
          removable('Garlic sauce', 0, ['egg']),
          removable('Pickles', 0),
          removable('Fries inside', 0),
          extra('Extra chicken', 15),
          extra('Cheese', 5, ['dairy']),
        ],
      },
      {
        name: 'Beef Shawarma',
        description: 'Spiced beef, tahini, tomato and onion wrapped in pita.',
        category: 'Wraps',
        basePrice: ghs(55),
        ingredients: [
          base('Pita bread', ['gluten']),
          base('Spiced beef'),
          removable('Tahini', 0, ['sesame']),
          removable('Onion', 0),
          extra('Extra beef', 18),
        ],
      },
      {
        name: 'Falafel Wrap',
        description: 'Crispy chickpea falafel, tahini, lettuce and tomato.',
        category: 'Wraps',
        basePrice: ghs(45),
        ingredients: [
          base('Pita bread', ['gluten']),
          base('Falafel', ['sesame']),
          removable('Tahini', 0, ['sesame']),
          removable('Lettuce', 0),
        ],
      },
      {
        name: 'Hummus & Pita',
        description: 'Creamy hummus with olive oil and warm pita.',
        category: 'Starters',
        basePrice: ghs(35),
        ingredients: [base('Hummus', ['sesame']), base('Pita bread', ['gluten']), extra('Extra pita', 5, ['gluten'])],
      },
      {
        name: 'Mixed Grill Platter',
        description: 'Chicken, beef and lamb skewers with rice, salad and garlic sauce.',
        category: 'Platters',
        basePrice: ghs(120),
        ingredients: [
          base('Mixed skewers'),
          base('Rice'),
          removable('Salad', 0),
          removable('Garlic sauce', 0, ['egg']),
          extra('Extra lamb skewer', 25),
        ],
      },
      {
        name: 'Fries',
        description: 'Crispy fries with garlic sauce.',
        category: 'Sides',
        basePrice: ghs(20),
        ingredients: [base('Fries'), removable('Garlic sauce', 0, ['egg'])],
      },
    ],
  },
];

export interface SeedUser {
  role: Role;
  name: string;
  email: string;
  phone: string;
  allergies?: Allergen[];
  isStudent?: boolean;
  completedOrders?: number;
  savedAddresses?: SavedAddress[];
  /** For role = restaurant: which seeded restaurant this account manages. */
  restaurantKey?: string;
}

export const users: SeedUser[] = [
  {
    role: 'customer',
    name: 'Akua Boateng',
    email: 'customer@demo.com',
    phone: '0240000100',
    allergies: ['peanuts'],
    isStudent: true,
    completedOrders: 4,
    savedAddresses: [
      {
        label: 'Legon Hall, Annex B',
        lat: 5.6492,
        lng: -0.1874,
        landmark: 'Call me at the main gate, security will not let you in',
      },
      { label: 'Home, East Legon', lat: 5.6372, lng: -0.1525, landmark: 'Blue gate opposite the pharmacy' },
    ],
  },
  { role: 'restaurant', name: 'Golden Wok Kitchen', email: 'restaurant@demo.com', phone: '0240000300', restaurantKey: 'golden-wok' },
  { role: 'agent', name: 'Efua (Support)', email: 'agent@demo.com', phone: '0240000400' },
];

export interface SeedCourier {
  email: string;
  fullName: string;
  phone: string;
  vehicleType: VehicleType;
  vehicleModel: string;
  plate: string;
  rating: number;
  deliveries: number;
  /** Proxy number shown to customers. Not derived from the real phone (NFR-S3). */
  maskedPhone: string;
  location: { lat: number; lng: number };
}

/** The first courier is the courier@demo.com account. */
export const couriers: SeedCourier[] = [
  {
    email: 'courier@demo.com',
    fullName: 'Kofi Asante',
    phone: '0240000201',
    vehicleType: 'motorbike',
    vehicleModel: 'Honda Ace 125',
    plate: 'M-24-GR 3381',
    maskedPhone: '+233 •• ••• 7104',
    rating: 4.9,
    deliveries: 1243,
    location: { lat: 5.6205, lng: -0.1755 },
  },
  {
    email: 'courier2@demo.com',
    fullName: 'Ama Owusu',
    phone: '0240000202',
    vehicleType: 'motorbike',
    vehicleModel: 'TVS Apache 160',
    plate: 'M-23-GR 7712',
    maskedPhone: '+233 •• ••• 7141',
    rating: 4.8,
    deliveries: 864,
    location: { lat: 5.5602, lng: -0.1789 },
  },
  {
    email: 'courier3@demo.com',
    fullName: 'Yaw Darko',
    phone: '0240000203',
    vehicleType: 'car',
    vehicleModel: 'Toyota Vitz',
    plate: 'GW 4182-22',
    maskedPhone: '+233 •• ••• 7178',
    rating: 4.7,
    deliveries: 512,
    location: { lat: 5.6521, lng: -0.1832 },
  },
  {
    email: 'courier4@demo.com',
    fullName: 'Esi Amoah',
    phone: '0240000204',
    vehicleType: 'motorbike',
    vehicleModel: 'Haojue DK125',
    plate: 'M-24-GR 1209',
    maskedPhone: '+233 •• ••• 7215',
    rating: 4.9,
    deliveries: 1530,
    location: { lat: 5.6650, lng: -0.1670 },
  },
];

