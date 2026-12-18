import { render, screen } from "@testing-library/react-native";

import type { RecipeIngredient } from "@/types/recipe";

import { RecipeIngredientsSection } from "../recipe-ingredients-section";

const FLOUR: RecipeIngredient = {
  position: 2,
  original_text: "1/3 cup flour",
  quantity: "0.333",
  quantity_text: "1/3",
  unit: "cup",
  name: "flour",
  preparation_note: null,
  is_optional: false,
  scale_locked: false,
  parse_status: "parsed",
};

const SALT: RecipeIngredient = {
  position: 5,
  original_text: "salt to taste",
  quantity: null,
  quantity_text: null,
  unit: null,
  name: null,
  preparation_note: null,
  is_optional: false,
  scale_locked: false,
  parse_status: "unparsed",
};

describe("RecipeIngredientsSection", () => {
  it("shows the heading and original text for parsed and unparsed ingredients", async () => {
    await render(<RecipeIngredientsSection ingredients={[FLOUR, SALT]} />);

    expect(screen.getByText("Ingredients")).toBeTruthy();
    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();
    expect(screen.getByText(SALT.original_text)).toBeTruthy();
    expect(screen.queryByText("No ingredients available")).toBeNull();
  });

  it("shows the heading and empty feedback when there are no ingredients", async () => {
    await render(<RecipeIngredientsSection ingredients={[]} />);

    expect(screen.getByText("Ingredients")).toBeTruthy();
    expect(screen.getByText("No ingredients available")).toBeTruthy();
  });

  it("updates the displayed ingredients when props change", async () => {
    const view = await render(<RecipeIngredientsSection ingredients={[FLOUR]} />);

    expect(screen.getByText(FLOUR.original_text)).toBeTruthy();

    await view.rerender(<RecipeIngredientsSection ingredients={[SALT]} />);

    expect(screen.queryByText(FLOUR.original_text)).toBeNull();
    expect(screen.getByText(SALT.original_text)).toBeTruthy();
  });
});
