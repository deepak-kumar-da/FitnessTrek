from __future__ import annotations

import json
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fitnesstrek_etl.supabase_loader import SupabaseRestLoader  # noqa: E402
from fitnesstrek_etl.workout_catalog import (  # noqa: E402
    WORKOUT_CATALOG_ACTIVITIES,
    render_workout_catalog_sql,
)


def test_workout_catalog_has_at_least_80_valid_unique_activities() -> None:
    assert len(WORKOUT_CATALOG_ACTIVITIES) >= 80
    names = [entry.name for entry in WORKOUT_CATALOG_ACTIVITIES]
    assert len(set(names)) == len(names)
    popular_count = sum(1 for entry in WORKOUT_CATALOG_ACTIVITIES if entry.is_popular)
    assert popular_count >= 12
    for entry in WORKOUT_CATALOG_ACTIVITIES:
        assert entry.name.strip() != ""
        assert entry.category.strip() != ""
        assert 0.5 < entry.met <= 25.0


def test_workout_catalog_sql_matches_python_catalog() -> None:
    sql_text = render_workout_catalog_sql()
    assert "on conflict (name) do update" in sql_text
    for entry in WORKOUT_CATALOG_ACTIVITIES:
        assert entry.name.replace("'", "''") in sql_text


def test_upsert_workout_catalog_is_idempotent() -> None:
    captured_requests: list[tuple[str, dict[str, str], list[dict[str, object]]]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content.decode("utf-8"))
        captured_requests.append((request.url.path, dict(request.url.params), payload))
        return httpx.Response(status_code=201)

    with SupabaseRestLoader(
        supabase_url="https://example.supabase.co",
        service_role_key="service-role-key",
        batch_size=50,
        transport=httpx.MockTransport(handler),
    ) as loader:
        first_count = loader.upsert_workout_catalog(WORKOUT_CATALOG_ACTIVITIES)
        second_count = loader.upsert_workout_catalog(WORKOUT_CATALOG_ACTIVITIES)

    assert first_count == len(WORKOUT_CATALOG_ACTIVITIES)
    assert second_count == len(WORKOUT_CATALOG_ACTIVITIES)
    assert all(path == "/rest/v1/workout_catalog" for path, _, _ in captured_requests)
    assert all(params.get("on_conflict") == "name" for _, params, _ in captured_requests)
