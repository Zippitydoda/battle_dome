"""Deterministic true-grid chunky chibi pixel-art asset compiler for Battle Dome.

Generates crisp, bold-outline chibi pixel art matching the reference style
(big round heads, stubby limbs, 1px #231712 outlines, flat bright cel shading,
strict NEAREST-neighbor scaling — zero blur or anti-aliasing).

Outputs:
  static/assets/sprites/heads_sheet.png         (252x144: 7 classes x 4 poses, 36x36)
  static/assets/sprites/armors_back_sheet.png   (252x144: 7 armors  x 4 poses, 36x36)
  static/assets/sprites/armors_front_sheet.png  (252x144: 7 armors  x 4 poses, 36x36)
  static/assets/sprites/weapons_sheet.png       (252x144: 7 weapons x 4 poses, 36x36)
  static/assets/sprites/{slug}_sheet.png        (512x128: pre-composited signature cards)
  static/assets/sprites/grail_sheet.png         (256x128: 2 chunky pixel chalices)
  static/assets/arena_bg.png                    (960x440: 192x88 logical @ 5x bright colosseum)
  static/assets/raw/preview_combos.png          (QA contact sheet of 7 sig + 7 mismatched)
"""

from __future__ import annotations

from pathlib import Path
from typing import Iterable

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "static" / "assets" / "sprites"
RAW_DIR = ROOT / "static" / "assets" / "raw"
ARENA_OUT = ROOT / "static" / "assets" / "arena_bg.png"

GRID = 36
POSES = ("idle", "attack", "hit", "victory")

CLASSES = ("knight", "ranger", "wizard", "bard", "rogue", "psychic", "naked_man")
ARMORS = (
    "Suit of Armor",
    "Leather Tunic",
    "Magic Robes",
    "Fine Clothes",
    "Hooded Cloak",
    "Clairvoyant Shawl",
    "Nudity",
)
WEAPONS = (
    "sword",
    "bow",
    "magic wand",
    "lute",
    "dagger",
    "Crystal Ball",
    "Empty Handed",
)

SIGNATURE_COMBO = {
    "knight": ("Suit of Armor", "sword"),
    "ranger": ("Leather Tunic", "bow"),
    "wizard": ("Magic Robes", "magic wand"),
    "bard": ("Fine Clothes", "lute"),
    "rogue": ("Hooded Cloak", "dagger"),
    "psychic": ("Clairvoyant Shawl", "Crystal Ball"),
    "naked_man": ("Nudity", "Empty Handed"),
}


def hex_rgba(h: str, a: int = 255) -> tuple[int, int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


# Shared Chunky Chibi Arcade Palette
C = {
    "out": hex_rgba("#231712"),       # Warm chocolate-brown outline (reference!)
    "blk": hex_rgba("#111116"),
    "wht": hex_rgba("#ffffff"),
    "cream": hex_rgba("#fff4d6"),
    # Skin
    "skn_hi": hex_rgba("#ffe9c7"),
    "skn": hex_rgba("#ffd39b"),
    "skn_sh": hex_rgba("#e09b63"),
    "blush": hex_rgba("#ff9185"),
    # Emerald (reference knight armor homage!)
    "grn_hi": hex_rgba("#9be85d"),
    "grn": hex_rgba("#73cd4b"),
    "grn_mid": hex_rgba("#469e2f"),
    "grn_dk": hex_rgba("#2a6823"),
    # Steel / Silver
    "stl_hi": hex_rgba("#f0f6fc"),
    "stl": hex_rgba("#cfdbe8"),
    "stl_mid": hex_rgba("#96a6b8"),
    "stl_dk": hex_rgba("#5a697b"),
    # Gold
    "gld_hi": hex_rgba("#fff299"),
    "gld": hex_rgba("#ffd24c"),
    "gld_dk": hex_rgba("#d98a1c"),
    "gld_br": hex_rgba("#9b5812"),
    # Crimson
    "red_hi": hex_rgba("#ff7584"),
    "red": hex_rgba("#e84152"),
    "red_dk": hex_rgba("#a62034"),
    # Royal Blue
    "blu_hi": hex_rgba("#6da4ff"),
    "blu": hex_rgba("#3b78f0"),
    "blu_dk": hex_rgba("#224eb8"),
    # Violet / Psychic
    "pur_hi": hex_rgba("#c98cff"),
    "pur": hex_rgba("#9a52e0"),
    "pur_dk": hex_rgba("#622da8"),
    "mag": hex_rgba("#e052b8"),
    # Cyan / Arcane
    "cyn_hi": hex_rgba("#c9fbff"),
    "cyn": hex_rgba("#5ce8ff"),
    "cyn_dk": hex_rgba("#1fb5d9"),
    # Leather / Wood / Hair
    "brn_hi": hex_rgba("#c8844c"),
    "brn": hex_rgba("#9c5a2b"),
    "brn_dk": hex_rgba("#6b3a19"),
    "hair": hex_rgba("#7a4424"),
    "hair_hi": hex_rgba("#a66335"),
    "hair_dk": hex_rgba("#4c2814"),
    # Rogue Dark Slate
    "slt_hi": hex_rgba("#5c6782"),
    "slt": hex_rgba("#3d4558"),
    "slt_dk": hex_rgba("#252a38"),
    # Moss / Ranger Pants
    "mos": hex_rgba("#557d3b"),
    "mos_dk": hex_rgba("#385426"),
    # Plum / Bard Pants
    "plm": hex_rgba("#7d3857"),
    "plm_dk": hex_rgba("#522138"),
}


class PixelCanvas:
    """Integer-grid RGBA pixel canvas with crisp drawing primitives."""

    def __init__(self, w: int = GRID, h: int = GRID) -> None:
        self.w = w
        self.h = h
        self.buf = np.zeros((h, w, 4), dtype=np.uint8)

    def px(self, x: int, y: int, col: tuple[int, int, int, int] | str) -> None:
        if isinstance(col, str):
            col = C[col]
        ix, iy = int(x), int(y)
        if 0 <= ix < self.w and 0 <= iy < self.h:
            self.buf[iy, ix] = col

    def rect(self, x: int, y: int, w: int, h: int, col: tuple[int, int, int, int] | str) -> None:
        if isinstance(col, str):
            col = C[col]
        x0 = max(0, int(x))
        y0 = max(0, int(y))
        x1 = min(self.w, int(x + w))
        y1 = min(self.h, int(y + h))
        if x1 > x0 and y1 > y0:
            self.buf[y0:y1, x0:x1] = col

    def line(self, x0: int, y0: int, x1: int, y1: int, col: tuple[int, int, int, int] | str) -> None:
        x0, y0, x1, y1 = int(x0), int(y0), int(x1), int(y1)
        dx = abs(x1 - x0)
        dy = -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        while True:
            self.px(x0, y0, col)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def ellipse(self, cx: float, cy: float, rx: float, ry: float, col: tuple[int, int, int, int] | str) -> None:
        if isinstance(col, str):
            col = C[col]
        for y in range(max(0, int(cy - ry - 1)), min(self.h, int(cy + ry + 2))):
            for x in range(max(0, int(cx - rx - 1)), min(self.w, int(cx + rx + 2))):
                if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0:
                    self.buf[y, x] = col

    def rows(self, x0: int, y0: int, pattern: Iterable[str], pal: dict[str, tuple[int, int, int, int] | str]) -> None:
        for dy, line in enumerate(pattern):
            for dx, ch in enumerate(line):
                if ch in pal:
                    self.px(x0 + dx, y0 + dy, pal[ch])

    def outline(self, col: tuple[int, int, int, int] | str | None = None, diagonals: bool = False) -> None:
        """Add a crisp 1px outer border around all opaque pixels (4-neighbor classic pixel art)."""
        if col is None:
            col = C["out"]
        elif isinstance(col, str):
            col = C[col]
        alpha = self.buf[:, :, 3] > 0
        border = np.zeros_like(alpha)
        # 4-connected gives authentic rounded chunky chibi corners (just like the reference!)
        border[1:, :] |= alpha[:-1, :]
        border[:-1, :] |= alpha[1:, :]
        border[:, 1:] |= alpha[:, :-1]
        border[:, :-1] |= alpha[:, 1:]
        if diagonals:
            border[1:, 1:] |= alpha[:-1, :-1]
            border[1:, :-1] |= alpha[:-1, 1:]
            border[:-1, 1:] |= alpha[1:, :-1]
            border[:-1, :-1] |= alpha[1:, 1:]
        border &= ~alpha
        self.buf[border] = col

    def blit(self, other: "PixelCanvas", dx: int = 0, dy: int = 0) -> None:
        src = other.buf
        for y in range(other.h):
            ty = y + dy
            if not (0 <= ty < self.h):
                continue
            for x in range(other.w):
                tx = x + dx
                if not (0 <= tx < self.w):
                    continue
                if src[y, x, 3] > 0:
                    self.buf[ty, tx] = src[y, x]

    def to_image(self) -> Image.Image:
        return Image.fromarray(self.buf, mode="RGBA")


# Pose anchor offsets so all 4 poses feel lively while staying tightly registered
def pose_offsets(pose: str) -> tuple[int, int, int, int]:
    """Returns (head_dx, head_dy, body_dx, body_dy)."""
    if pose == "attack":
        return (1, 0, 1, 0)
    if pose == "hit":
        return (-2, 1, -1, 1)
    if pose == "victory":
        return (0, -1, 0, -1)
    return (0, 0, 0, 0)


# ---------------------------------------------------------------------------
# 1. HEADS (Class = Head / Hat / Face) — 7 classes x 4 poses
# ---------------------------------------------------------------------------

def _draw_chibi_eyes(c: PixelCanvas, x: int, y: int, pose: str, color: str = "out", wide_left_x: int | None = None) -> None:
    """Draw expressive 2-eye chibi face facing right (left eye x, right eye x+4)."""
    ex1, ex2 = x, x + 4
    if pose == "hit":
        # Hilarious wide-eyed shock
        c.rect(ex1, y - 1, 2, 2, "wht")
        c.px(ex1 + 1, y, color)
        c.rect(ex2, y - 1, 2, 2, "wht")
        c.px(ex2 + 1, y, color)
    elif pose == "victory":
        # Happy ^ ^ closed/grinning arcade eyes
        c.px(ex1, y + 1, color)
        c.px(ex1 + 1, y, color)
        c.px(ex2, y + 1, color)
        c.px(ex2 + 1, y, color)
    elif pose == "attack":
        # Determined angled brows
        c.rect(ex1, y, 2, 2, color)
        c.rect(ex2, y, 2, 2, color)
        c.px(ex1, y - 1, color)
        c.px(ex2 + 1, y - 1, color)
    else:
        c.rect(ex1, y, 1, 2, color)
        c.rect(ex2, y, 1, 2, color)


def draw_head(cls: str, pose: str) -> PixelCanvas:
    c = PixelCanvas()
    hdx, hdy, _, _ = pose_offsets(pose)
    # Standard head face center around x=13..22, y=10..17
    ox, oy = 11 + hdx, 8 + hdy

    if cls == "knight":
        # Red plume on top (sways per pose)
        px_shift = -1 if pose == "attack" else (1 if pose == "hit" else 0)
        c.rect(ox + 2 + px_shift, oy - 3, 5, 2, "red")
        c.rect(ox + 1 + px_shift, oy - 2, 3, 2, "red_dk")
        c.rect(ox + 4 + px_shift, oy - 3, 3, 1, "red_hi")
        c.rect(ox + 5 + px_shift, oy - 2, 2, 2, "red")
        # Dome emerald-trimmed steel helmet (direct nod to reference knight!)
        c.rect(ox + 1, oy, 10, 2, "grn")
        c.rect(ox, oy + 1, 12, 6, "grn")
        c.rect(ox + 10, oy + 2, 2, 5, "grn_mid")
        c.rect(ox + 1, oy + 5, 2, 3, "grn_dk")
        c.px(ox + 2, oy + 2, "wht")  # shiny highlight dot!
        c.px(ox + 2, oy + 3, "grn_hi")
        # Steel cross visor + noseguard (reference!)
        c.rect(ox + 6, oy, 2, 7, "stl")
        c.rect(ox + 1, oy + 4, 11, 2, "stl_mid")
        c.rect(ox + 6, oy + 4, 2, 3, "stl_hi")
        c.px(ox + 6, oy + 1, "stl_hi")
        # Warm peach face peeking below visor
        c.rect(ox + 2, oy + 6, 9, 4, "skn")
        c.rect(ox + 2, oy + 9, 9, 1, "skn_sh")
        c.px(ox + 10, oy + 8, "blush")
        # Dark slit & eyes
        c.rect(ox + 2, oy + 6, 9, 2, "skn")
        c.px(ox + 6, oy + 6, "stl_mid")  # noseguard tip
        _draw_chibi_eyes(c, ox + 4, oy + 6, pose)
        if pose == "hit":
            c.rect(ox + 5, oy + 9, 3, 1, "out")
        c.outline()

    elif cls == "ranger":
        # Pointed forest-green hood
        c.rect(ox, oy + 1, 11, 8, "grn_mid")
        c.rect(ox + 1, oy, 9, 2, "grn")
        c.rect(ox + 2, oy - 1, 6, 2, "grn")
        c.rect(ox - 2, oy + 2, 3, 3, "grn_dk")  # hood tail pointing left
        c.px(ox - 3, oy + 3, "grn_dk")
        c.px(ox + 3, oy + 1, "grn_hi")
        c.rect(ox + 1, oy + 7, 1, 2, "grn_dk")
        # Warm peach face opening
        c.rect(ox + 2, oy + 4, 9, 6, "skn")
        c.rect(ox + 2, oy + 9, 9, 1, "skn_sh")
        c.px(ox + 10, oy + 8, "blush")
        # Spiky chestnut hair bangs
        c.rect(ox + 2, oy + 3, 9, 2, "hair")
        c.px(ox + 4, oy + 5, "hair")
        c.px(ox + 8, oy + 5, "hair")
        c.px(ox + 3, oy + 3, "hair_hi")
        _draw_chibi_eyes(c, ox + 4, oy + 6, pose)
        if pose == "victory":
            c.rect(ox + 5, oy + 8, 3, 1, "out")
        elif pose == "hit":
            c.rect(ox + 6, oy + 8, 2, 2, "out")
        c.outline()

    elif cls == "wizard":
        # Tall bent pointed royal-blue hat
        c.rect(ox - 1, oy + 2, 14, 2, "blu")      # wide brim
        c.rect(ox, oy + 3, 12, 1, "blu_dk")
        c.rect(ox + 1, oy - 1, 9, 3, "blu")       # hat mid
        c.rect(ox + 2, oy - 3, 6, 3, "blu")
        c.rect(ox + 1, oy - 5, 5, 3, "blu")
        c.rect(ox - 1, oy - 6, 4, 2, "blu_dk")    # bent tip
        c.rect(ox + 1, oy + 1, 9, 1, "gld")       # gold hat band
        c.px(ox + 4, oy - 2, "gld_hi")            # hat star
        c.px(ox + 7, oy - 1, "gld")
        c.px(ox + 2, oy - 3, "blu_hi")
        # Warm peach face + bushy white eyebrows
        c.rect(ox + 2, oy + 4, 9, 4, "skn")
        c.rect(ox + 3, oy + 4, 3, 1, "wht")
        c.rect(ox + 7, oy + 4, 3, 1, "wht")
        _draw_chibi_eyes(c, ox + 4, oy + 5, pose)
        # Fluffy big pointed white wizard beard (clearly a wizard beard!)
        c.rect(ox + 2, oy + 7, 9, 2, "wht")
        c.rect(ox + 1, oy + 8, 11, 2, "wht")
        c.rect(ox + 2, oy + 10, 9, 2, "stl")
        c.rect(ox + 4, oy + 12, 5, 2, "wht")
        c.rect(ox + 5, oy + 14, 3, 1, "stl")
        c.rect(ox + 3, oy + 7, 2, 1, "stl_hi")
        # Classic wizard mustache arch
        c.rect(ox + 4, oy + 7, 5, 1, "stl")
        c.px(ox + 6, oy + 7, "wht")
        c.outline()

    elif cls == "bard":
        # Jaunty yellow feather sticking up
        c.rect(ox + 1, oy - 4, 2, 5, "gld")
        c.rect(ox, oy - 5, 2, 2, "gld_hi")
        c.px(ox + 2, oy - 3, "gld_dk")
        # Crimson Renaissance cap
        c.rect(ox, oy, 12, 4, "red")
        c.rect(ox + 1, oy - 1, 10, 2, "red")
        c.rect(ox + 1, oy + 3, 10, 1, "gld")
        c.px(ox + 3, oy, "red_hi")
        c.rect(ox + 9, oy + 2, 3, 1, "red_dk")
        # Wavy brown hair + peach face
        c.rect(ox + 1, oy + 4, 2, 5, "hair")
        c.rect(ox + 2, oy + 4, 9, 6, "skn")
        c.rect(ox + 2, oy + 9, 9, 1, "skn_sh")
        c.px(ox + 3, oy + 4, "hair_hi")
        c.px(ox + 4, oy + 4, "hair")
        c.px(ox + 10, oy + 7, "blush")
        c.px(ox + 3, oy + 7, "blush")
        _draw_chibi_eyes(c, ox + 4, oy + 5, pose)
        # Cheerful smile
        if pose == "hit":
            c.rect(ox + 6, oy + 8, 2, 2, "out")
        else:
            c.rect(ox + 5, oy + 8, 3, 1, "out")
            c.px(ox + 6, oy + 8, "wht")
        c.outline()

    elif cls == "rogue":
        # Flowing crimson headband tails pointing left
        tail_y = oy + 4 if pose != "attack" else oy + 3
        c.rect(ox - 3, tail_y, 3, 2, "red")
        c.px(ox - 4, tail_y + 1, "red_dk")
        # Dark charcoal stealth hood
        c.rect(ox, oy, 12, 10, "slt")
        c.rect(ox + 1, oy - 1, 10, 2, "slt")
        c.rect(ox + 1, oy + 1, 3, 2, "slt_hi")
        c.rect(ox + 1, oy + 7, 2, 3, "slt_dk")
        # Exposed strip of eyes
        c.rect(ox + 2, oy + 4, 9, 3, "skn")
        # Crimson forehead band
        c.rect(ox + 1, oy + 3, 10, 1, "red")
        # Dark stealth lower mask
        c.rect(ox + 2, oy + 7, 9, 3, "slt_dk")
        c.rect(ox + 3, oy + 7, 7, 1, "slt")
        _draw_chibi_eyes(c, ox + 4, oy + 5, pose)
        c.outline()

    elif cls == "psychic":
        # Deep violet draped mystic hood
        c.rect(ox, oy, 12, 10, "pur_dk")
        c.rect(ox + 1, oy - 1, 10, 3, "pur")
        c.rect(ox + 1, oy + 1, 2, 7, "pur")
        c.px(ox + 2, oy, "pur_hi")
        # Shadowed inner face with bright glowing cyan eyes & gold circlet
        c.rect(ox + 2, oy + 3, 9, 7, "skn")
        c.rect(ox + 2, oy + 2, 9, 1, "gld")
        c.px(ox + 6, oy + 2, "cyn_hi")  # third-eye gem!
        c.rect(ox + 2, oy + 3, 9, 3, "blk")  # mysterious eye shadow!
        # Glowing cyan eyes
        if pose == "hit":
            c.rect(ox + 4, oy + 4, 2, 2, "cyn_hi")
            c.rect(ox + 8, oy + 4, 2, 2, "cyn_hi")
        elif pose == "victory":
            c.rect(ox + 4, oy + 4, 2, 1, "cyn_hi")
            c.rect(ox + 8, oy + 4, 2, 1, "cyn_hi")
            c.px(ox + 5, oy + 3, "cyn")
            c.px(ox + 9, oy + 3, "cyn")
        else:
            c.rect(ox + 4, oy + 4, 2, 2, "cyn")
            c.rect(ox + 8, oy + 4, 2, 2, "cyn")
            c.px(ox + 5, oy + 4, "cyn_hi")
            c.px(ox + 9, oy + 4, "cyn_hi")
        c.rect(ox + 2, oy + 9, 9, 1, "skn_sh")
        c.outline()

    else:  # naked_man
        # Wild spiky brown chibi hair!
        c.rect(ox + 1, oy - 1, 10, 4, "hair")
        c.rect(ox + 1, oy - 3, 2, 2, "hair")
        c.rect(ox + 4, oy - 4, 2, 3, "hair_hi")
        c.rect(ox + 7, oy - 3, 2, 2, "hair")
        c.rect(ox + 10, oy - 2, 2, 2, "hair")
        c.rect(ox - 1, oy + 1, 2, 3, "hair_dk")
        # Big warm peach face (with clear gap between brows & eyes!)
        c.rect(ox + 1, oy + 3, 11, 7, "skn")
        c.rect(ox + 1, oy + 9, 11, 1, "skn_sh")
        c.px(ox + 10, oy + 7, "blush")
        # Thick goofy dark eyebrows positioned cleanly ABOVE eyes
        brow_y = oy + 3
        c.rect(ox + 3, brow_y, 3, 1, "hair_dk")
        c.rect(ox + 7, brow_y, 3, 1, "hair_dk")
        _draw_chibi_eyes(c, ox + 4, oy + 5, pose)
        # Cheeky giant white grin / shocked open mouth
        if pose == "hit":
            c.rect(ox + 5, oy + 7, 4, 2, "out")
            c.rect(ox + 6, oy + 8, 2, 1, "red")
        else:
            c.rect(ox + 4, oy + 8, 5, 1, "wht")
            c.px(ox + 4, oy + 7, "out")
            c.px(ox + 9, oy + 7, "out")
        c.outline()

    return c


# ---------------------------------------------------------------------------
# 2. ARMORS (Body / Outfit / Legs / Shield / Back Cape) — 7 armors x 4 poses
# ---------------------------------------------------------------------------

def _draw_boots(c: PixelCanvas, bdx: int, bdy: int, pose: str, col: str, col_dk: str) -> None:
    """Stubby chunky chibi boots planted on logical y=32."""
    if pose == "attack":
        # Wide forward lunge stance
        c.rect(11 + bdx, 29 + bdy, 4, 3, col)
        c.rect(11 + bdx, 31 + bdy, 5, 1, col_dk)
        c.rect(19 + bdx, 29 + bdy, 4, 3, col)
        c.rect(19 + bdx, 31 + bdy, 5, 1, col_dk)
    elif pose == "hit":
        # Knocked-back off-balance stance
        c.rect(12 + bdx, 29 + bdy, 3, 3, col)
        c.rect(12 + bdx, 31 + bdy, 4, 1, col_dk)
        c.rect(18 + bdx, 28 + bdy, 3, 3, col)
        c.rect(18 + bdx, 30 + bdy, 4, 1, col_dk)
    elif pose == "victory":
        # Wide triumphant stance
        c.rect(12 + bdx, 29 + bdy, 3, 3, col)
        c.rect(12 + bdx, 31 + bdy, 4, 1, col_dk)
        c.rect(19 + bdx, 29 + bdy, 3, 3, col)
        c.rect(19 + bdx, 31 + bdy, 4, 1, col_dk)
    else:
        # Classic sturdy chibi stance (reference!)
        c.rect(12 + bdx, 29 + bdy, 3, 3, col)
        c.rect(12 + bdx, 31 + bdy, 4, 1, col_dk)
        c.rect(18 + bdx, 29 + bdy, 3, 3, col)
        c.rect(18 + bdx, 31 + bdy, 4, 1, col_dk)


def draw_armor(armor: str, pose: str) -> tuple[PixelCanvas, PixelCanvas]:
    """Return (back_layer, front_layer) for the given armor and pose."""
    back = PixelCanvas()
    front = PixelCanvas()
    _, _, bdx, bdy = pose_offsets(pose)
    bx, by = 12 + bdx, 18 + bdy

    if armor == "Suit of Armor":
        # Back shoulder pauldron & small crimson cape edge
        back.rect(bx - 3, by + 1, 5, 8, "red")
        back.rect(bx - 4, by + 3, 2, 7, "red_dk")
        back.outline()

        # Legs & brown boots (reference knight!)
        front.rect(bx + 1, by + 8, 3, 3, "grn_dk")
        front.rect(bx + 6, by + 8, 3, 3, "grn_dk")
        _draw_boots(front, bdx, bdy, pose, "brn", "brn_dk")
        # Bright emerald-green tunic/armor torso
        front.rect(bx, by, 10, 9, "grn")
        front.rect(bx, by + 1, 2, 7, "grn_mid")
        front.rect(bx + 8, by + 1, 2, 7, "grn_mid")
        front.rect(bx + 2, by + 1, 6, 3, "grn_hi")
        # Brown belt with chunky gold square buckle (reference!)
        front.rect(bx, by + 5, 10, 2, "brn_dk")
        front.rect(bx + 4, by + 4, 3, 4, "gld")
        front.px(bx + 5, by + 5, "brn_dk")
        # Chunky emerald-and-silver kite shield on left side (clear of weapon hand!)
        sx, sy = bx - 6, by + (1 if pose != "attack" else 0)
        front.rect(sx, sy, 7, 6, "stl")
        front.rect(sx + 1, sy + 6, 5, 2, "stl_mid")
        front.rect(sx + 2, sy + 8, 3, 1, "stl_dk")
        front.rect(sx + 1, sy + 1, 5, 5, "grn")
        front.rect(sx + 2, sy + 6, 3, 1, "grn_mid")
        front.px(sx + 2, sy + 2, "wht")  # shiny shield specular dot!
        front.px(sx + 2, sy + 3, "grn_hi")
        front.outline()

    elif armor == "Leather Tunic":
        # Wooden arrow quiver peeking over back shoulder
        back.rect(bx - 3, by - 2, 3, 7, "brn_dk")
        back.px(bx - 4, by - 4, "wht")
        back.px(bx - 2, by - 4, "red")
        back.px(bx - 3, by - 3, "brn_hi")
        back.outline()

        # Moss-green pants + tall brown ranger boots
        front.rect(bx + 1, by + 8, 3, 3, "mos")
        front.rect(bx + 6, by + 8, 3, 3, "mos_dk")
        _draw_boots(front, bdx, bdy, pose, "brn", "brn_dk")
        # Warm strapped leather jerkin
        front.rect(bx, by, 10, 9, "brn")
        front.rect(bx + 1, by + 1, 8, 3, "brn_hi")
        front.rect(bx, by + 5, 10, 2, "brn_dk")
        # Diagonal leather baldric strap + gold buckle
        front.line(bx + 1, by, bx + 8, by + 6, "brn_dk")
        front.rect(bx + 4, by + 4, 2, 2, "gld")
        front.px(bx + 7, by + 7, "gld_dk")  # pouch button
        # Little side belt pouch
        front.rect(bx - 2, by + 5, 3, 3, "brn_hi")
        front.px(bx - 1, by + 6, "gld")
        front.outline()

    elif armor == "Magic Robes":
        # Flowing back robe flare
        back.rect(bx - 2, by + 2, 4, 9, "blu_dk")
        back.outline()

        # Dark curled slippers peeking underneath
        _draw_boots(front, bdx, bdy, pose, "brn_dk", "out")
        # Flowing royal-blue A-line wizard robe!
        front.rect(bx, by, 10, 6, "blu")
        front.rect(bx - 1, by + 5, 12, 6, "blu")
        front.rect(bx - 2, by + 10, 14, 2, "blu_dk")
        # Vertical gold center trim + gold bottom hem + sparkle stars
        front.rect(bx + 4, by, 2, 12, "gld")
        front.rect(bx - 1, by + 10, 12, 1, "gld")
        front.px(bx + 1, by + 7, "gld_hi")
        front.px(bx + 8, by + 4, "cyn_hi")
        front.rect(bx + 1, by + 1, 2, 3, "blu_hi")
        front.outline()

    elif armor == "Fine Clothes":
        # Small jaunty gold-trimmed shoulder cape
        back.rect(bx - 3, by + 1, 4, 6, "red_dk")
        back.outline()

        # Plum trousers & dark buckled boots
        front.rect(bx + 1, by + 8, 3, 3, "plm")
        front.rect(bx + 6, by + 8, 3, 3, "plm_dk")
        _draw_boots(front, bdx, bdy, pose, "brn_dk", "blk")
        # Crimson & gold puffed Renaissance doublet
        front.rect(bx - 1, by, 12, 4, "red")   # puffed shoulders!
        front.rect(bx, by + 3, 10, 6, "red")
        front.rect(bx + 1, by, 8, 1, "wht")    # crisp white ruffled collar
        # Gold vertical doublet stripes & sash
        front.rect(bx + 2, by + 1, 1, 6, "gld")
        front.rect(bx + 7, by + 1, 1, 6, "gld")
        front.rect(bx + 4, by + 2, 2, 5, "gld_hi")
        front.rect(bx, by + 6, 10, 2, "gld_dk")
        front.outline()

    elif armor == "Hooded Cloak":
        # Dramatic sweeping dark charcoal stealth cape behind!
        cape_dx = -1 if pose == "attack" else 0
        back.rect(bx - 4 + cape_dx, by, 6, 9, "slt")
        back.rect(bx - 6 + cape_dx, by + 4, 4, 7, "slt_dk")
        back.rect(bx - 7 + cape_dx, by + 8, 3, 4, "slt_dk")
        back.outline()

        # Stealth trousers & dark boots
        front.rect(bx + 1, by + 8, 3, 3, "slt_dk")
        front.rect(bx + 6, by + 8, 3, 3, "slt_dk")
        _draw_boots(front, bdx, bdy, pose, "slt", "blk")
        # Dark slate tunic with crimson scarf wrapped around neck!
        front.rect(bx, by, 10, 9, "slt")
        front.rect(bx + 1, by + 2, 3, 3, "slt_hi")
        front.rect(bx - 1, by, 12, 2, "red")     # bright crimson scarf!
        front.rect(bx - 2, by + 1, 3, 2, "red_dk")
        front.rect(bx, by + 5, 10, 2, "blk")
        front.rect(bx + 4, by + 5, 2, 2, "stl_mid")
        front.outline()

    elif armor == "Clairvoyant Shawl":
        # Trailing mystic violet scarf ends behind
        back.rect(bx - 4, by + 1, 5, 10, "pur")
        back.rect(bx - 5, by + 5, 2, 6, "pur_dk")
        back.px(bx - 4, by + 11, "gld")
        back.outline()

        _draw_boots(front, bdx, bdy, pose, "pur_dk", "out")
        # Flowing violet & magenta mystic shawl dress
        front.rect(bx - 1, by, 12, 5, "pur")
        front.rect(bx, by + 4, 10, 6, "mag")
        front.rect(bx - 1, by + 9, 12, 2, "pur_dk")
        # Gold tassel border + glowing cyan chest gem
        front.rect(bx + 1, by + 4, 8, 1, "gld")
        front.px(bx + 1, by + 5, "gld")
        front.px(bx + 4, by + 5, "gld")
        front.px(bx + 8, by + 5, "gld")
        front.rect(bx + 4, by + 1, 2, 2, "cyn_hi")
        front.px(bx + 4, by + 1, "wht")
        front.outline()

    else:  # Nudity — SFW chunky bare-chested torso + iconic black CENSORED bar!
        # Bare stubby legs & feet
        front.rect(bx + 1, by + 9, 3, 4, "skn")
        front.rect(bx + 6, by + 9, 3, 4, "skn")
        front.rect(bx + 1, by + 12, 4, 2, "skn_sh")
        front.rect(bx + 6, by + 12, 4, 2, "skn_sh")
        # Cute muscular bare-chested torso
        front.rect(bx, by, 10, 10, "skn")
        front.rect(bx + 1, by + 1, 3, 3, "skn_hi")
        front.rect(bx + 6, by + 1, 3, 3, "skn_hi")
        front.rect(bx, by + 4, 10, 1, "skn_sh")   # pecs line!
        front.px(bx + 5, by + 6, "skn_sh")        # cute belly button
        # Prominent solid black censor bar across waist/hips (JS draws crisp readable text!)
        front.rect(bx - 3, by + 6, 16, 5, "blk")
        front.outline()
        # Subtle white pixel mosaic bars (visible on Champion Select cards; Canvas overlays sharp text!)
        for mx in range(bx - 1, bx + 11, 2):
            front.px(mx, by + 8, "wht")
        front.px(bx + 2, by + 8, "blk")
        front.px(bx + 6, by + 8, "blk")

    return back, front


# ---------------------------------------------------------------------------
# 3. WEAPONS (Held right-hand weapon across 4 poses) — 7 weapons x 4 poses
# ---------------------------------------------------------------------------

def draw_weapon(weapon: str, pose: str) -> PixelCanvas:
    c = PixelCanvas()
    _, _, bdx, bdy = pose_offsets(pose)
    # Right-side hand anchor
    hx, hy = 22 + bdx, 22 + bdy

    if weapon == "sword":
        if pose == "attack":
            # Horizontal sweeping broadsword thrust right with bright glint!
            c.rect(hx - 1, hy - 1, 3, 3, "skn")
            c.rect(hx + 2, hy - 2, 2, 5, "gld")
            c.rect(hx + 4, hy - 1, 9, 3, "stl")
            c.rect(hx + 5, hy - 1, 7, 1, "stl_hi")
            c.px(hx + 13, hy, "wht")
            c.outline()
            # Bright slash gleam pixels outside outline
            c.px(hx + 12, hy - 4, "wht")
            c.px(hx + 13, hy - 3, "gld_hi")
        elif pose == "victory":
            # Raised high overhead triumphantly!
            hx, hy = 23 + bdx, 16 + bdy
            c.rect(hx - 1, hy, 3, 3, "skn")
            c.rect(hx - 2, hy - 2, 5, 2, "gld")
            c.rect(hx - 1, hy - 11, 3, 9, "stl")
            c.rect(hx, hy - 10, 1, 8, "stl_hi")
            c.px(hx, hy - 12, "wht")
            c.outline()
        elif pose == "hit":
            # Tilted down defensively
            c.rect(hx - 1, hy + 1, 3, 2, "skn")
            c.rect(hx + 1, hy + 1, 3, 2, "gld")
            c.line(hx + 3, hy + 2, hx + 8, hy + 6, "stl")
            c.line(hx + 4, hy + 2, hx + 8, hy + 5, "stl_hi")
            c.outline()
        else:
            # Classic diagonal upright broadsword (reference!)
            c.rect(hx - 1, hy, 3, 3, "skn")
            c.rect(hx + 1, hy - 2, 3, 2, "gld")
            c.px(hx, hy - 1, "brn_dk")
            c.line(hx + 3, hy - 2, hx + 9, hy - 8, "stl_hi")
            c.line(hx + 3, hy - 1, hx + 10, hy - 8, "stl")
            c.line(hx + 4, hy - 1, hx + 10, hy - 7, "stl_mid")
            c.px(hx + 10, hy - 8, "wht")
            c.outline()

    elif weapon == "bow":
        if pose == "attack":
            # Drawn taut aiming straight right with glowing arrow tip!
            c.rect(hx - 1, hy - 1, 3, 2, "skn")
            c.line(hx + 3, hy - 6, hx + 5, hy, "brn")
            c.line(hx + 5, hy, hx + 3, hy + 6, "brn")
            c.line(hx + 2, hy - 6, hx + 2, hy + 6, "cream")  # bowstring
            c.rect(hx + 1, hy - 1, 10, 1, "brn_hi")          # arrow shaft
            c.rect(hx + 10, hy - 2, 2, 3, "stl_hi")          # arrowhead
            c.px(hx + 12, hy - 1, "wht")
            c.px(hx, hy - 2, "red")                          # fletching
            c.outline()
        elif pose == "victory":
            hx, hy = 23 + bdx, 15 + bdy
            c.rect(hx - 1, hy, 3, 2, "skn")
            c.line(hx - 3, hy - 5, hx + 4, hy - 5, "brn")
            c.line(hx - 4, hy - 3, hx - 3, hy - 5, "brn_dk")
            c.line(hx + 4, hy - 5, hx + 5, hy - 3, "brn_dk")
            c.line(hx - 3, hy - 3, hx + 4, hy - 3, "cream")
            c.outline()
        else:
            dy = 2 if pose == "hit" else 0
            c.rect(hx - 1, hy + dy, 3, 2, "skn")
            c.line(hx + 2, hy - 6 + dy, hx + 4, hy + dy, "brn")
            c.line(hx + 4, hy + dy, hx + 2, hy + 6 + dy, "brn")
            c.line(hx + 1, hy - 6 + dy, hx + 1, hy + 6 + dy, "cream")
            c.outline()

    elif weapon == "magic wand":
        if pose == "attack":
            c.rect(hx - 1, hy - 1, 3, 3, "skn")
            c.rect(hx + 2, hy - 1, 6, 2, "brn")
            c.rect(hx + 8, hy - 2, 3, 4, "cyn")
            c.px(hx + 9, hy - 1, "wht")
            c.outline()
            # Bright floating arcane flare pixels
            c.px(hx + 12, hy - 4, "cyn_hi")
            c.px(hx + 13, hy, "gld_hi")
            c.px(hx + 11, hy + 4, "cyn")
        elif pose == "victory":
            hx, hy = 23 + bdx, 16 + bdy
            c.rect(hx - 1, hy, 3, 3, "skn")
            c.rect(hx, hy - 7, 2, 7, "brn")
            c.rect(hx - 1, hy - 10, 4, 4, "cyn")
            c.px(hx, hy - 9, "wht")
            c.outline()
            c.px(hx - 3, hy - 10, "gld_hi")
            c.px(hx + 4, hy - 9, "gld_hi")
            c.px(hx, hy - 13, "cyn_hi")
        else:
            dy = 2 if pose == "hit" else 0
            c.rect(hx - 1, hy + dy, 3, 2, "skn")
            c.line(hx + 1, hy + dy, hx + 7, hy - 6 + dy, "brn")
            c.rect(hx + 6, hy - 8 + dy, 3, 3, "cyn")
            c.px(hx + 7, hy - 7 + dy, "wht")
            c.outline()

    elif weapon == "lute":
        if pose == "victory":
            hx, hy = 23 + bdx, 15 + bdy
            c.rect(hx - 1, hy, 3, 2, "skn")
            c.rect(hx - 1, hy - 7, 2, 6, "brn_dk")
            c.rect(hx - 2, hy - 11, 5, 5, "gld_dk")
            c.rect(hx - 1, hy - 10, 3, 3, "brn_hi")
            c.px(hx, hy - 9, "out")
            c.outline()
        else:
            dx = 2 if pose == "attack" else (-1 if pose == "hit" else 0)
            dy = 1 if pose == "hit" else 0
            # Warm pear-shaped lute held across chest/side
            lx, ly = 16 + bdx + dx, 20 + bdy + dy
            c.rect(lx, ly + 1, 6, 5, "gld_dk")
            c.rect(lx + 1, ly + 2, 4, 3, "brn_hi")
            c.px(lx + 2, ly + 3, "out")  # soundhole
            c.line(lx + 5, ly + 1, lx + 10, ly - 3, "brn_dk")
            c.rect(lx + 10, ly - 4, 2, 2, "gld")
            c.rect(lx + 4, ly + 3, 2, 2, "skn")  # strumming hand
            c.outline()
            if pose == "attack":
                # Floating music note!
                c.rect(lx + 11, ly - 9, 1, 4, "gld_hi")
                c.rect(lx + 10, ly - 6, 2, 2, "gld")
                c.px(lx + 12, ly - 9, "gld_hi")

    elif weapon == "dagger":
        if pose == "attack":
            # Crisp double-thrusting forward dagger!
            c.rect(hx - 1, hy - 1, 3, 2, "skn")
            c.rect(hx + 2, hy - 2, 1, 4, "red")
            c.rect(hx + 3, hy - 1, 6, 2, "stl_hi")
            c.px(hx + 9, hy - 1, "wht")
            c.outline()
            c.px(hx + 10, hy - 3, "red_hi")
            c.px(hx + 11, hy + 1, "red_hi")
        elif pose == "victory":
            hx, hy = 23 + bdx, 17 + bdy
            c.rect(hx - 1, hy, 3, 2, "skn")
            c.rect(hx - 1, hy - 2, 4, 2, "red")
            c.rect(hx, hy - 8, 2, 6, "stl_hi")
            c.px(hx, hy - 8, "wht")
            c.outline()
        else:
            dy = 2 if pose == "hit" else 0
            c.rect(hx - 1, hy + dy, 3, 2, "skn")
            c.rect(hx + 2, hy - 1 + dy, 2, 3, "red")
            c.line(hx + 3, hy - 1 + dy, hx + 7, hy - 5 + dy, "stl_hi")
            c.px(hx + 7, hy - 5 + dy, "wht")
            c.outline()

    elif weapon == "Crystal Ball":
        if pose == "victory":
            # Levitating brightly above raised hand!
            hx, hy = 23 + bdx, 16 + bdy
            c.rect(hx - 1, hy, 3, 2, "skn")
            c.ellipse(hx + 0.5, hy - 5, 3.5, 3.5, "pur")
            c.ellipse(hx + 0.5, hy - 5, 2.3, 2.3, "cyn")
            c.px(hx - 1, hy - 7, "wht")
            c.outline()
            c.px(hx + 5, hy - 6, "cyn_hi")
            c.px(hx - 4, hy - 6, "pur_hi")
        else:
            dx = 3 if pose == "attack" else 0
            dy = 1 if pose == "hit" else 0
            c.rect(hx - 1 + dx, hy + 1 + dy, 3, 2, "skn")
            c.ellipse(hx + 2.5 + dx, hy - 2 + dy, 3.5, 3.5, "pur")
            c.ellipse(hx + 2.5 + dx, hy - 2 + dy, 2.2, 2.2, "cyn")
            c.px(hx + 1 + dx, hy - 4 + dy, "wht")
            c.outline()
            if pose == "attack":
                c.px(hx + 7 + dx, hy - 4, "cyn_hi")
                c.px(hx + 7 + dx, hy, "pur_hi")

    else:  # Empty Handed — chunky boxing / brawler fists!
        if pose == "attack":
            # HUGE dramatic haymaker punch punching straight right!
            c.rect(hx - 2, hy - 1, 6, 3, "skn")
            c.rect(hx + 4, hy - 3, 6, 6, "skn_hi")
            c.rect(hx + 5, hy - 2, 5, 4, "skn")
            c.rect(hx + 5, hy + 2, 4, 1, "skn_sh")
            c.px(hx + 9, hy - 1, "skn_sh")
            c.outline()
            # Punch motion lines
            c.px(hx + 11, hy - 2, "gld_hi")
            c.px(hx + 12, hy, "wht")
            c.px(hx + 11, hy + 2, "gld_hi")
        elif pose == "victory":
            # Double-bicep flexed arms raised!
            c.rect(9 + bdx, 17 + bdy, 3, 5, "skn")
            c.rect(8 + bdx, 14 + bdy, 4, 4, "skn_hi")
            c.rect(22 + bdx, 17 + bdy, 3, 5, "skn")
            c.rect(22 + bdx, 14 + bdy, 4, 4, "skn_hi")
            c.outline()
        elif pose == "hit":
            # Arms flailing wildly!
            c.rect(9 + bdx, 19 + bdy, 3, 4, "skn")
            c.rect(22 + bdx, 18 + bdy, 4, 4, "skn")
            c.outline()
        else:
            # Classic boxers-up fists!
            c.rect(hx - 1, hy - 1, 4, 4, "skn_hi")
            c.rect(hx, hy, 3, 3, "skn")
            c.rect(hx, hy + 2, 3, 1, "skn_sh")
            c.outline()

    return c


# ---------------------------------------------------------------------------
# 4. CHUNKY PIXEL HOLY GRAIL (2 frames of 32x32 -> 256x128 @ 4x NEAREST)
# ---------------------------------------------------------------------------

def draw_grail_frame(glowing: bool) -> PixelCanvas:
    c = PixelCanvas(32, 32)
    # Chunky golden goblet body
    c.rect(9, 6, 14, 2, "gld_hi")
    c.rect(8, 7, 16, 4, "gld")
    c.rect(9, 11, 14, 3, "gld")
    c.rect(11, 14, 10, 2, "gld_dk")
    # Rim interior
    c.rect(10, 6, 12, 2, "gld_br" if not glowing else "wht")
    if glowing:
        c.rect(9, 5, 14, 2, "gld_hi")
    # Shading & bright specular dot
    c.rect(9, 8, 2, 5, "gld_hi")
    c.rect(21, 8, 2, 5, "gld_dk")
    c.px(10, 9, "wht")
    # Jeweled stem
    c.rect(14, 16, 4, 8, "gld")
    c.rect(13, 18, 6, 4, "gld")
    c.rect(15, 19, 2, 2, "red")
    c.px(13, 19, "grn")
    c.px(18, 19, "grn")
    # Base
    c.rect(11, 24, 10, 2, "gld")
    c.rect(9, 26, 14, 3, "gld_dk")
    c.rect(10, 26, 12, 1, "gld_hi")
    c.outline()

    if glowing:
        # Radiant pixel sparkles above chalice!
        sparkles = [(6, 4), (25, 5), (16, 1), (4, 12), (27, 13)]
        for sx, sy in sparkles:
            c.px(sx, sy, "wht")
            c.px(sx - 1, sy, "gld_hi")
            c.px(sx + 1, sy, "gld_hi")
            c.px(sx, sy - 1, "gld_hi")
            c.px(sx, sy + 1, "gld_hi")
    return c


# ---------------------------------------------------------------------------
# 5. BRIGHT VIBRANT ARCADE COLOSSEUM (192x88 logical @ 5x = 960x440)
# ---------------------------------------------------------------------------

def build_colosseum_bg() -> Image.Image:
    W, H = 192, 88
    c = PixelCanvas(W, H)

    # Palette tuned for cheerful bright arcade daytime/golden-hour colosseum
    sky_top = hex_rgba("#3b9eff")
    sky_mid = hex_rgba("#6bc4ff")
    sky_low = hex_rgba("#a8e4ff")
    sky_gold = hex_rgba("#ffe08a")

    cloud_hi = hex_rgba("#ffffff")
    cloud_sh = hex_rgba("#d8eeff")

    stone_hi = hex_rgba("#f0d39f")
    stone = hex_rgba("#d8ae72")
    stone_mid = hex_rgba("#b5864c")
    stone_dk = hex_rgba("#80582d")
    arch_bg = hex_rgba("#4c3322")

    sand_hi = hex_rgba("#ffe29b")
    sand = hex_rgba("#f2c86f")
    sand_mid = hex_rgba("#d8a64c")
    sand_line = hex_rgba("#b88433")

    # 1. Cheerful banded arcade sky
    c.rect(0, 0, W, 13, sky_top)
    c.rect(0, 13, W, 11, sky_mid)
    c.rect(0, 24, W, 9, sky_low)
    c.rect(0, 33, W, 8, sky_gold)

    # Dithered horizon transition for authentic retro vibe
    for x in range(0, W, 2):
        c.px(x, 12, sky_mid)
        c.px(x + 1, 23, sky_low)
        c.px(x, 32, sky_gold)

    # Fluffy chunky white pixel clouds
    def draw_cloud(cx: int, cy: int, w: int) -> None:
        c.rect(cx, cy + 2, w, 4, cloud_sh)
        c.rect(cx + 1, cy + 1, w - 2, 4, cloud_hi)
        c.rect(cx + 3, cy - 1, w - 6, 3, cloud_hi)
        # tiny dark shadow underside
        c.rect(cx + 1, cy + 5, w - 2, 1, sky_low)

    draw_cloud(14, 7, 22)
    draw_cloud(58, 5, 28)
    draw_cloud(120, 8, 26)
    draw_cloud(160, 5, 20)

    # Distant cheerful castle spires behind the center arena wall
    def draw_tower(tx: int, top_y: int, tw: int) -> None:
        c.rect(tx, top_y, tw, 44 - top_y, stone_mid)
        c.rect(tx + 1, top_y, 2, 44 - top_y, stone)
        # Roof triangle
        for i in range(4):
            c.rect(tx - 1 + i, top_y - 1 - i, tw + 2 - 2 * i, 1, "red" if i % 2 == 0 else "red_dk")
        c.rect(tx + tw // 2, top_y - 8, 1, 4, "out")
        c.rect(tx + tw // 2 + 1, top_y - 8, 3, 2, "red")

    draw_tower(64, 24, 9)
    draw_tower(122, 22, 10)
    c.rect(72, 30, 52, 12, stone_mid)  # distant castle wall

    # 2. Grand curved stone colosseum wall (higher at sides, dipping in center)
    def wall_top(x: int) -> int:
        dist = abs(x - W / 2) / (W / 2)  # 0 center .. 1 sides
        return int(38 - dist * 14)

    for x in range(W):
        wt = wall_top(x)
        # Crisp top edge
        c.px(x, wt, "out")
        # Battlement merlons
        if (x // 6) % 2 == 0:
            c.rect(x, wt - 2, 1, 2, stone_hi)
            c.px(x, wt - 3, "out")
        # Warm sandstone facade down to spectator tiers
        c.rect(x, wt + 1, 1, max(1, 44 - (wt + 1)), stone)
        c.rect(x, wt + 1, 1, 2, stone_hi)

    # Stone masonry rows & arched upper colosseum colonnade windows
    for by in (30, 34, 38):
        for bx in range(0, W, 12):
            off = 6 if by == 34 else 0
            x_seg = bx + off
            if wall_top(min(W - 1, x_seg + 2)) + 3 < by:
                c.rect(x_seg, by, 10, 1, stone_mid)
                c.px(x_seg, by + 1, stone_mid)
                c.px(x_seg, by + 2, stone_mid)

    # Upper arched sky-windows along the curved amphitheater sides & center
    for ux in range(8, W - 8, 16):
        wt = wall_top(ux + 4)
        win_top = wt + 5
        if win_top + 6 <= 42:
            c.rect(ux, win_top + 1, 8, 6, arch_bg)
            c.rect(ux + 1, win_top, 6, 2, arch_bg)
            c.rect(ux + 2, win_top, 4, 2, sky_low)  # peek of bright blue sky!
            c.rect(ux - 1, win_top + 1, 1, 6, stone_dk)
            c.rect(ux + 8, win_top + 1, 1, 6, stone_dk)
            c.rect(ux + 1, win_top - 1, 6, 1, stone_hi)

    # Vertical stone pilasters flanking the stadium tiers
    for px in (0, 22, 44, 140, 162, 184):
        wt = wall_top(px + 2)
        c.rect(px, wt + 1, 4, 43 - (wt + 1), stone_hi)
        c.rect(px + 3, wt + 1, 1, 43 - (wt + 1), stone_mid)

    # Spectator stand tiers (darker recessed benches where animated crowd sits!)
    c.rect(0, 44, W, 11, stone_dk)
    c.rect(0, 46, W, 1, stone_mid)
    c.rect(0, 50, W, 1, stone_mid)
    c.rect(0, 43, W, 1, "out")
    c.rect(0, 54, W, 1, "out")

    # Lower amphitheater parapet wall + stone masonry
    c.rect(0, 55, W, 12, stone)
    c.rect(0, 55, W, 2, stone_hi)
    c.rect(0, 66, W, 1, "out")
    # Brick seams
    for by in (58, 62):
        for bx in range(0, W, 12):
            off = 6 if by == 62 else 0
            c.rect(bx + off, by, 12, 1, stone_mid)
            c.px(bx + off, by + 1, stone_mid)
            c.px(bx + off, by + 2, stone_mid)

    # Arched stone portals along lower wall
    arch_xs = (14, 46, 88, 130, 162)
    for ax in arch_xs:
        c.rect(ax, 59, 14, 7, arch_bg)
        c.rect(ax + 1, 57, 12, 2, arch_bg)
        c.rect(ax + 3, 56, 8, 1, arch_bg)
        # Iron portcullis bars
        for gx in range(ax + 3, ax + 12, 3):
            c.rect(gx, 57, 1, 9, stone_dk)
        # Crisp dark arch frame
        c.rect(ax - 1, 58, 1, 8, "out")
        c.rect(ax + 14, 58, 1, 8, "out")
        c.rect(ax + 2, 55, 10, 1, "out")

    # Hanging crimson banners with gold crests
    banner_xs = (34, 72, 114, 150)
    for bx in banner_xs:
        c.rect(bx, 55, 7, 8, "red")
        c.rect(bx + 1, 55, 1, 7, "red_hi")
        c.rect(bx + 5, 55, 1, 7, "red_dk")
        c.rect(bx + 1, 63, 5, 1, "red_dk")
        c.rect(bx + 2, 64, 3, 1, "red_dk")
        c.px(bx + 3, 65, "out")
        c.rect(bx + 2, 58, 3, 3, "gld")
        c.px(bx + 3, 59, "gld_hi")
        c.rect(bx - 1, 55, 1, 9, "out")
        c.rect(bx + 7, 55, 1, 9, "out")

    # 6 Stone Torch Brackets (game.js animates pixel flames directly above!)
    # Coordinates exported in TORCH_COORDS below!
    torch_xs = (8, 30, 62, 126, 158, 180)
    for tx in torch_xs:
        c.rect(tx - 1, 52, 5, 4, stone_dk)
        c.rect(tx, 51, 3, 2, stone_hi)
        c.rect(tx, 55, 3, 3, "out")

    # 3. Wide bright sunlit sandy arena floor (clear stage for fighters!)
    c.rect(0, 67, W, 21, sand)
    c.rect(0, 67, W, 3, sand_mid)
    c.rect(0, 70, W, 4, sand_hi)
    # Subtle warm stone paver grid lines near foreground
    for py in (75, 81, 86):
        c.rect(0, py, W, 1, sand_line)
    for row_i, py in enumerate((75, 81)):
        step = 18 if row_i == 0 else 24
        off = 8 if row_i == 1 else 0
        for px in range(off, W, step):
            c.rect(px, py, 1, 6, sand_line)

    # Soft arena spotlight circle center
    c.rect(32, 72, 128, 2, sand_hi)

    img = c.to_image()
    return img.resize((960, 440), Image.Resampling.NEAREST)


# ---------------------------------------------------------------------------
# Build all sheets & preview
# ---------------------------------------------------------------------------

def save_grid_sheet(tiles: list[list[PixelCanvas]], path: Path, tile_w: int = GRID, tile_h: int = GRID) -> None:
    rows = len(tiles)
    cols = len(tiles[0])
    sheet = Image.new("RGBA", (cols * tile_w, rows * tile_h), (0, 0, 0, 0))
    for r in range(rows):
        for col_i in range(cols):
            sheet.paste(tiles[r][col_i].to_image(), (col_i * tile_w, r * tile_h))
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path, "PNG")
    print(f"[OK] {path.relative_to(ROOT)} ({sheet.size[0]}x{sheet.size[1]})")


def composite_paper_doll(cls: str, armor: str, weapon: str, pose: str) -> PixelCanvas:
    out = PixelCanvas(GRID, GRID)
    back, front = draw_armor(armor, pose)
    head = draw_head(cls, pose)
    wpn = draw_weapon(weapon, pose)
    out.blit(back)
    out.blit(front)
    out.blit(head)
    out.blit(wpn)
    return out


def main() -> None:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Modular layer sheets (rows = poses, cols = items)
    head_rows = [[draw_head(cls, pose) for cls in CLASSES] for pose in POSES]
    back_rows = [[draw_armor(armor, pose)[0] for armor in ARMORS] for pose in POSES]
    front_rows = [[draw_armor(armor, pose)[1] for armor in ARMORS] for pose in POSES]
    weapon_rows = [[draw_weapon(wpn, pose) for wpn in WEAPONS] for pose in POSES]

    save_grid_sheet(head_rows, SPRITES_DIR / "heads_sheet.png")
    save_grid_sheet(back_rows, SPRITES_DIR / "armors_back_sheet.png")
    save_grid_sheet(front_rows, SPRITES_DIR / "armors_front_sheet.png")
    save_grid_sheet(weapon_rows, SPRITES_DIR / "weapons_sheet.png")

    # 2. Pre-composited signature class sheets (512x128: 4 frames @ 128x128)
    for cls in CLASSES:
        sig_armor, sig_weapon = SIGNATURE_COMBO[cls]
        sheet = Image.new("RGBA", (512, 128), (0, 0, 0, 0))
        for i, pose in enumerate(POSES):
            comp = composite_paper_doll(cls, sig_armor, sig_weapon, pose).to_image()
            # 3x nearest-neighbor -> 108x108 centered, feet aligned cleanly at y=120
            scaled = comp.resize((108, 108), Image.Resampling.NEAREST)
            sheet.paste(scaled, (i * 128 + 10, 14), scaled)
        out_path = SPRITES_DIR / f"{cls}_sheet.png"
        sheet.save(out_path, "PNG")
        print(f"[OK] {out_path.relative_to(ROOT)} (512x128)")

    # 3. Chunky pixel Holy Grail sheet (256x128: 2 frames @ 128x128)
    grail_sheet = Image.new("RGBA", (256, 128), (0, 0, 0, 0))
    for i, glowing in enumerate((False, True)):
        g = draw_grail_frame(glowing).to_image().resize((128, 128), Image.Resampling.NEAREST)
        grail_sheet.paste(g, (i * 128, 0), g)
    grail_out = SPRITES_DIR / "grail_sheet.png"
    grail_sheet.save(grail_out, "PNG")
    print(f"[OK] {grail_out.relative_to(ROOT)} (256x128)")

    # 4. Bright vibrant arcade colosseum backdrop (960x440)
    arena = build_colosseum_bg()
    arena.save(ARENA_OUT, "PNG")
    print(f"[OK] {ARENA_OUT.relative_to(ROOT)} (960x440)")

    # 5. QA Preview Contact Sheet (7 signature + 7 wild mismatched combos across all 4 poses!)
    mismatched = [
        ("knight", "Nudity", "lute"),
        ("wizard", "Suit of Armor", "bow"),
        ("naked_man", "Suit of Armor", "Crystal Ball"),
        ("rogue", "Fine Clothes", "magic wand"),
        ("bard", "Magic Robes", "dagger"),
        ("psychic", "Leather Tunic", "Empty Handed"),
        ("ranger", "Clairvoyant Shawl", "sword"),
    ]
    preview = Image.new("RGBA", (7 * 148, 2 * 156), (235, 240, 248, 255))
    for col_i, cls in enumerate(CLASSES):
        a, w = SIGNATURE_COMBO[cls]
        comp = composite_paper_doll(cls, a, w, "idle").to_image().resize((144, 144), Image.Resampling.NEAREST)
        preview.paste(comp, (col_i * 148 + 2, 6), comp)
    for col_i, (cls, a, w) in enumerate(mismatched):
        pose = POSES[col_i % 4]
        comp = composite_paper_doll(cls, a, w, pose).to_image().resize((144, 144), Image.Resampling.NEAREST)
        preview.paste(comp, (col_i * 148 + 2, 160), comp)
    prev_out = RAW_DIR / "preview_combos.png"
    preview.save(prev_out, "PNG")
    print(f"[OK] {prev_out.relative_to(ROOT)} ({preview.size[0]}x{preview.size[1]})")


if __name__ == "__main__":
    main()
