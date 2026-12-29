from typing import Annotated, Literal, cast
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.core.database import get_db
from app.models import Recipe, User
from app.repositories.recipe_repository import create_recipe as create_recipe_record
from app.repositories.recipe_repository import delete_recipe as delete_recipe_record
from app.repositories.recipe_repository import get_recipe as get_recipe_record
from app.repositories.recipe_repository import list_recipes as list_recipe_records
from app.repositories.recipe_repository import update_recipe as update_recipe_record
from app.schemas.recipe import (
    RecipeCreate,
    RecipeListResponse,
    RecipeRead,
    RecipeSort,
    RecipeUpdate,
)
from app.schemas.scaling import RecipeScalePreviewResponse
from app.services.manual_recipe_preparation import prepare_manual_recipe, prepare_recipe_update
from app.services.recipe_scaling import build_recipe_scale_preview

router = APIRouter()


@router.get("")
def list_recipes(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_db)],
    favorite: bool | None = None,
    ingredient: str | None = None,
    max_total_time: Annotated[
        int | None,
        Query(ge=0),
    ] = None,
    q: str | None = None,
    sort: RecipeSort = RecipeSort.RECENT,
    tag: str | None = None,
) -> RecipeListResponse:
    """Return the current user's recipes with search, filters, and sorting."""
    recipes = list_recipe_records(
        session,
        user_id=current_user.id,
        favorite=favorite,
        ingredient=ingredient,
        max_total_time=max_total_time,
        q=q,
        sort=sort,
        tag=tag,
    )

    return RecipeListResponse.model_validate({"items": recipes})


@router.post(
    "",
    response_model=RecipeRead,
    status_code=status.HTTP_201_CREATED,
)
def create_recipe(
    current_user: Annotated[User, Depends(get_current_user)],
    payload: RecipeCreate,
    session: Annotated[Session, Depends(get_db)],
) -> Recipe:
    """Save a manually entered recipe for the current user."""
    try:
        prepared_payload = prepare_manual_recipe(payload)
        recipe = create_recipe_record(
            session,
            user_id=current_user.id,
            payload=prepared_payload,
        )
        session.commit()
        session.refresh(recipe)
        return recipe
    except Exception:
        session.rollback()
        raise


@router.get("/{recipe_id}", response_model=RecipeRead)
def get_recipe(
    current_user: Annotated[User, Depends(get_current_user)],
    recipe_id: UUID,
    session: Annotated[Session, Depends(get_db)],
) -> Recipe:
    """Return a recipe owned by the current user.

    Return 404 when the recipe is missing or belongs to another user.
    """
    recipe = get_recipe_record(
        session,
        user_id=current_user.id,
        recipe_id=recipe_id,
    )

    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipe not found.",
        )

    return recipe


@router.get("/{recipe_id}/scale-preview", response_model=RecipeScalePreviewResponse)
def preview_recipe_scale(
    current_user: Annotated[User, Depends(get_current_user)],
    recipe_id: UUID,
    session: Annotated[Session, Depends(get_db)],
    multiplier: Annotated[int, Query(ge=1, le=3)] = 1,
) -> RecipeScalePreviewResponse:
    """Preview scaling for an owned recipe without changing saved data."""

    recipe = get_recipe_record(
        session,
        user_id=current_user.id,
        recipe_id=recipe_id,
    )

    if recipe is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipe not found.",
        )

    recipe_read = RecipeRead.model_validate(recipe)

    multiplier_factor = cast(Literal[1, 2, 3], multiplier)
    return build_recipe_scale_preview(recipe_read, multiplier_factor)


@router.patch("/{recipe_id}", response_model=RecipeRead)
def update_recipe(
    current_user: Annotated[User, Depends(get_current_user)],
    payload: RecipeUpdate,
    recipe_id: UUID,
    session: Annotated[Session, Depends(get_db)],
) -> Recipe:
    """Update a recipe owned by the current user using supplied fields.

    Return 404 if recipe is unavailable.
    """
    try:
        prepared_payload = prepare_recipe_update(payload)
        recipe = update_recipe_record(
            session,
            user_id=current_user.id,
            recipe_id=recipe_id,
            payload=prepared_payload,
        )

        if recipe is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Recipe not found.",
            )

        session.commit()
        session.refresh(recipe)
        return recipe
    except Exception:
        session.rollback()
        raise


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recipe(
    current_user: Annotated[User, Depends(get_current_user)],
    recipe_id: UUID,
    session: Annotated[Session, Depends(get_db)],
) -> None:
    """Delete a recipe owned by the current user.

    Return no content on success, or 404 if recipe unavailable.
    """
    try:
        is_recipe_deleted = delete_recipe_record(
            session,
            user_id=current_user.id,
            recipe_id=recipe_id,
        )

        if not is_recipe_deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Recipe not found.",
            )

        session.commit()
    except Exception:
        session.rollback()
        raise
