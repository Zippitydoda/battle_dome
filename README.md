# Battle Dome

Battle Dome is a retro 2D RPG battler built in Python. Play it in your browser with animated 16-bit pixel-art sprite sheets and synthesized 8-bit sound effects, or run the classic terminal edition.

Combat resolution relies on a strategic mix of inherent type advantages (rock-paper-scissors style) and randomly rolled gear bonuses.

## Features

* **7 Unique Warrior Classes:** Each with chunky bold-outline chibi pixel art (`idle`, `attack`, `hit`, `victory`) and specific type advantages.
* **343 Visual Gear Combinations:** Modular true-grid paper-doll sprites (`Class = Head/Hat/Face`, `Armor = Body/Outfit/Legs/Shield`, `Weapon = Held Weapon`) composite all 7 × 7 × 7 combinations live on Canvas—so mismatched rolls like a Knight helmet over a `CENSORED` bar strumming a Lute are visibly drawn and animated!
* **Randomized Gear System:** Warriors roll a random weapon and armor each round. Matching gear yields a high bonus (`+3`), mismatched gear yields `+2`, and "Naked Man" gear yields `+1`.
* **Gear-Driven Animations & SFX:** Live on-sprite gear roll cycling (with `+3 MATCH!` sparkle pop), 100% **weapon-driven** attack poses/VFX/SFX, and **armor-driven** defensive block VFX/SFX (shield clang, arcane ward, shadow afterimages, dazzling sparkles, dust brace, psychic diamond, blinding censor glint).
* **Multi-Phase Combat:**
  * **Stare Down:** Determines initial advantage based on class matchups.
  * **Battle:** Compares the advantaged fighter's attack stat against the defender's defense stat (or total power on a stare-down draw).
* **Holy Grail Mechanic:** On a loss or draw, pick from 10 chunky pixel-art golden chalices to overturn your fate (`1–10` exact match on loss, closest guess on draw).
* **Retro 2D Browser UI:** FastAPI backend + zero-build HTML5 Canvas frontend on a unified `5×` integer pixel grid (`192×88` logical), with a bright arcade colosseum, animated flickering pixel torches, cheering pixel crowd, and Web Audio 8-bit SFX (with Mute toggle).
* **Multi-User Session Isolation:** Each browser tab gets an isolated in-memory server session so concurrent players never collide or see the Holy Grail secret before guessing. Refreshing resets your Win/Draw/Loss record to `0 / 0 / 0`.

## Character Classes

* **Knight:** Beats Bard, Ranger (Weapon: Sword, Armor: Suit of Armor)
* **Ranger:** Beats Rogue, Wizard (Weapon: Bow, Armor: Leather Tunic)
* **Wizard:** Beats Psychic, Knight (Weapon: Magic Wand, Armor: Magic Robes)
* **Bard:** Beats Rogue, Ranger (Weapon: Lute, Armor: Fine Clothes)
* **Rogue:** Beats Psychic, Wizard (Weapon: Dagger, Armor: Hooded Cloak)
* **Psychic:** Beats Bard, Knight (Weapon: Crystal Ball, Armor: Clairvoyant Shawl)
* **Naked Man:** Beats Bard, Knight (Weapon: Empty Handed, Armor: Nudity)

## Project Structure

* `app.py`: FastAPI web server, isolated session store, REST API, and static frontend hosting.
* `battle_dome.py`: Core combat engine (`stare_down`, `battle`, pure `resolve_holy_grail`) and original CLI game.
* `Warrior.py`: `Warrior` class handling random gear assignment and bonus calculations.
* `character_map.py`: `WARRIOR_LOGIC` type advantages and signature gear map.
* `static/`: Zero-build retro 2D browser frontend (`index.html`, `styles.css`, `game.js`, `icons.js`, `sfx.js`, and processed sprite assets in `static/assets/`).
* `scripts/build_chibi_assets.py`: Deterministic true-grid pixel-art compiler that generates the modular chibi layers (`heads_sheet.png`, `armors_back_sheet.png`, `armors_front_sheet.png`, `weapons_sheet.png`), signature portrait sheets, Holy Grail chalices, and bright colosseum backdrop.
* `test_Warrior.py` & `test_api.py`: Pytest suites for combat rules, Holy Grail logic, and FastAPI endpoints.
* `Dockerfile` & `Procfile`: Ready-to-deploy single-service configs (`$PORT`-aware).

## Requirements

* Python 3.10 or higher (uses `match/case` syntax).
* Dependencies in `requirements.txt` (`fastapi`, `uvicorn`, `httpx`, `pytest`).

## Quick Start — Retro 2D Browser Edition

```bash
pip install -r requirements.txt
python app.py
```

Then open **http://localhost:8000** in your browser.

## Classic Terminal Edition

```bash
python battle_dome.py
```

## Running Tests

```bash
pytest -v
```

## Deploying Online

Battle Dome ships with a `$PORT`-aware `Dockerfile` and `Procfile` for one-service hosting (e.g., Render, Railway, Fly.io):

```bash
docker build -t battle-dome .
docker run -p 8000:8000 battle-dome
```

Or via Uvicorn directly:

```bash
uvicorn app:app --host 0.0.0.0 --port ${PORT:-8000}
```
