"""FastAPI web server for Battle Dome: Retro 2D Browser Edition."""

from __future__ import annotations

import os
import random
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from Warrior import ALL_TYPES, ARMOR_BONUS, WEAPONS_BONUS, Warrior
from battle_dome import Outcome, battle, resolve_holy_grail, stare_down
from character_map import WARRIOR_LOGIC

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

SESSION_TTL_SECONDS = 7200
MAX_SESSIONS = 5000


def slugify_warrior(warrior_type: str) -> str:
    return warrior_type.strip().lower().replace(" ", "_")


def display_warrior_name(warrior_type: str) -> str:
    return " ".join(part.capitalize() for part in warrior_type.split())


def serialize_warrior(warrior: Warrior) -> dict[str, Any]:
    slug = slugify_warrior(warrior.type)
    return {
        "type": warrior.type,
        "slug": slug,
        "display_name": display_warrior_name(warrior.type),
        "skill": warrior.skill,
        "weapon": warrior.weapon,
        "weapon_bonus": warrior.weapon_bonus,
        "has_weapon_bonus": warrior.has_weapon_bonus,
        "armor": warrior.armor,
        "armor_bonus": warrior.armor_bonus,
        "has_armor_bonus": warrior.has_armor_bonus,
        "total_power": warrior.weapon_bonus + warrior.armor_bonus,
        "sprite_url": f"/static/assets/sprites/{slug}_sheet.png",
    }


@dataclass
class SessionState:
    session_id: str
    record: dict[str, int] = field(
        default_factory=lambda: {"win": 0, "draw": 0, "lose": 0}
    )
    pending_grail: dict[str, Any] | None = None
    last_active: float = field(default_factory=time.time)


class SessionStore:
    """Thread-safe in-memory session store with TTL and oldest-session eviction."""

    def __init__(
        self,
        ttl_seconds: int = SESSION_TTL_SECONDS,
        max_sessions: int = MAX_SESSIONS,
    ) -> None:
        self._lock = threading.Lock()
        self._sessions: dict[str, SessionState] = {}
        self._ttl = ttl_seconds
        self._max_sessions = max_sessions

    def _prune_unlocked(self, now: float) -> None:
        expired = [
            sid
            for sid, state in self._sessions.items()
            if now - state.last_active > self._ttl
        ]
        for sid in expired:
            del self._sessions[sid]

        if len(self._sessions) >= self._max_sessions:
            # Evict oldest sessions to stay bounded
            overflow = len(self._sessions) - self._max_sessions + 1
            oldest = sorted(
                self._sessions.items(), key=lambda item: item[1].last_active
            )[:overflow]
            for sid, _ in oldest:
                del self._sessions[sid]

    def create(self) -> SessionState:
        with self._lock:
            now = time.time()
            self._prune_unlocked(now)
            sid = uuid4().hex
            state = SessionState(session_id=sid, last_active=now)
            self._sessions[sid] = state
            return state

    def get(self, session_id: str) -> SessionState | None:
        with self._lock:
            now = time.time()
            state = self._sessions.get(session_id)
            if state is None:
                return None
            if now - state.last_active > self._ttl:
                del self._sessions[session_id]
                return None
            state.last_active = now
            return state

    @property
    def lock(self) -> threading.Lock:
        return self._lock


class BattleRequest(BaseModel):
    session_id: str
    warrior_type: str


class HolyGrailRequest(BaseModel):
    session_id: str
    round_id: str
    guess: int


app = FastAPI(title="Battle Dome", version="1.0.0")
store = SessionStore()

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def _build_stare_down_summary(
    user: Warrior, opponent: Warrior, outcome: Outcome
) -> str:
    u_name = display_warrior_name(user.type)
    o_name = display_warrior_name(opponent.type)
    if outcome == Outcome.WIN:
        return f"TYPE ADVANTAGE! {u_name} dominates {o_name} in the stare down!"
    if outcome == Outcome.LOSE:
        return f"TYPE DISADVANTAGE! {o_name} intimidates {u_name}!"
    return f"EVEN MATCH! {u_name} and {o_name} glare to a stalemate!"


def _build_battle_details(
    user: Warrior, opponent: Warrior, sd_outcome: Outcome, bt_outcome: Outcome
) -> dict[str, Any]:
    u_name = display_warrior_name(user.type)
    o_name = display_warrior_name(opponent.type)

    if sd_outcome == Outcome.WIN:
        mode = "user_attack"
        u_label, u_val = "WEAPON", user.weapon_bonus
        o_label, o_val = "ARMOR", opponent.armor_bonus
        if bt_outcome == Outcome.WIN:
            summary = f"{u_name}'s {user.weapon} ({u_val}) pierces {o_name}'s {opponent.armor} ({o_val})!"
        elif bt_outcome == Outcome.LOSE:
            summary = f"{o_name}'s {opponent.armor} ({o_val}) deflects {u_name}'s {user.weapon} ({u_val})!"
        else:
            summary = f"{u_name}'s {user.weapon} ({u_val}) clashes evenly with {o_name}'s {opponent.armor} ({o_val})!"
    elif sd_outcome == Outcome.LOSE:
        mode = "opponent_attack"
        u_label, u_val = "ARMOR", user.armor_bonus
        o_label, o_val = "WEAPON", opponent.weapon_bonus
        if bt_outcome == Outcome.LOSE:
            summary = f"{o_name}'s {opponent.weapon} ({o_val}) crushes {u_name}'s {user.armor} ({u_val})!"
        elif bt_outcome == Outcome.WIN:
            summary = f"{u_name}'s {user.armor} ({u_val}) blocks {o_name}'s {opponent.weapon} ({o_val})!"
        else:
            summary = f"{o_name}'s {opponent.weapon} ({o_val}) deadlocks against {u_name}'s {user.armor} ({u_val})!"
    else:
        mode = "total_power"
        u_val = user.weapon_bonus + user.armor_bonus
        o_val = opponent.weapon_bonus + opponent.armor_bonus
        u_label, o_label = "POWER", "POWER"
        if bt_outcome == Outcome.WIN:
            summary = f"{u_name}'s total power ({u_val}) overwhelms {o_name} ({o_val})!"
        elif bt_outcome == Outcome.LOSE:
            summary = f"{o_name}'s total power ({o_val}) overwhelms {u_name} ({u_val})!"
        else:
            summary = f"DEADLOCK! Both warriors collide at equal power ({u_val} vs {o_val})!"

    return {
        "outcome": bt_outcome.value,
        "mode": mode,
        "user_stat_label": u_label,
        "user_stat_value": u_val,
        "opponent_stat_label": o_label,
        "opponent_stat_value": o_val,
        "summary": summary,
    }


@app.get("/")
def serve_index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/roster")
def get_roster() -> dict[str, list[dict[str, Any]]]:
    warriors = []
    for warrior_type, details in WARRIOR_LOGIC.items():
        slug = slugify_warrior(warrior_type)
        warriors.append(
            {
                "type": warrior_type,
                "slug": slug,
                "display_name": display_warrior_name(warrior_type),
                "beats": [display_warrior_name(t) for t in details["type_advantage"]],
                "beats_raw": list(details["type_advantage"]),
                "signature_weapon": WEAPONS_BONUS[warrior_type],
                "signature_armor": ARMOR_BONUS[warrior_type],
                "skill": details["skill_bonus"],
                "sprite_url": f"/static/assets/sprites/{slug}_sheet.png",
            }
        )
    return {"warriors": warriors}


@app.post("/api/session")
def create_session() -> dict[str, Any]:
    state = store.create()
    return {"session_id": state.session_id, "record": dict(state.record)}


@app.post("/api/battle")
def start_battle(payload: BattleRequest) -> dict[str, Any]:
    state = store.get(payload.session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found or expired.")

    warrior_type = payload.warrior_type.strip().lower()
    if warrior_type not in ALL_TYPES:
        raise HTTPException(
            status_code=400, detail=f"Invalid warrior type: {payload.warrior_type}"
        )

    with store.lock:
        if state.pending_grail is not None:
            raise HTTPException(
                status_code=409,
                detail="Resolve the active Holy Grail round before starting a new battle.",
            )

        user = Warrior(warrior_type)
        opponent = Warrior(random.choice(ALL_TYPES))

        sd_outcome = stare_down(user, opponent)
        bt_outcome = battle(user, opponent, sd_outcome)

        stare_down_info = {
            "outcome": sd_outcome.value,
            "summary": _build_stare_down_summary(user, opponent, sd_outcome),
        }
        battle_info = _build_battle_details(user, opponent, sd_outcome, bt_outcome)

        if bt_outcome == Outcome.WIN:
            state.record[Outcome.WIN.value] += 1
            return {
                "user": serialize_warrior(user),
                "opponent": serialize_warrior(opponent),
                "stare_down": stare_down_info,
                "battle": battle_info,
                "needs_holy_grail": False,
                "grail_mode": None,
                "round_id": None,
                "final_outcome": Outcome.WIN.value,
                "record": dict(state.record),
            }

        round_id = uuid4().hex
        holy_grail = random.randint(1, 10)
        opponent_guess = (
            random.randint(1, 10) if bt_outcome == Outcome.DRAW else None
        )
        state.pending_grail = {
            "round_id": round_id,
            "battle_outcome": bt_outcome,
            "holy_grail": holy_grail,
            "opponent_guess": opponent_guess,
        }

        return {
            "user": serialize_warrior(user),
            "opponent": serialize_warrior(opponent),
            "stare_down": stare_down_info,
            "battle": battle_info,
            "needs_holy_grail": True,
            "grail_mode": bt_outcome.value,
            "round_id": round_id,
            "final_outcome": None,
            "record": dict(state.record),
        }


@app.post("/api/holy-grail")
def submit_holy_grail(payload: HolyGrailRequest) -> dict[str, Any]:
    state = store.get(payload.session_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Session not found or expired.")

    if not (1 <= payload.guess <= 10):
        raise HTTPException(
            status_code=400, detail="Guess must be an integer between 1 and 10."
        )

    with store.lock:
        pending = state.pending_grail
        if pending is None:
            raise HTTPException(
                status_code=409, detail="No active Holy Grail round for this session."
            )
        if pending["round_id"] != payload.round_id:
            raise HTTPException(
                status_code=409, detail="Round ID does not match active Holy Grail round."
            )

        final_outcome, message = resolve_holy_grail(
            pending["battle_outcome"],
            payload.guess,
            pending["holy_grail"],
            pending["opponent_guess"],
        )
        holy_grail_number = pending["holy_grail"]
        opponent_guess = pending["opponent_guess"]
        state.pending_grail = None
        state.record[final_outcome.value] += 1

        return {
            "final_outcome": final_outcome.value,
            "holy_grail": holy_grail_number,
            "user_guess": payload.guess,
            "opponent_guess": opponent_guess,
            "message": message,
            "record": dict(state.record),
        }


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("app:app", host="0.0.0.0", port=port)
