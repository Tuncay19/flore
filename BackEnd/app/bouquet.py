"""Florist instructions based on the selected flowers and quantities."""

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
        f"{focal['name']} ({focal['quantity']} ədəd) kompozisiyanın əsas gülüdür.",
        f"{shape} siluet {STYLE_TONES.get(style, 'balanslı')} kompozisiya ilə qurulur.",
        f"Qablaşdırma: {wrapping}{f'; ton: {color_tone}' if color_tone else ''}{f'; lent: {ribbon_color}' if ribbon_color else ''}.",
    ]
    if instruction:
        composition_rules.append(f"Son düzəliş qeydi: {instruction}")
    return {
        "focal_flower": focal["name"],
        "composition_rules": composition_rules,
        "visual_direction": (
            f"{style} üslub, {shape.lower()} forma, "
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
    """Apply the requested arrangement changes without changing the selection."""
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
    if next_wrapping != "Lentli":
        next_ribbon = None
    plan = build_plan(items, next_style, shape, next_wrapping, next_tone, next_ribbon, instruction)
    for item in items:
        if item["name"].casefold() in text and "mərkəz" in text:
            plan["focal_flower"] = item["name"]
            plan["composition_rules"][1] = f"{item['name']} ({item['quantity']} ədəd) kompozisiyanın mərkəzində yerləşir."
            break
    if "artır" in text:
        plan["composition_rules"].append("Miqdar dəyişdirilmədən seçilmiş elementlər daha görünən paylanma ilə işlənəcək.")
    return next_style, shape, next_wrapping, next_tone, next_ribbon, plan
