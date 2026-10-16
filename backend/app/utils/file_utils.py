"""File text extraction utilities — PDF, DOCX, TXT."""
from __future__ import annotations

import io
import logging
import os
from pathlib import Path
from typing import Tuple

logger = logging.getLogger(__name__)

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".doc"}
MAX_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", "20"))


def validate_upload(filename: str, size_bytes: int) -> Tuple[bool, str]:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return False, f"File type '{ext}' not supported. Allowed: {', '.join(ALLOWED_EXTENSIONS)}"
    if size_bytes > MAX_SIZE_MB * 1024 * 1024:
        return False, f"File exceeds {MAX_SIZE_MB} MB limit."
    return True, ""


def extract_text(filename: str, content: bytes) -> str:
    """Extract plain text from uploaded file content."""
    ext = Path(filename).suffix.lower()
    try:
        if ext == ".txt":
            return content.decode("utf-8", errors="replace")
        elif ext == ".pdf":
            return _extract_pdf(content)
        elif ext in (".docx", ".doc"):
            return _extract_docx(content)
        else:
            return ""
    except Exception as e:
        logger.error("Text extraction failed for %s: %s", filename, e)
        return f"[Extraction failed: {e}]"


def _extract_pdf(content: bytes) -> str:
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(content))
        pages = []
        for i, page in enumerate(reader.pages, start=1):
            text = page.extract_text() or ""
            pages.append(f"[Page {i}]\n{text}")
        return "\n\n".join(pages)
    except ImportError:
        logger.warning("pypdf not installed — cannot extract PDF text")
        return "[PDF extraction unavailable — install pypdf]"


def _extract_docx(content: bytes) -> str:
    try:
        import docx

        doc = docx.Document(io.BytesIO(content))
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        return "\n\n".join(paragraphs)
    except ImportError:
        logger.warning("python-docx not installed — cannot extract DOCX text")
        return "[DOCX extraction unavailable — install python-docx]"
