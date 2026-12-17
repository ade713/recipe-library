from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.security import create_access_token
from app.models import User


@pytest.fixture
def recipe_id(app: FastAPI, auth_headers: dict[str, str]) -> str:
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/recipes",
            headers=auth_headers,
            json={
                "title": "Carrot soup",
                "ingredients": [
                    {
                        "position": 8,
                        "original_text": "1 tsp pepper",
                        "quantity_text": "1",
                        "unit": "tsp",
                        "name": "pepper",
                        "parse_status": "parsed",
                        "scale_locked": True,
                    },
                    {
                        "position": 2,
                        "original_text": "  1/3 cups Carrots, diced  ",
                        "quantity": "0.333",
                        "quantity_text": "1/3",
                        "unit": "cup",
                        "name": "Carrots",
                        "preparation_note": "diced",
                        "parse_status": "parsed",
                    },
                    {"position": 5, "original_text": "salt to taste"},
                ],
            },
        )
    assert response.status_code == 201
    return str(response.json()["id"])


@pytest.mark.parametrize(
    ("query", "multiplier", "scaled_text"),
    [
        ("", 1, "  1/3 cups Carrots, diced  "),
        ("?multiplier=1", 1, "  1/3 cups Carrots, diced  "),
        ("?multiplier=2", 2, "2/3 cup Carrots, diced"),
        ("?multiplier=3", 3, "1 cup Carrots, diced"),
    ],
)
def test_recipe_scale_preview_preserves_order_and_saved_recipe(
    app: FastAPI,
    auth_headers: dict[str, str],
    recipe_id: str,
    query: str,
    multiplier: int,
    scaled_text: str,
) -> None:
    with TestClient(app) as client:
        before = client.get(f"/api/v1/recipes/{recipe_id}", headers=auth_headers)
        response = client.get(
            f"/api/v1/recipes/{recipe_id}/scale-preview{query}", headers=auth_headers
        )
        after = client.get(f"/api/v1/recipes/{recipe_id}", headers=auth_headers)

    assert response.status_code == 200
    assert response.json() == {
        "recipe_id": recipe_id,
        "multiplier": multiplier,
        "ingredients": [
            {
                "position": 2,
                "original_text": "  1/3 cups Carrots, diced  ",
                "scaled_text": scaled_text,
            },
            {"position": 5, "original_text": "salt to taste", "scaled_text": "salt to taste"},
            {"position": 8, "original_text": "1 tsp pepper", "scaled_text": "1 tsp pepper"},
        ],
    }
    assert before.status_code == after.status_code == 200
    assert after.json() == before.json()


@pytest.mark.parametrize("multiplier", ["0", "4", "-1", "1.5", "abc", ""])
def test_recipe_scale_preview_rejects_invalid_multiplier(
    app: FastAPI, auth_headers: dict[str, str], recipe_id: str, multiplier: str
) -> None:
    with TestClient(app) as client:
        response = client.get(
            f"/api/v1/recipes/{recipe_id}/scale-preview",
            headers=auth_headers,
            params={"multiplier": multiplier},
        )

    assert response.status_code == 422


def test_recipe_scale_preview_requires_authentication(app: FastAPI, recipe_id: str) -> None:
    with TestClient(app) as client:
        response = client.get(f"/api/v1/recipes/{recipe_id}/scale-preview")

    assert response.status_code == 401


def test_recipe_scale_preview_returns_404_for_missing_recipe(
    app: FastAPI, auth_headers: dict[str, str]
) -> None:
    with TestClient(app) as client:
        response = client.get(f"/api/v1/recipes/{uuid4()}/scale-preview", headers=auth_headers)

    assert response.status_code == 404
    assert response.json() == {"detail": "Recipe not found."}


def test_recipe_scale_preview_hides_another_users_recipe(
    app: FastAPI, testing_session: sessionmaker[Session], recipe_id: str
) -> None:
    with testing_session() as session:
        other_user = User(email="other@example.com", password_hash="test-hash")
        session.add(other_user)
        session.commit()
        token = create_access_token(str(other_user.id))

    with TestClient(app) as client:
        response = client.get(
            f"/api/v1/recipes/{recipe_id}/scale-preview",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert response.status_code == 404
    assert response.json() == {"detail": "Recipe not found."}
