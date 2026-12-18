import { Text } from "react-native";

import type { RecipeIngredient } from "@/types/recipe";

const INGREDIENTS_HEADER_TEXT = "Ingredients";
const NO_INGREDIENTS_TEXT = "No ingredients available";

type RecipeIngredientsSectionProps = {
  ingredients: RecipeIngredient[];
};

export function RecipeIngredientsSection({ ingredients }: RecipeIngredientsSectionProps) {
  return (
    <>
      <Text>{INGREDIENTS_HEADER_TEXT}</Text>
      {ingredients.length === 0 ? (
        <Text>{NO_INGREDIENTS_TEXT}</Text>
      ) : (
        ingredients.map((ingredient) => <Text key={ingredient.position}>{ingredient.original_text}</Text>)
      )}
    </>
  );
}
