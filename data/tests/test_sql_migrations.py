from __future__ import annotations

import re
from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / 'supabase' / 'migrations'

FUNCTION_RE = re.compile(
    r'create\s+or\s+replace\s+function\s+public\.([a-zA-Z0-9_]+)\s*'
    r'\([^)]*\)\s*returns\s+([\s\S]*?)\s+as\s+\$\$([\s\S]*?)\$\$\s*;',
    re.IGNORECASE,
)
RETURNS_TABLE_RE = re.compile(r'table\s*\(([\s\S]*?)\)', re.IGNORECASE)


def _latest_functions() -> dict[str, tuple[str, list[str], str]]:
    latest: dict[str, tuple[str, list[str], str]] = {}
    for path in sorted(MIGRATIONS_DIR.glob('*.sql')):
        sql = path.read_text(encoding='utf-8')
        for name, returns_header, body in FUNCTION_RE.findall(sql):
            return_cols: list[str] = []
            table_match = RETURNS_TABLE_RE.search(returns_header)
            if table_match:
                for line in table_match.group(1).split(','):
                    parts = line.strip().split()
                    if parts:
                        return_cols.append(parts[0].lower())
            latest[name.lower()] = (path.name, return_cols, body)
    return latest


def _strip_comments_and_strings(sql: str) -> str:
    no_comments = re.sub(r'--.*$', '', sql, flags=re.MULTILINE)
    return re.sub(r"'[^']*'", "''", no_comments)


def test_historical_migration_untouched_and_progress_rpcs_recreated() -> None:
    files = sorted(p.name for p in MIGRATIONS_DIR.glob('*.sql'))
    assert '202612030007_progress_and_account.sql' in files
    assert '202612030009_fix_progress_rpc_ambiguity.sql' in files

    latest = _latest_functions()
    assert sorted(latest) == [
        'delete_my_data',
        'get_progress_overview',
        'get_progress_series',
        'set_updated_at',
    ]
    assert latest['get_progress_series'][0] == '202612030009_fix_progress_rpc_ambiguity.sql'
    assert latest['get_progress_overview'][0] == '202612030009_fix_progress_rpc_ambiguity.sql'


def test_all_returns_table_functions_guard_against_42702_ambiguity() -> None:
    latest = _latest_functions()
    for fn_name, (filename, return_cols, body) in latest.items():
        if not return_cols:
            continue

        assert re.search(r'#variable_conflict\s+use_column', body, re.IGNORECASE), (
            f'{fn_name} in {filename} must declare #variable_conflict use_column'
        )

        cleaned = _strip_comments_and_strings(body)
        for col in return_cols:
            without_output_alias = re.sub(
                rf'\bas\s+{re.escape(col)}\b',
                'as __output_alias__',
                cleaned,
                flags=re.IGNORECASE,
            )
            unqualified_hits = re.findall(
                rf'(?<!\.)\b{re.escape(col)}\b',
                without_output_alias,
                flags=re.IGNORECASE,
            )
            assert not unqualified_hits, (
                f'{fn_name} in {filename} has unqualified reference(s) to '
                f'RETURNS TABLE column {col!r}: {unqualified_hits}'
            )


def test_progress_rpc_output_contracts_and_grants_preserved() -> None:
    latest = _latest_functions()
    assert latest['get_progress_series'][1] == [
        'bucket_date',
        'label',
        'avg_weight_kg',
        'eaten_kcal',
        'carbs_kcal',
        'protein_kcal',
        'fat_kcal',
        'burned_kcal',
        'steps',
        'water_ml',
    ]
    assert latest['get_progress_overview'][1] == [
        'latest_weight_kg',
        'current_streak_days',
        'longest_streak_days',
        'total_logged_days',
    ]

    sql_0009 = (MIGRATIONS_DIR / '202612030009_fix_progress_rpc_ambiguity.sql').read_text(
        encoding='utf-8'
    )
    assert re.search(
        r'grant\s+execute\s+on\s+function\s+public\.get_progress_series\s*\(\s*text\s*,\s*date\s*\)\s+to\s+authenticated\s*;',
        sql_0009,
        re.IGNORECASE,
    )
    assert re.search(
        r'grant\s+execute\s+on\s+function\s+public\.get_progress_overview\s*\(\s*date\s*\)\s+to\s+authenticated\s*;',
        sql_0009,
        re.IGNORECASE,
    )
