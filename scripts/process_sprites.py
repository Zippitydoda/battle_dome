"""Process raw generated pixel-art images into clean transparent sprite sheets.

Usage:
    python scripts/process_sprites.py
"""

from __future__ import annotations

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "static" / "assets" / "raw"
SPRITES_DIR = ROOT / "static" / "assets" / "sprites"
ARENA_OUT = ROOT / "static" / "assets" / "arena_bg.png"

WARRIOR_SLUGS = [
    "knight",
    "ranger",
    "wizard",
    "bard",
    "rogue",
    "psychic",
    "naked_man",
]

TILE_SIZE = 128
INNER_MAX = 116
BOTTOM_PAD = 4


def sample_background_color(rgb: np.ndarray) -> np.ndarray:
    """Estimate background RGB color from the image border pixels (median)."""
    top = rgb[0, :, :]
    bottom = rgb[-1, :, :]
    left = rgb[:, 0, :]
    right = rgb[:, -1, :]
    border = np.concatenate([top, bottom, left, right], axis=0)
    return np.median(border, axis=0).astype(np.float32)


def remove_background_floodfill(
    img: Image.Image,
    tolerance: float = 75.0,
    halo_tolerance: float = 115.0,
) -> Image.Image:
    """Flood-fill remove exterior chroma-key background + mild spill suppression."""
    rgba = np.array(img.convert("RGBA"), dtype=np.uint8)
    rgb = rgba[:, :, :3].astype(np.float32)
    h, w, _ = rgb.shape

    bg = sample_background_color(rgb)
    dist = np.linalg.norm(rgb - bg[None, None, :], axis=2)

    # Also detect strong green-screen or magenta-screen chroma dominance
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    is_green_bg = bg[1] > max(bg[0], bg[2]) + 40
    is_magenta_bg = bg[0] > bg[1] + 40 and bg[2] > bg[1] + 40

    if is_green_bg:
        chroma_match = (g > r + 40) & (g > b + 40) & (g > 110)
    elif is_magenta_bg:
        chroma_match = (r > g + 40) & (b > g + 40) & (r > 110) & (b > 110)
    else:
        chroma_match = np.zeros((h, w), dtype=bool)

    removable = (dist <= tolerance) | chroma_match

    visited = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    # Seed from all 4 borders
    for x in range(w):
        for y in (0, h - 1):
            if removable[y, x] and not visited[y, x]:
                visited[y, x] = True
                queue.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if removable[y, x] and not visited[y, x]:
                visited[y, x] = True
                queue.append((y, x))

    while queue:
        cy, cx = queue.popleft()
        rgba[cy, cx, 3] = 0
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and removable[ny, nx]:
                visited[ny, nx] = True
                queue.append((ny, nx))

    # Remove enclosed pockets of strong chroma key (e.g., gaps between bowstring/legs/cape)
    if is_green_bg:
        interior_key = (dist <= 58.0) | ((g > r + 70) & (g > b + 70) & (g > 150))
    elif is_magenta_bg:
        interior_key = (dist <= 58.0) | ((r > g + 70) & (b > g + 70) & (r > 150) & (b > 150))
    else:
        interior_key = np.zeros((h, w), dtype=bool)
    rgba[interior_key, 3] = 0

    # Gentle spill suppression on 1px opaque border touching transparent pixels
    alpha = rgba[:, :, 3]
    transparent = alpha == 0
    near_trans = np.zeros((h, w), dtype=bool)
    near_trans[1:, :] |= transparent[:-1, :]
    near_trans[:-1, :] |= transparent[1:, :]
    near_trans[:, 1:] |= transparent[:, :-1]
    near_trans[:, :-1] |= transparent[:, 1:]

    edge = (~transparent) & near_trans
    edge_halo = edge & (dist <= halo_tolerance)
    if is_green_bg:
        rgba[edge_halo, 1] = np.minimum(
            rgba[edge_halo, 1],
            np.maximum(rgba[edge_halo, 0], rgba[edge_halo, 2]),
        )
        # Drop ultra-green semi-fringe pixels
        fringe = edge & (g > r + 35) & (g > b + 35) & (g > 120)
        rgba[fringe, 3] = 0
    elif is_magenta_bg:
        avg_g = rgba[edge_halo, 1]
        rgba[edge_halo, 0] = np.minimum(rgba[edge_halo, 0], np.clip(avg_g.astype(np.int32) + 30, 0, 255).astype(np.uint8))
        rgba[edge_halo, 2] = np.minimum(rgba[edge_halo, 2], np.clip(avg_g.astype(np.int32) + 30, 0, 255).astype(np.uint8))
        fringe = edge & (r > g + 35) & (b > g + 35) & (r > 120) & (b > 120)
        rgba[fringe, 3] = 0

    return Image.fromarray(rgba, mode="RGBA")


def find_horizontal_spans(alpha: np.ndarray, expected_count: int) -> list[tuple[int, int]]:
    """Segment an alpha mask horizontally into expected_count non-empty frame spans."""
    col_sums = (alpha > 16).sum(axis=0)
    w = len(col_sums)

    # Filter tiny specks (columns with <= 2 opaque pixels)
    active = col_sums > 2
    spans: list[tuple[int, int]] = []
    in_span = False
    start = 0
    for x, val in enumerate(active):
        if val and not in_span:
            start = x
            in_span = True
        elif not val and in_span:
            spans.append((start, x))
            in_span = False
    if in_span:
        spans.append((start, w))

    # Merge tiny gaps (< 10px) caused by detached sparks/arrows/music notes
    if len(spans) > expected_count:
        merged: list[tuple[int, int]] = [spans[0]]
        for s, e in spans[1:]:
            ps, pe = merged[-1]
            if s - pe < 10:
                merged[-1] = (ps, e)
            else:
                merged.append((s, e))
        spans = merged

    # If still more than expected, drop smallest noise spans or merge closest neighbor
    while len(spans) > expected_count:
        # Compute pixel mass for each span
        masses = [int(col_sums[s:e].sum()) for s, e in spans]
        total_mass = sum(masses) or 1
        min_idx = int(np.argmin(masses))
        if masses[min_idx] < total_mass * 0.03:
            # Tiny floating sparkle or dust speck — attach to nearest neighbor
            s, e = spans.pop(min_idx)
            if min_idx == 0:
                ns, ne = spans[0]
                spans[0] = (s, ne)
            elif min_idx == len(spans):
                ps, pe = spans[-1]
                spans[-1] = (ps, e)
            else:
                prev_dist = s - spans[min_idx - 1][1]
                next_dist = spans[min_idx][0] - e
                if prev_dist <= next_dist:
                    ps, pe = spans[min_idx - 1]
                    spans[min_idx - 1] = (ps, e)
                else:
                    ns, ne = spans[min_idx]
                    spans[min_idx] = (s, ne)
        else:
            # Merge the pair with the smallest gap
            gaps = [spans[i + 1][0] - spans[i][1] for i in range(len(spans) - 1)]
            g_idx = int(np.argmin(gaps))
            spans[g_idx : g_idx + 2] = [(spans[g_idx][0], spans[g_idx + 1][1])]

    # If fewer than expected (two frames touching), split widest spans at local minimum
    while len(spans) < expected_count:
        if not spans:
            step = w // expected_count
            return [(i * step, (i + 1) * step) for i in range(expected_count)]
        widths = [e - s for s, e in spans]
        widest_idx = int(np.argmax(widths))
        s, e = spans[widest_idx]
        mid_lo = s + int((e - s) * 0.25)
        mid_hi = s + int((e - s) * 0.75)
        if mid_hi <= mid_lo:
            split_x = (s + e) // 2
        else:
            local = col_sums[mid_lo:mid_hi]
            split_x = mid_lo + int(np.argmin(local))
        spans[widest_idx : widest_idx + 1] = [(s, split_x), (split_x, e)]

    return spans


def _remove_tiny_specks(frame: Image.Image, min_pixels: int = 18) -> Image.Image:
    """Clear tiny detached opaque pixel islands (like stray chroma specks)."""
    rgba = np.array(frame, dtype=np.uint8)
    alpha = rgba[:, :, 3] > 20
    h, w = alpha.shape
    visited = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if alpha[y, x] and not visited[y, x]:
                comp: list[tuple[int, int]] = []
                q: deque[tuple[int, int]] = deque([(y, x)])
                visited[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and alpha[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                if len(comp) < min_pixels:
                    for cy, cx in comp:
                        rgba[cy, cx, 3] = 0
    return Image.fromarray(rgba, mode="RGBA")


def crop_and_pack_sheet(
    cleaned: Image.Image,
    expected_count: int,
    tile_size: int = TILE_SIZE,
    inner_max: int = INNER_MAX,
    bottom_pad: int = BOTTOM_PAD,
    uniform_scale: bool = True,
    keep_floating_details: bool = False,
) -> Image.Image:
    """Slice frames, trim each tightly, and pack centered/bottom-aligned tiles."""
    alpha = np.array(cleaned.split()[3], dtype=np.uint8)
    spans = find_horizontal_spans(alpha, expected_count)

    trimmed_frames: list[Image.Image | None] = []
    for x0, x1 in spans:
        frame = cleaned.crop((x0, 0, x1, cleaned.height))
        if not keep_floating_details:
            frame = _remove_tiny_specks(frame, min_pixels=18)
        f_alpha = np.array(frame.split()[3], dtype=np.uint8)
        ys, xs = np.where(f_alpha > 20)
        if len(xs) == 0:
            trimmed_frames.append(None)
            continue
        bx0, bx1 = int(xs.min()), int(xs.max()) + 1
        by0, by1 = int(ys.min()), int(ys.max()) + 1
        trimmed_frames.append(frame.crop((bx0, by0, bx1, by1)))

    # Use ONE shared scale across all poses so body proportions never shrink/grow!
    non_empty = [f for f in trimmed_frames if f is not None]
    shared_scale = 1.0
    if uniform_scale and non_empty:
        max_w = max(f.size[0] for f in non_empty)
        max_h = max(f.size[1] for f in non_empty)
        shared_scale = min(inner_max / max(max_w, 1), inner_max / max(max_h, 1))

    sheet = Image.new("RGBA", (tile_size * expected_count, tile_size), (0, 0, 0, 0))
    for i, trimmed in enumerate(trimmed_frames):
        if trimmed is None:
            continue
        tw, th = trimmed.size
        scale = (
            shared_scale
            if uniform_scale
            else min(inner_max / max(tw, 1), inner_max / max(th, 1))
        )
        nw = max(1, int(round(tw * scale)))
        nh = max(1, int(round(th * scale)))
        resized = trimmed.resize((nw, nh), Image.Resampling.LANCZOS)

        px = i * tile_size + (tile_size - nw) // 2
        py = tile_size - bottom_pad - nh
        sheet.paste(resized, (px, py), resized)

    return sheet


def process_sheet(
    raw_path: Path,
    out_path: Path,
    frame_count: int,
    keep_floating_details: bool = False,
) -> None:
    if not raw_path.exists():
        print(f"[SKIP] Missing raw file: {raw_path}")
        return
    img = Image.open(raw_path)
    cleaned = remove_background_floodfill(img)
    sheet = crop_and_pack_sheet(
        cleaned,
        expected_count=frame_count,
        keep_floating_details=keep_floating_details,
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "PNG")
    print(f"[OK] {raw_path.name} ({img.size[0]}x{img.size[1]}) -> {out_path.name} ({sheet.size[0]}x{sheet.size[1]})")


def process_arena_bg(raw_path: Path, out_path: Path, target_size: tuple[int, int] = (960, 440)) -> None:
    if not raw_path.exists():
        print(f"[SKIP] Missing raw arena background: {raw_path}")
        return
    img = Image.open(raw_path).convert("RGB")
    tw, th = target_size
    iw, ih = img.size
    target_ratio = tw / th
    src_ratio = iw / ih

    # Center-crop to match target aspect ratio without stretching
    if src_ratio > target_ratio:
        new_w = int(round(ih * target_ratio))
        left = (iw - new_w) // 2
        img = img.crop((left, 0, left + new_w, ih))
    elif src_ratio < target_ratio:
        new_h = int(round(iw / target_ratio))
        # Bias slightly toward bottom so the sandy fighting floor stays generous
        top = min(ih - new_h, int(round((ih - new_h) * 0.65)))
        img = img.crop((0, top, iw, top + new_h))

    resized = img.resize((tw, th), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    resized.save(out_path, "PNG")
    print(f"[OK] {raw_path.name} ({iw}x{ih}) -> {out_path.name} ({tw}x{th})")


def main() -> None:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    for slug in WARRIOR_SLUGS:
        process_sheet(
            RAW_DIR / f"{slug}_raw.png",
            SPRITES_DIR / f"{slug}_sheet.png",
            frame_count=4,
            keep_floating_details=(slug in {"bard", "wizard", "psychic"}),
        )
    process_sheet(
        RAW_DIR / "grail_raw.png",
        SPRITES_DIR / "grail_sheet.png",
        frame_count=2,
        keep_floating_details=True,
    )
    process_arena_bg(RAW_DIR / "arena_bg.png", ARENA_OUT)


if __name__ == "__main__":
    main()
