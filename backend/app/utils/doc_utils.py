"""Utilities for converting AI-generated section data to TipTap JSON format
and for extracting plain text from TipTap documents.
"""
from __future__ import annotations

import re
from typing import Any, Dict, List, Optional


def sections_to_tiptap(sections: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Convert AI-generated section list to TipTap document JSON."""
    content_nodes: List[Dict[str, Any]] = []

    for section in sections:
        heading_text = section.get("heading") or section.get("title", "")
        body = section.get("content", "")
        level = section.get("level", 1)

        if heading_text:
            content_nodes.append(
                {
                    "type": "heading",
                    "attrs": {"level": min(max(level, 1), 6)},
                    "content": [{"type": "text", "text": heading_text}],
                }
            )

        if body:
            # Split body into paragraphs
            paragraphs = [p.strip() for p in body.split("\n\n") if p.strip()]
            for para in paragraphs:
                content_nodes.append(
                    {
                        "type": "paragraph",
                        "content": [{"type": "text", "text": para}],
                    }
                )

    return {"type": "doc", "content": content_nodes}


def tiptap_to_text(doc: Optional[Dict[str, Any]]) -> str:
    """Recursively extract plain text from TipTap JSON."""
    if not doc:
        return ""
    return _extract_text(doc).strip()


def _extract_text(node: Dict[str, Any]) -> str:
    text_parts: List[str] = []
    node_type = node.get("type", "")

    if node_type == "text":
        return node.get("text", "")

    children = node.get("content", [])
    child_text = "".join(_extract_text(c) for c in children)

    if node_type in ("heading",):
        text_parts.append(f"\n\n{child_text}\n")
    elif node_type in ("paragraph",):
        text_parts.append(f"{child_text}\n")
    elif node_type in ("bulletList", "orderedList"):
        text_parts.append(child_text)
    elif node_type == "listItem":
        text_parts.append(f"• {child_text}\n")
    elif node_type in ("hardBreak",):
        text_parts.append("\n")
    else:
        text_parts.append(child_text)

    return "".join(text_parts)


def bump_version(current: str) -> str:
    """Increment a version string: '1.2' → '1.3'."""
    parts = current.split(".")
    try:
        major, minor = int(parts[0]), int(parts[1]) if len(parts) > 1 else 0
        return f"{major}.{minor + 1}"
    except (ValueError, IndexError):
        return "1.1"
