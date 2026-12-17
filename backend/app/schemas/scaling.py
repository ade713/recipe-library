from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class IngredientScalePreviewRequest(BaseModel):
    line: str = Field(min_length=1)
    multiplier: Literal[1, 2, 3]


class IngredientScalePreviewResponse(BaseModel):
    original_line: str
    scaled_line: str
    multiplier: Literal[1, 2, 3]


class RecipeIngredientScalePreview(BaseModel):
    position: int = Field(ge=1)
    original_text: str
    scaled_text: str


class RecipeScalePreviewResponse(BaseModel):
    recipe_id: UUID
    multiplier: Literal[1, 2, 3]
    ingredients: list[RecipeIngredientScalePreview]
