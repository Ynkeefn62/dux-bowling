// Bowler recipes on the server. The rules live in one place, public/avatar/registry.js, which the creator uses too:
// whatever a browser sends is rebuilt from the options that exist, so nothing else can be stored or shown.
import { normalizeRecipe, RECIPE_VERSION } from '../../public/avatar/registry.js';

export type Recipe = Record<string, unknown> & { v: number };
export { RECIPE_VERSION };

export const cleanRecipe = (input: unknown): Recipe => normalizeRecipe(input) as Recipe;

/** The version strangers may see: same bowler, but without the name and number people type on the shirt. */
export function publicRecipe(input: unknown): Recipe {
  const r = cleanRecipe(input);
  r.top = { ...(r.top as object), name: '', number: '' };
  return r;
}
