import type { RecipeCreateIngredient, RecipeIngredient } from "@/types/recipe";

export type FormIngredientRow = {
  id: number;
  text: string;
  savedIngredient: RecipeIngredient | null;
};

const ingredientDefaults = {
  quantity: null,
  quantity_text: null,
  unit: null,
  name: null,
  preparation_note: null,
  is_optional: false,
  scale_locked: false,
  parse_status: "unparsed",
};

export function formatEditedIngredients(
  rows: FormIngredientRow[],
  options: { requestParsing?: boolean } = {},
): RecipeCreateIngredient[] {
  const formattedIngredients = rows
    .filter((row) => row.text.trim().length > 0)
    .map((row, index) => {
      const position = index + 1;
      const text = row.text.trim();

      if (row.savedIngredient === null) {
        if (options.requestParsing) {
          return { position, original_text: text, is_optional: false, scale_locked: false };
        }

        return { ...ingredientDefaults, position, original_text: text };
      }

      if (text === row.savedIngredient.original_text.trim()) {
        return { ...row.savedIngredient, position, original_text: text };
      }

      if (options.requestParsing) {
        return {
          position,
          original_text: text,
          is_optional: row.savedIngredient.is_optional,
          scale_locked: row.savedIngredient.scale_locked,
        };
      }

      return {
        ...ingredientDefaults,
        position,
        original_text: text,
        is_optional: row.savedIngredient.is_optional,
        scale_locked: row.savedIngredient.scale_locked,
      };
    });

  return formattedIngredients;
}
