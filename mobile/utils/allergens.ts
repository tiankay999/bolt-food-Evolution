import type { Allergen } from '@/types/domain';

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  peanuts: 'Peanuts',
  tree_nuts: 'Tree nuts',
  gluten: 'Gluten',
  dairy: 'Dairy',
  egg: 'Egg',
  soy: 'Soy',
  fish: 'Fish',
  shellfish: 'Shellfish',
  sesame: 'Sesame',
};

/** ["peanuts", "tree_nuts"] → "Peanuts, Tree nuts" */
export function allergenList(list: Allergen[]): string {
  return list.map((a) => ALLERGEN_LABELS[a]).join(', ');
}
