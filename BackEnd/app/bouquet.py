"""Deterministic bouquet planning utilities.

These functions intentionally never add a flower or change a quantity.  A
generative image provider receives the structured plan only after this layer
has normalised it against the Florè catalogue.
"""

from __future__ import annotations

from typing import Any


STYLE_TONES = {
    "Romantik": "yumşaq, qatlı və zərif keçidli",
    "Minimal": "nəfəsli, azsaylı fokuslarla təmiz",
    "Klassik": "balanslı, simmetrik və zamansız",
    "Premium": "bolluq hissi verən, diqqətlə qatlanmış",
    "Modern": "xəttvari, dinamik və aydın siluetli",
    "Pastel": "işıqlı, sakit və incə kontrastlı",
    "Dramatik": "güclü mərkəzli, dərin tonlu və ifadəli",
    "Zərif": "yüngül, təmiz və incə quruluşlu",
}

PROVIDER_FLOWER_NAMES = {
    "Qızılgül": "red garden rose (Qızılgül)",
    "Lalə": "tulip (Lalə)",
    "Pion": "pink peony (Pion)",
    "Eustoma": "white lisianthus (Eustoma)",
    "Qladiolus": "pink gladiolus (Qladiolus)",
    "Zambaq": "pink lily (Zambaq)",
    "Anturium": "anthurium",
    "Gerbera": "gerbera daisy",
    "Iris": "blue iris",
    "Hortensiya": "hydrangea (Hortensiya)",
    "Papatya": "chamomile daisy (Papatya)",
    "Xrizantema": "chrysanthemum",
    "Orxideya": "phalaenopsis orchid (Orxideya)",
    "Ranunkulus": "ranunculus",
    "Gipsofila": "baby's breath / gypsophila (Gipsofila)",
}


def build_plan(
    items: list[dict[str, Any]],
    style: str,
    shape: str,
    wrapping: str,
    color_tone: str | None = None,
    ribbon_color: str | None = None,
    instruction: str | None = None,
) -> dict[str, Any]:
    focal = max(items, key=lambda item: (item["quantity"], item["name"]))
    names = ", ".join(f"{item['quantity']} × {item['name']}" for item in items)
    composition_rules = [
        "Seçilmiş gül növləri və miqdarları dəyişdirilmir.",
        f"{focal['name']} ({focal['quantity']} ədəd) kompozisiyanın vizual fokusudur.",
        f"{shape} siluet {STYLE_TONES.get(style, 'balanslı')} kompozisiya ilə qurulur.",
        f"Qablaşdırma: {wrapping}{f'; ton: {color_tone}' if color_tone else ''}{f'; lent: {ribbon_color}' if ribbon_color else ''}.",
    ]
    if instruction:
        composition_rules.append(f"Son düzəliş qeydi: {instruction}")
    return {
        "focal_flower": focal["name"],
        "composition_rules": composition_rules,
        "visual_direction": (
            f"Floral editorial aesthetic; {style.lower()} üslub, {shape.lower()} forma, "
            f"{wrapping.lower()} ilə. Yalnız bu güllər istifadə edilir: {names}."
        ),
    }


def refine_plan(
    items: list[dict[str, Any]],
    style: str,
    shape: str,
    wrapping: str,
    color_tone: str | None,
    ribbon_color: str | None,
    instruction: str,
) -> tuple[str, str, str, str | None, str | None, dict[str, Any]]:
    """Apply only explicit, safe visual-direction changes from Azerbaijani copy."""
    text = instruction.casefold()
    next_style = style
    for label in STYLE_TONES:
        if label.casefold() in text:
            next_style = label
            break
    next_wrapping = wrapping
    if "qablaşdırmasız" in text:
        next_wrapping = "Qablaşdırmasız"
    elif "premium" in text and ("kağız" in text or "qablaşdır" in text):
        next_wrapping = "Premium mat kağız"
    elif "sadə" in text and ("kağız" in text or "qablaşdır" in text):
        next_wrapping = "Sadə kağız"
    elif "lent" in text:
        next_wrapping = "Lentli"
    next_tone = "Krem" if "krem" in text and ("qablaşdır" in text or "kağız" in text) else color_tone
    next_ribbon = "Tünd bordo" if "bordo" in text and "lent" in text else ribbon_color
    plan = build_plan(items, next_style, shape, next_wrapping, next_tone, next_ribbon, instruction)
    for item in items:
        if item["name"].casefold() in text and "mərkəz" in text:
            plan["focal_flower"] = item["name"]
            plan["composition_rules"][1] = f"{item['name']} ({item['quantity']} ədəd) kompozisiyanın mərkəzi fokusudur."
            break
    if "artır" in text:
        plan["composition_rules"].append("Miqdar dəyişdirilmədən seçilmiş elementlər daha görünən paylanma ilə işlənəcək.")
    return next_style, shape, next_wrapping, next_tone, next_ribbon, plan


def build_preview_prompt(items: list[dict[str, Any]], plan: dict[str, Any], style: str, shape: str, wrapping: str, color_tone: str | None, ribbon_color: str | None) -> str:
    flowers = ", ".join(f"{item['quantity']} stems of {PROVIDER_FLOWER_NAMES.get(item['name'], item['name'])}" for item in items)
    wrapping_note = f" in {color_tone.lower()} tone" if color_tone else ""
    ribbon_note = f", {ribbon_color.lower()} ribbon" if ribbon_color else ""
    return (
        "Premium floral editorial product photograph of a hand-tied bouquet. "
        f"Use exactly these flowers and quantities: {flowers}. Do not add other flower types. "
        f"Style: {style}; shape: {shape}; wrapping: {wrapping}{wrapping_note}{ribbon_note}. "
        f"Composition note: {plan['composition_rules'][1]}. Soft studio daylight, tactile paper, refined Baku florist atelier mood."
    )
