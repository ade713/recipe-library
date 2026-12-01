import { useEffect, useState } from "react";
import {
  Button,
  Image,
  KeyboardAvoidingView,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { RecipeNotesSection } from "@/notes/recipe-notes-section";
import type { RecipeDetailResponse } from "@/types/recipe";

import { loadRecipe, removeRecipe, updateRecipeFavorite } from "./recipe-service";
import { RecipeDeleteConfirmation } from "./recipe-delete-confirmation";

const ADD_FAVORITE_TEXT = "Add to favorites";
const DELETE_LABEL = "Delete recipe";
const DESCRIPTION_TEST_ID = "recipe-description";
const EDIT_RECIPE_LABEL = "Edit recipe";
const IMAGE_ERROR_MESSAGE = "Recipe image unavailable.";
const INGREDIENTS_HEADER_TEXT = "Ingredients";
const INSTRUCTIONS_HEADER_TEXT = "Instructions";
const LOAD_RECIPE_ERROR_MESSAGE = "Unable to load recipe.";
const LOADING_RECIPE_TEXT = "Loading recipe...";
const NO_INGREDIENTS_TEXT = "No ingredients available";
const NO_INSTRUCTIONS_TEXT = "No instructions available";
const OPEN_LINK_ERROR_MESSAGE = "Unable to open original recipe. Please try again.";
const REMOVE_FAVORITE_TEXT = "Remove from favorites";
const RETRY_TEXT = "Retry";
const SOURCE_LINK_TEXT = "Open original recipe";
const TAGS_HEADER = "Tags";
const TIPS_HEADER_TEXT = "Source tips";
const UPDATE_FAVORITE_ERROR_MESSAGE = "Unable to update favorite. Please try again.";

type RecipeDetailScreenProps = {
  recipeId: string;
  headerHeight?: number;
  isFocused?: boolean;
  onEdit?: () => void;
  onDeleted?: () => void;
};

export function RecipeDetailScreen({
  recipeId,
  headerHeight = 0,
  isFocused = true,
  onEdit,
  onDeleted,
}: RecipeDetailScreenProps) {
  const [recipe, setRecipe] = useState<RecipeDetailResponse | null>(null);
  const [loadingAttempt, setLoadingAttempt] = useState(0);
  const [loadRecipeError, setLoadRecipeError] = useState<string | null>(null);
  const [isLoadingRecipe, setIsLoadingRecipe] = useState(true);
  const [openLinkError, setOpenLinkError] = useState<string | null>(null);
  const [isUpdatingFavorite, setIsUpdatingFavorite] = useState(false);
  const [updateFavoriteError, setUpdateFavoriteError] = useState<string | null>(null);
  const [hasImageError, setHasImageError] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isNoteMutationPending, setIsNoteMutationPending] = useState(false);

  const handleUpdateRecipeFavorite = async (): Promise<void> => {
    if (recipe === null || isUpdatingFavorite || isConfirmingDelete) {
      return;
    }

    setIsUpdatingFavorite(true);
    setUpdateFavoriteError(null);

    try {
      const updatedRecipe = await updateRecipeFavorite(recipe.id, !recipe.is_favorite);
      setRecipe(updatedRecipe);
    } catch {
      setUpdateFavoriteError(UPDATE_FAVORITE_ERROR_MESSAGE);
    } finally {
      setIsUpdatingFavorite(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (recipe === null || onDeleted === undefined) {
      return;
    }

    await removeRecipe(recipe.id);
    onDeleted();
  };

  const handleOpenSourceLink = async (): Promise<void> => {
    const sourceUrl = recipe === null ? null : recipe.source_url;

    if (sourceUrl === null) {
      return;
    }

    setOpenLinkError(null);

    try {
      await Linking.openURL(sourceUrl);
    } catch {
      setOpenLinkError(OPEN_LINK_ERROR_MESSAGE);
    }
  };

  const retryLoadingRecipe = (): void => {
    if (isLoadingRecipe) {
      return;
    }

    setIsLoadingRecipe(true);
    setLoadRecipeError(null);

    setLoadingAttempt((attempt) => attempt + 1);
  };

  useEffect(() => {
    if (!isFocused) {
      setRecipe(null);
      return;
    }

    let active = true;

    setIsLoadingRecipe(true);
    setLoadRecipeError(null);
    setHasImageError(false);
    setRecipe(null);
    setIsConfirmingDelete(false);
    setIsNoteMutationPending(false);

    const getRecipe = async (): Promise<void> => {
      try {
        const recipeDetailResponse = await loadRecipe(recipeId);

        if (active) {
          setRecipe(recipeDetailResponse);
        }
      } catch {
        if (active) {
          setLoadRecipeError(LOAD_RECIPE_ERROR_MESSAGE);
        }
      } finally {
        if (active) {
          setIsLoadingRecipe(false);
        }
      }
    };

    void getRecipe();

    return () => {
      active = false;
    };
  }, [recipeId, loadingAttempt, isFocused]);

  if (loadRecipeError) {
    return (
      <>
        <Text>{loadRecipeError}</Text>
        <Button title={RETRY_TEXT} onPress={retryLoadingRecipe} />
      </>
    );
  }

  if (recipe !== null) {
    const sourceUrl = recipe.source_url;
    const shouldDisplaySourceDomain = sourceUrl !== null && recipe.source_domain !== null;
    const favoriteButtonTitle = recipe.is_favorite ? REMOVE_FAVORITE_TEXT : ADD_FAVORITE_TEXT;
    const description = recipe.description;
    const shouldDisplayDescription = description !== null && description.trim().length > 0;
    const imageUrl = recipe.image_url;
    const shouldDisplayImage = imageUrl !== null && imageUrl.trim().length > 0;

    return (
      <SafeAreaView edges={["bottom"]} style={styles.container}>
        <KeyboardAvoidingView behavior='padding' keyboardVerticalOffset={headerHeight} style={styles.container}>
          <ScrollView keyboardShouldPersistTaps='handled'>
            <Text>{recipe.title}</Text>
            {shouldDisplayDescription && <Text testID={DESCRIPTION_TEST_ID}>{description}</Text>}
            {shouldDisplayImage &&
              (hasImageError ? (
                <Text>{IMAGE_ERROR_MESSAGE}</Text>
              ) : (
                <Image
                  source={{ uri: imageUrl }}
                  accessible={true}
                  accessibilityRole='image'
                  accessibilityLabel={`${recipe.title} photo`}
                  resizeMode='cover'
                  onError={() => setHasImageError(true)}
                  style={styles.recipeImage}
                />
              ))}

            {onEdit !== undefined && (
              <Button
                accessibilityLabel={EDIT_RECIPE_LABEL}
                title={EDIT_RECIPE_LABEL}
                disabled={isConfirmingDelete || isNoteMutationPending}
                onPress={onEdit}
              />
            )}

            {onDeleted !== undefined &&
              (isConfirmingDelete ? (
                <RecipeDeleteConfirmation
                  recipeTitle={recipe.title}
                  onCancel={() => setIsConfirmingDelete(false)}
                  onConfirm={handleDelete}
                />
              ) : (
                <Button
                  accessibilityLabel={DELETE_LABEL}
                  title={DELETE_LABEL}
                  disabled={isUpdatingFavorite || isNoteMutationPending}
                  onPress={() => setIsConfirmingDelete(true)}
                />
              ))}

            <Button
              title={favoriteButtonTitle}
              onPress={handleUpdateRecipeFavorite}
              disabled={isUpdatingFavorite || isConfirmingDelete}
            />
            {updateFavoriteError !== null && <Text>{updateFavoriteError}</Text>}

            {shouldDisplaySourceDomain && <Text>{recipe.source_domain}</Text>}
            {sourceUrl !== null && (
              <Pressable accessibilityRole='link' onPress={handleOpenSourceLink}>
                <Text>{SOURCE_LINK_TEXT}</Text>
              </Pressable>
            )}
            {openLinkError && <Text>{openLinkError}</Text>}

            {recipe.prep_time_minutes !== null && <Text>{`Prep: ${recipe.prep_time_minutes} mins`}</Text>}
            {recipe.cook_time_minutes !== null && <Text>{`Cook: ${recipe.cook_time_minutes} mins`}</Text>}
            {recipe.total_time_minutes !== null && <Text>{`Total: ${recipe.total_time_minutes} mins`}</Text>}
            {recipe.base_servings !== null &&
              (recipe.servings_unit !== null ? (
                <Text>{`Yield: ${recipe.base_servings} ${recipe.servings_unit}`}</Text>
              ) : (
                <Text>{`Servings: ${recipe.base_servings}`}</Text>
              ))}

            {recipe.tags.length > 0 && (
              <>
                <Text accessibilityRole='header'>{TAGS_HEADER}</Text>
                <View style={styles.tagsRow}>
                  {recipe.tags.map((tag) => (
                    <Text key={tag} style={styles.tagChip}>
                      {tag}
                    </Text>
                  ))}
                </View>
              </>
            )}

            <Text>{INGREDIENTS_HEADER_TEXT}</Text>
            {recipe.ingredients.length === 0 ? (
              <Text>{NO_INGREDIENTS_TEXT}</Text>
            ) : (
              recipe.ingredients.map((ingredient) => <Text key={ingredient.position}>{ingredient.original_text}</Text>)
            )}

            <Text>{INSTRUCTIONS_HEADER_TEXT}</Text>
            {recipe.steps.length === 0 ? (
              <Text>{NO_INSTRUCTIONS_TEXT}</Text>
            ) : (
              recipe.steps.map((step) => <Text key={step.position}>{`${step.position}. ${step.instruction}`}</Text>)
            )}

            {recipe.tips.length > 0 && (
              <>
                <Text>{TIPS_HEADER_TEXT}</Text>
                {recipe.tips.map((tip) => (
                  <Text key={tip.position}>{tip.tip}</Text>
                ))}
              </>
            )}

            {isFocused && (
              <RecipeNotesSection
                recipeId={recipe.id}
                disabled={isConfirmingDelete}
                onMutationPendingChange={setIsNoteMutationPending}
              />
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return <Text>{LOADING_RECIPE_TEXT}</Text>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  recipeImage: {
    width: "100%",
    aspectRatio: 16 / 9,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 6,
  },
  tagChip: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: "#E3F2FD",
    borderColor: "#2196F3",
    borderWidth: 1,
    borderRadius: 15,
  },
});
