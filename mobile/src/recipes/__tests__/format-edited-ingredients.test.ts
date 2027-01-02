import type { RecipeIngredient } from "@/types/recipe";

import { formatEditedIngredients } from "../format-edited-ingredients";
import type { FormIngredientRow } from "../format-edited-ingredients";

const SAVED: RecipeIngredient = {
  position: 4,
  original_text: "2 cups chopped carrots",
  quantity: "2.00",
  quantity_text: "2",
  unit: "cups",
  name: "carrots",
  preparation_note: "chopped",
  is_optional: true,
  scale_locked: true,
  parse_status: "parsed",
};

describe("formatEditedIngredients", () => {
  it("trims saved text while preserving metadata when the ingredient is unchanged", () => {
    const savedIngredient = { ...SAVED, original_text: `  ${SAVED.original_text}\n` };
    const rows = [{ id: 7, text: savedIngredient.original_text, savedIngredient }];

    expect(formatEditedIngredients(rows)).toEqual([{ ...SAVED, position: 1 }]);
    expect(savedIngredient.original_text).toBe(`  ${SAVED.original_text}\n`);
  });

  it.each([SAVED.original_text, `  ${SAVED.original_text}\n`])(
    "preserves saved metadata when trimmed text is unchanged: %p",
    (text) => {
      const rows = [{ id: 7, text, savedIngredient: SAVED }];

      expect(formatEditedIngredients(rows)).toEqual([{ ...SAVED, position: 1 }]);
    },
  );

  it.each([false, true])("clears stale parsed fields while preserving existing flags: %p", (flag) => {
    const savedIngredient = { ...SAVED, is_optional: flag, scale_locked: flag };
    const text = "  3 cups sliced carrots  ";

    expect(formatEditedIngredients([{ id: 7, text, savedIngredient }])).toEqual([
      {
        position: 1,
        original_text: text.trim(),
        quantity: null,
        quantity_text: null,
        unit: null,
        name: null,
        preparation_note: null,
        is_optional: flag,
        scale_locked: flag,
        parse_status: "unparsed",
      },
    ]);
  });

  it("omits blank rows, numbers remaining rows, and defaults new ingredients", () => {
    const rows: FormIngredientRow[] = [
      { id: 9, text: " \n ", savedIngredient: SAVED },
      { id: 12, text: SAVED.original_text, savedIngredient: SAVED },
      { id: 15, text: "  Salt to taste  ", savedIngredient: null },
    ];

    expect(formatEditedIngredients(rows)).toEqual([
      { ...SAVED, position: 1 },
      {
        position: 2,
        original_text: "Salt to taste",
        quantity: null,
        quantity_text: null,
        unit: null,
        name: null,
        preparation_note: null,
        is_optional: false,
        scale_locked: false,
        parse_status: "unparsed",
      },
    ]);
  });

  it("returns an empty array for removed or entirely blank ingredients", () => {
    expect(formatEditedIngredients([])).toEqual([]);
    expect(formatEditedIngredients([{ id: 0, text: "  ", savedIngredient: SAVED }])).toEqual([]);
  });

  it("leaves draft text and saved metadata intact so reverting text restores metadata", () => {
    const rows: FormIngredientRow[] = [{ id: 7, text: "  3 cups carrots  ", savedIngredient: { ...SAVED } }];
    const before = JSON.parse(JSON.stringify(rows));

    formatEditedIngredients(rows);
    expect(rows).toEqual(before);

    const revertedRows = rows.map((row) => ({ ...row, text: SAVED.original_text }));

    expect(formatEditedIngredients(revertedRows)).toEqual([{ ...SAVED, position: 1 }]);
  });

  it.each([false, true])("requests parsing for changed text while retaining flags: %p", (flag) => {
    const savedIngredient = { ...SAVED, is_optional: flag, scale_locked: flag };
    const rows = [{ id: 7, text: "  3 cups carrots  ", savedIngredient }];
    const before = JSON.parse(JSON.stringify(rows));

    const result = formatEditedIngredients(rows, { requestParsing: true });

    expect(result).toStrictEqual([
      {
        position: 1,
        original_text: "3 cups carrots",
        is_optional: flag,
        scale_locked: flag,
      },
    ]);
    expect(rows).toEqual(before);
  });

  it("requests parsing for new rows while preserving unchanged rows and numbering", () => {
    const rows: FormIngredientRow[] = [
      { id: 1, text: "  ", savedIngredient: null },
      { id: 2, text: `  ${SAVED.original_text}\n`, savedIngredient: SAVED },
      { id: 3, text: "  1/3 cup flour  ", savedIngredient: null },
    ];

    expect(formatEditedIngredients(rows, { requestParsing: true })).toStrictEqual([
      { ...SAVED, position: 1 },
      { position: 2, original_text: "1/3 cup flour", is_optional: false, scale_locked: false },
    ]);
  });

  it("preserves explicitly unparsed metadata for unchanged text even when requesting parsing", () => {
    const savedIngredient: RecipeIngredient = {
      ...SAVED,
      quantity: null,
      quantity_text: null,
      unit: null,
      name: null,
      preparation_note: null,
      parse_status: "unparsed",
    };

    expect(
      formatEditedIngredients([{ id: 1, text: savedIngredient.original_text, savedIngredient }], {
        requestParsing: true,
      }),
    ).toStrictEqual([{ ...savedIngredient, position: 1 }]);
  });

  it("keeps explicit defaults when requesting parsing is disabled", () => {
    const rows: FormIngredientRow[] = [
      { id: 1, text: "3 cups carrots", savedIngredient: SAVED },
      { id: 2, text: "1 cup flour", savedIngredient: null },
    ];

    expect(formatEditedIngredients(rows, { requestParsing: false })).toStrictEqual(formatEditedIngredients(rows));
  });

  it("preserves intentional clearing when requesting parsing", () => {
    expect(formatEditedIngredients([], { requestParsing: true })).toEqual([]);
    expect(
      formatEditedIngredients([{ id: 1, text: "  ", savedIngredient: SAVED }], { requestParsing: true }),
    ).toEqual([]);
  });
});
