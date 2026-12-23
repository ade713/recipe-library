import { useEffect, useState } from "react";
import { Button, StyleSheet, Text } from "react-native";

import type { RecipeIngredient, RecipeScaleMultiplier, RecipeScalePreviewResponse } from "@/types/recipe";

import { loadRecipeScalePreview } from "./recipe-service";
import { RecipeScaleControls } from "./recipe-scale-controls";

const INGREDIENTS_HEADER_TEXT = "Ingredients";
const LOADING_PREVIEW_TEXT = "Scaling ingredients...";
const NO_INGREDIENTS_TEXT = "No ingredients available";
const RETRY_SCALE_TEXT = "Retry scaling";
const SCALE_ERROR_MESSAGE = "Unable to scale ingredients. Please try again.";

type RecipeIngredientsSectionProps = {
  recipeId: string;
  ingredients: RecipeIngredient[];
};

export function RecipeIngredientsSection({ recipeId, ingredients }: RecipeIngredientsSectionProps) {
  const [requestedMultiplier, setRequestedMultiplier] = useState<RecipeScaleMultiplier>(1);
  const [preview, setPreview] = useState<RecipeScalePreviewResponse | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [scaleError, setScaleError] = useState<string | null>(null);
  const [loadingAttempt, setLoadingAttempt] = useState(0);

  const displayedMultiplier = preview?.multiplier ?? 1;

  const handleScaleChange = (multiplier: RecipeScaleMultiplier): void => {
    if (isLoadingPreview || multiplier === displayedMultiplier) {
      return;
    }

    setScaleError(null);
    setRequestedMultiplier(multiplier);
    if (multiplier === requestedMultiplier) {
      setLoadingAttempt((attempt) => attempt + 1);
    }
    if (multiplier === 1) {
      setPreview(null);
    }
  };

  const handleRetryScale = (): void => {
    if (isLoadingPreview || scaleError === null) {
      return;
    }

    setScaleError(null);
    setLoadingAttempt((attempt) => attempt + 1);
  };

  useEffect(() => {
    if (requestedMultiplier === 1) {
      return;
    }

    setIsLoadingPreview(true);
    setScaleError(null);

    let active = true;
    const getRecipeScalePreview = async () => {
      try {
        const response = await loadRecipeScalePreview(recipeId, requestedMultiplier);

        if (active) {
          setPreview(response);
        }
      } catch {
        if (active) {
          setScaleError(SCALE_ERROR_MESSAGE);
        }
      } finally {
        if (active) {
          setIsLoadingPreview(false);
        }
      }
    };

    void getRecipeScalePreview();

    return () => {
      active = false;
    };
  }, [recipeId, requestedMultiplier, loadingAttempt]);

  const renderIngredients = () => {
    const displayedIngredients =
      preview === null
        ? ingredients.map(({ position, original_text }) => ({
            position,
            text: original_text,
          }))
        : preview.ingredients.map(({ position, scaled_text }) => ({
            position,
            text: scaled_text,
          }));

    return (
      <>
        <RecipeScaleControls
          multiplier={displayedMultiplier}
          onChange={handleScaleChange}
          disabled={isLoadingPreview}
        />
        {isLoadingPreview && <Text>{LOADING_PREVIEW_TEXT}</Text>}
        {scaleError !== null && (
          <>
            <Text style={styles.errorMessage}>{scaleError}</Text>
            <Button accessibilityLabel={RETRY_SCALE_TEXT} title={RETRY_SCALE_TEXT} onPress={handleRetryScale} />
          </>
        )}
        {displayedIngredients.map((ingredient) => (
          <Text key={ingredient.position}>{ingredient.text}</Text>
        ))}
      </>
    );
  };

  return (
    <>
      <Text>{INGREDIENTS_HEADER_TEXT}</Text>
      {ingredients.length === 0 ? <Text>{NO_INGREDIENTS_TEXT}</Text> : renderIngredients()}
    </>
  );
}

const styles = StyleSheet.create({
  errorMessage: {
    color: "#f32121",
  },
});
