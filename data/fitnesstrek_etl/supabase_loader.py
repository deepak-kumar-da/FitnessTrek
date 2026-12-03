from __future__ import annotations

import os
import time
from typing import Iterable, Sequence

import httpx

from .normalize import FoodRecord, RecipeRecord
from .workout_catalog import WorkoutCatalogEntry


class SupabaseLoaderError(RuntimeError):
    """Raised when a Supabase PostgREST batch request fails."""


def chunked(items: Sequence[dict[str, object]], size: int) -> Iterable[list[dict[str, object]]]:
    for start in range(0, len(items), size):
        yield list(items[start : start + size])


class SupabaseRestLoader:
    """Idempotent batched PostgREST loader using SUPABASE_SERVICE_ROLE_KEY."""

    def __init__(
        self,
        supabase_url: str | None = None,
        service_role_key: str | None = None,
        batch_size: int = 500,
        timeout_seconds: float = 30.0,
        max_retries: int = 3,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        url = (supabase_url or os.environ.get("SUPABASE_URL") or "").strip().rstrip("/")
        key = (service_role_key or os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
        if not url or not key:
            raise SupabaseLoaderError(
                "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment."
            )
        if batch_size <= 0:
            raise ValueError("batch_size must be positive")

        self.base_url = url
        self.service_key = key
        self.batch_size = batch_size
        self.max_retries = max_retries
        self.client = httpx.Client(
            base_url=f"{self.base_url}/rest/v1",
            headers={
                "apikey": self.service_key,
                "Authorization": f"Bearer {self.service_key}",
                "Content-Type": "application/json",
            },
            timeout=timeout_seconds,
            transport=transport,
        )

    def close(self) -> None:
        self.client.close()

    def __enter__(self) -> SupabaseRestLoader:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def _request_with_retry(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, str] | None = None,
        json_body: object | None = None,
        extra_headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        last_error: Exception | None = None
        for attempt in range(self.max_retries):
            try:
                response = self.client.request(
                    method,
                    path,
                    params=params,
                    json=json_body,
                    headers=extra_headers,
                )
                if response.status_code in {429, 500, 502, 503, 504} and attempt < self.max_retries - 1:
                    time.sleep(0.5 * (2**attempt))
                    continue
                if response.status_code >= 400:
                    raise SupabaseLoaderError(
                        f"Supabase REST error {response.status_code} on {path}: {response.text[:400]}"
                    )
                return response
            except httpx.RequestError as exc:
                last_error = exc
                if attempt < self.max_retries - 1:
                    time.sleep(0.5 * (2**attempt))
                    continue
                raise SupabaseLoaderError(f"Network error calling {path}: {exc}") from exc

        raise SupabaseLoaderError(f"Failed request to {path}: {last_error}")

    def upsert_foods(self, foods: Sequence[FoodRecord]) -> int:
        if not foods:
            return 0
        total_upserted = 0
        payloads = [food.to_row() for food in foods]
        for batch in chunked(payloads, self.batch_size):
            self._request_with_retry(
                "POST",
                "/foods",
                params={"on_conflict": "source,source_id"},
                json_body=batch,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            total_upserted += len(batch)
        return total_upserted

    def upsert_recipes(self, recipes: Sequence[RecipeRecord]) -> tuple[int, int]:
        if not recipes:
            return 0, 0

        total_recipes = 0
        id_map: dict[tuple[str, str], str] = {}
        recipe_payloads = [recipe.to_row() for recipe in recipes]

        for batch in chunked(recipe_payloads, self.batch_size):
            response = self._request_with_retry(
                "POST",
                "/recipes",
                params={"on_conflict": "source,source_id", "select": "id,source,source_id"},
                json_body=batch,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=representation"},
            )
            rows = response.json()
            for row in rows:
                id_map[(str(row["source"]), str(row["source_id"]))] = str(row["id"])
            total_recipes += len(batch)

        ingredient_payloads: list[dict[str, object]] = []
        for recipe in recipes:
            recipe_id = id_map.get((recipe.source, recipe.source_id))
            if not recipe_id:
                continue
            for ing in recipe.ingredients:
                ingredient_payloads.append(
                    {
                        "recipe_id": recipe_id,
                        "sort_order": ing.sort_order,
                        "name": ing.name,
                        "quantity": ing.quantity,
                        "unit": ing.unit,
                        "grams": ing.grams,
                    }
                )

        total_ingredients = 0
        for batch in chunked(ingredient_payloads, self.batch_size):
            self._request_with_retry(
                "POST",
                "/recipe_ingredients",
                params={"on_conflict": "recipe_id,sort_order"},
                json_body=batch,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            total_ingredients += len(batch)

        return total_recipes, total_ingredients

    def search_foods_by_name(self, query: str, limit: int = 5) -> list[dict[str, object]]:
        response = self._request_with_retry(
            "GET",
            "/foods",
            params={
                "select": "name,source,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,is_outlier",
                "normalized_name": f"ilike.*{query.lower().strip()}*",
                "limit": str(limit),
            },
        )
        data = response.json()
        return list(data) if isinstance(data, list) else []

    def upsert_workout_catalog(self, activities: Sequence[WorkoutCatalogEntry]) -> int:
        if not activities:
            return 0
        total_upserted = 0
        payloads = [entry.to_row() for entry in activities]
        for batch in chunked(payloads, self.batch_size):
            self._request_with_retry(
                "POST",
                "/workout_catalog",
                params={"on_conflict": "name"},
                json_body=batch,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            total_upserted += len(batch)
        return total_upserted
