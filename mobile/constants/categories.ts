/**
 * Food categories for Home and Search. `cuisine` matches the seeded restaurants' cuisine
 * exactly (the server filters on it); `photo` is one of the API's /static/food photos.
 */
export interface FoodCategory {
  key: string;
  label: string;
  cuisine: string;
  photo: string;
}

export const CATEGORIES: FoodCategory[] = [
  { key: 'ghanaian', label: 'Ghanaian', cuisine: 'Ghanaian', photo: '/static/food/jollof-chicken.jpg' },
  { key: 'chicken', label: 'Chicken', cuisine: 'Fried chicken', photo: '/static/food/chicken-wings.jpg' },
  { key: 'pizza', label: 'Pizza', cuisine: 'Pizza', photo: '/static/food/margherita.jpg' },
  { key: 'shawarma', label: 'Shawarma', cuisine: 'Shawarma & grills', photo: '/static/food/chicken-shawarma.jpg' },
  { key: 'chinese', label: 'Chinese', cuisine: 'Chinese', photo: '/static/food/kung-pao-chicken.jpg' },
  { key: 'student', label: 'Student meals', cuisine: 'Student meals', photo: '/static/food/fried-rice-chicken.jpg' },
];
