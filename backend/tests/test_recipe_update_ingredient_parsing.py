from collections.abc import Generator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient


@pytest.fixture
def saved_recipe(
    app: FastAPI, auth_headers: dict[str, str]
) -> Generator[tuple[TestClient, str], None, None]:
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/recipes",
            headers=auth_headers,
            json={
                "title": "Family bread",
                "description": "Keep this description.",
                "ingredients": [{"position": 1, "original_text": "2 cups flour"}],
            },
        )
        assert response.status_code == 201
        yield client, f"/api/v1/recipes/{response.json()['id']}"


def test_update_parses_text_only_rows_and_preserves_explicit_metadata(
    saved_recipe: tuple[TestClient, str], auth_headers: dict[str, str]
) -> None:
    client, recipe_url = saved_recipe
    original = client.get(recipe_url, headers=auth_headers)
    assert original.status_code == 200
    retained = {**original.json()["ingredients"][0], "position": 12}
    ingredients = [
        {"position": 2, "original_text": "1/3 cup flour", "is_optional": True},
        {"position": 5, "original_text": "salt to taste"},
        {"position": 8, "original_text": "2 cups oil", "scale_locked": True},
        {"position": 10, "original_text": "1 cup sugar", "quantity": None},
        retained,
    ]

    response = client.patch(recipe_url, headers=auth_headers, json={"ingredients": ingredients})

    assert response.status_code == 200
    body = response.json()
    rows = body["ingredients"]
    assert body["title"] == "Family bread"
    assert body["description"] == "Keep this description."
    assert [row["position"] for row in rows] == [2, 5, 8, 10, 12]
    assert [row["original_text"] for row in rows] == [row["original_text"] for row in ingredients]
    assert [row["parse_status"] for row in rows] == [
        "parsed",
        "unparsed",
        "parsed",
        "unparsed",
        "parsed",
    ]
    assert [row["quantity"] for row in rows] == ["0.333", None, "2.000", None, "2.000"]
    assert rows[0]["quantity_text"] == "1/3"
    assert rows[0]["is_optional"] is True
    assert rows[2]["scale_locked"] is True
    assert rows[4] == retained

    reloaded = client.get(recipe_url, headers=auth_headers)
    assert reloaded.status_code == 200
    assert reloaded.json()["ingredients"] == rows

    preview = client.get(
        f"{recipe_url}/scale-preview", headers=auth_headers, params={"multiplier": 3}
    )
    assert preview.status_code == 200
    assert [row["scaled_text"] for row in preview.json()["ingredients"]] == [
        "1 cup flour",
        "salt to taste",
        "2 cups oil",
        "1 cup sugar",
        "6 cup flour",
    ]
    after_scaling = client.get(recipe_url, headers=auth_headers)
    assert after_scaling.status_code == 200
    assert after_scaling.json()["ingredients"] == rows


def test_update_without_ingredients_preserves_saved_metadata(
    saved_recipe: tuple[TestClient, str], auth_headers: dict[str, str]
) -> None:
    client, recipe_url = saved_recipe
    before = client.get(recipe_url, headers=auth_headers)
    assert before.status_code == 200

    response = client.patch(recipe_url, headers=auth_headers, json={"title": "Renamed bread"})

    assert response.status_code == 200
    assert response.json()["title"] == "Renamed bread"
    reloaded = client.get(recipe_url, headers=auth_headers)
    assert reloaded.status_code == 200
    assert reloaded.json()["ingredients"] == before.json()["ingredients"]


@pytest.mark.parametrize("ingredients", [None, []])
def test_update_explicit_null_or_empty_ingredients_clears_saved_rows(
    saved_recipe: tuple[TestClient, str],
    auth_headers: dict[str, str],
    ingredients: list[dict[str, object]] | None,
) -> None:
    client, recipe_url = saved_recipe

    response = client.patch(recipe_url, headers=auth_headers, json={"ingredients": ingredients})

    assert response.status_code == 200
    assert response.json()["ingredients"] == []
    reloaded = client.get(recipe_url, headers=auth_headers)
    assert reloaded.status_code == 200
    assert reloaded.json()["ingredients"] == []
