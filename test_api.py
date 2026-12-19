"""API and Holy Grail unit tests for Battle Dome web edition."""

from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from Warrior import ALL_TYPES
from app import app, store
from battle_dome import Outcome, resolve_holy_grail

client = TestClient(app)
ROOT = Path(__file__).resolve().parent


# --- Pure Holy Grail Logic Tests ---
def test_resolve_holy_grail_lose_exact_match_wins():
    outcome, msg = resolve_holy_grail(Outcome.LOSE, 7, 7)
    assert outcome == Outcome.WIN
    assert "stole" in msg.lower()


def test_resolve_holy_grail_lose_miss_loses():
    outcome, msg = resolve_holy_grail(Outcome.LOSE, 3, 7)
    assert outcome == Outcome.LOSE
    assert "7" in msg


def test_resolve_holy_grail_draw_closer_wins():
    outcome, _ = resolve_holy_grail(Outcome.DRAW, 6, 7, opponent_guess=2)
    assert outcome == Outcome.WIN


def test_resolve_holy_grail_draw_farther_loses():
    outcome, _ = resolve_holy_grail(Outcome.DRAW, 1, 7, opponent_guess=6)
    assert outcome == Outcome.LOSE


def test_resolve_holy_grail_draw_equal_distance_draws():
    outcome, _ = resolve_holy_grail(Outcome.DRAW, 5, 7, opponent_guess=9)
    assert outcome == Outcome.DRAW


def test_resolve_holy_grail_win_branch_preserved():
    assert resolve_holy_grail(Outcome.WIN, None, 4, opponent_guess=4)[0] == Outcome.LOSE
    assert resolve_holy_grail(Outcome.WIN, None, 4, opponent_guess=9)[0] == Outcome.WIN


def test_resolve_holy_grail_validates_bounds():
    with pytest.raises(ValueError):
        resolve_holy_grail(Outcome.LOSE, 0, 5)
    with pytest.raises(ValueError):
        resolve_holy_grail(Outcome.LOSE, 5, 11)
    with pytest.raises(ValueError):
        resolve_holy_grail(Outcome.DRAW, 5, 5, opponent_guess=12)


# --- Basic Routes & Roster ---
def test_index_and_health():
    res = client.get("/")
    assert res.status_code == 200
    assert "BATTLE DOME" in res.text

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok"}


def test_roster_returns_all_warriors_and_existing_sprites():
    res = client.get("/api/roster")
    assert res.status_code == 200
    warriors = res.json()["warriors"]
    assert len(warriors) == len(ALL_TYPES)
    types = {w["type"] for w in warriors}
    assert types == set(ALL_TYPES)

    for w in warriors:
        sprite_path = ROOT / w["sprite_url"].lstrip("/")
        assert sprite_path.exists(), f"Missing sprite file: {sprite_path}"


# --- Sessions & Isolation ---
def test_sessions_are_isolated():
    s1 = client.post("/api/session").json()
    s2 = client.post("/api/session").json()
    assert s1["session_id"] != s2["session_id"]
    assert s1["record"] == {"win": 0, "draw": 0, "lose": 0}
    assert s2["record"] == {"win": 0, "draw": 0, "lose": 0}


def test_battle_win_updates_record_immediately():
    sid = client.post("/api/session").json()["session_id"]
    with patch("app.battle", return_value=Outcome.WIN):
        res = client.post("/api/battle", json={"session_id": sid, "warrior_type": "knight"})
    assert res.status_code == 200
    data = res.json()
    assert data["needs_holy_grail"] is False
    assert data["final_outcome"] == "win"
    assert data["round_id"] is None
    assert data["record"] == {"win": 1, "draw": 0, "lose": 0}


def test_battle_lose_triggers_grail_without_leaking_secret():
    sid = client.post("/api/session").json()["session_id"]
    with patch("app.battle", return_value=Outcome.LOSE):
        res = client.post("/api/battle", json={"session_id": sid, "warrior_type": "naked man"})
    assert res.status_code == 200
    data = res.json()
    assert data["needs_holy_grail"] is True
    assert data["grail_mode"] == "lose"
    assert data["round_id"]
    assert data["record"] == {"win": 0, "draw": 0, "lose": 0}
    assert "holy_grail" not in data
    assert "opponent_guess" not in data

    # Starting a second battle while grail is pending returns 409
    dup = client.post("/api/battle", json={"session_id": sid, "warrior_type": "knight"})
    assert dup.status_code == 409


def test_battle_validation_errors():
    bad_session = client.post(
        "/api/battle", json={"session_id": "nonexistent", "warrior_type": "knight"}
    )
    assert bad_session.status_code == 404

    sid = client.post("/api/session").json()["session_id"]
    bad_type = client.post(
        "/api/battle", json={"session_id": sid, "warrior_type": "dragon"}
    )
    assert bad_type.status_code == 400


def test_holy_grail_lose_resolution_and_replay_protection():
    sid = client.post("/api/session").json()["session_id"]
    with patch("app.battle", return_value=Outcome.LOSE), patch("app.random.randint", return_value=4):
        b = client.post("/api/battle", json={"session_id": sid, "warrior_type": "wizard"}).json()

    rid = b["round_id"]

    # Out-of-range guess
    assert (
        client.post("/api/holy-grail", json={"session_id": sid, "round_id": rid, "guess": 0}).status_code
        == 400
    )
    assert (
        client.post("/api/holy-grail", json={"session_id": sid, "round_id": rid, "guess": 11}).status_code
        == 400
    )
    # Wrong round_id
    assert (
        client.post("/api/holy-grail", json={"session_id": sid, "round_id": "wrong", "guess": 4}).status_code
        == 409
    )

    # Exact match steals the win
    res = client.post("/api/holy-grail", json={"session_id": sid, "round_id": rid, "guess": 4})
    assert res.status_code == 200
    data = res.json()
    assert data["final_outcome"] == "win"
    assert data["holy_grail"] == 4
    assert data["record"] == {"win": 1, "draw": 0, "lose": 0}

    # Replay rejected
    replay = client.post("/api/holy-grail", json={"session_id": sid, "round_id": rid, "guess": 4})
    assert replay.status_code == 409


def test_holy_grail_draw_resolution():
    sid = client.post("/api/session").json()["session_id"]
    # First randint is holy_grail (8), second is opponent_guess (2)
    with patch("app.battle", return_value=Outcome.DRAW), patch(
        "app.random.randint", side_effect=[8, 2]
    ):
        b = client.post("/api/battle", json={"session_id": sid, "warrior_type": "bard"}).json()

    # User guesses 7 (distance 1 vs opponent distance 6) -> WIN
    res = client.post(
        "/api/holy-grail",
        json={"session_id": sid, "round_id": b["round_id"], "guess": 7},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["final_outcome"] == "win"
    assert data["holy_grail"] == 8
    assert data["opponent_guess"] == 2
    assert data["record"] == {"win": 1, "draw": 0, "lose": 0}


def test_session_store_ttl_expiration():
    s = store.create()
    assert store.get(s.session_id) is not None
    # Simulate expiration
    s.last_active -= 99999
    assert store.get(s.session_id) is None


def test_modular_chibi_pixel_assets_exist_with_expected_dimensions():
    from PIL import Image

    expected = {
        "static/assets/sprites/heads_sheet.png": (252, 144),
        "static/assets/sprites/armors_back_sheet.png": (252, 144),
        "static/assets/sprites/armors_front_sheet.png": (252, 144),
        "static/assets/sprites/weapons_sheet.png": (252, 144),
        "static/assets/sprites/grail_sheet.png": (256, 128),
        "static/assets/arena_bg.png": (960, 440),
    }
    for rel_path, expected_size in expected.items():
        path = ROOT / rel_path
        assert path.exists(), f"Missing asset: {path}"
        with Image.open(path) as img:
            assert img.size == expected_size, f"{rel_path}: got {img.size}, expected {expected_size}"
