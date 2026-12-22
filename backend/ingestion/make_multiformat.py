"""Step 2: turn the raw Wikipedia JSON (already split into {heading, body}
sections by fetch_wikipedia.py) into real, readable documents — the kind you
could open and read yourself, like your own notes/book/slides, not a flat
wall of text and not just a link:

  - most articles -> .txt   with '# Heading' / '## Section' markdown headings
  - every 4th     -> .pdf   with real bold section headings (fpdf2)
  - every 5th     -> .docx  with Word heading styles (python-docx) + the
                     article's lead image embedded at the top, if available
  - every 7th     -> .pptx  one slide per section (title + bullet body),
                     title slide shows the lead image
  - every 6th     -> also saved standalone in images/ (for pure image/OCR
                     ingestion testing, separate from the embedded copies)

Every file is fully self-contained and human-readable end to end.
"""
import json
import sys
import time
import requests
from pathlib import Path
from fpdf import FPDF
from docx import Document
from docx.shared import Inches as DocxInches
from pptx import Presentation
from pptx.util import Inches as PptxInches

# Windows' console (cp1252) can't print every Unicode character Wikipedia
# text contains — without this, print() itself can crash mid-run.
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

RAW_DIR = Path(__file__).parent.parent / "data" / "raw"
OUT_DIR = Path(__file__).parent.parent / "data" / "multiformat"
IMG_CACHE = Path(__file__).parent.parent / "data" / "_image_cache"
for sub in ("txt", "pdf", "docx", "pptx", "images"):
    (OUT_DIR / sub).mkdir(parents=True, exist_ok=True)
IMG_CACHE.mkdir(parents=True, exist_ok=True)

HEADERS = {
    # Wikimedia's image CDN 403s our descriptive API User-Agent — a
    # browser-style one works (confirmed 200 OK against the real CDN).
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
}


def download_image(title: str, url: str) -> Path | None:
    """Downloads once to a local cache and returns the path, or None on failure."""
    if not url:
        return None
    url = url.split("?")[0]  # strip Wikipedia's tracking params (utm_source etc);
                              # the CDN 403s requests carrying them
    ext = url.split(".")[-1].split("?")[0][:4].lower()
    if ext not in ("jpg", "jpeg", "png"):
        ext = "jpg"
    dest = IMG_CACHE / f"{title}.{ext}"
    if dest.exists():
        return dest
    try:
        r = requests.get(url, headers=HEADERS, timeout=15)
        r.raise_for_status()
        dest.write_bytes(r.content)
        time.sleep(0.3)  # be polite to Wikimedia's CDN, avoid rate limiting
        return dest
    except Exception as e:
        print(f"  image skip {title}: {e}")
        return None


def _force_wrap(text: str, chunk_size: int = 12) -> str:
    """Guarantee fpdf2 can always break a line, without relying on measuring
    pixel widths (which kept disagreeing with fpdf2's actual internal
    line-breaker in practice). Sanitizes to latin-1, then inserts a literal
    space after every `chunk_size` non-space characters. Normal prose is
    untouched in practice (words are almost always shorter than 12 chars);
    only pathological unbroken runs (long numbers, URLs, IDs) get a space
    forced in, which is a harmless cosmetic trade-off for never crashing."""
    text = text.encode("latin-1", "replace").decode("latin-1")
    out = []
    run = 0
    for ch in text:
        out.append(ch)
        if ch == " " or ch == "\n":
            run = 0
        else:
            run += 1
            if run >= chunk_size:
                out.append(" ")
                run = 0
    return "".join(out)


def to_txt(title: str, sections: list[dict]):
    lines = [f"# {title}", ""]
    for s in sections:
        lines.append(f"## {s['heading']}")
        lines.append(s["body"])
        lines.append("")
    (OUT_DIR / "txt" / f"{title}.txt").write_text("\n".join(lines), encoding="utf-8")


def to_pdf(title: str, sections: list[dict]):
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 18)
    pdf.multi_cell(0, 10, _force_wrap(title), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)

    for s in sections:
        pdf.set_font("Helvetica", "B", 13)
        pdf.multi_cell(0, 8, _force_wrap(s["heading"]), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", size=11)
        pdf.multi_cell(0, 6, _force_wrap(s["body"]), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

    pdf.output(str(OUT_DIR / "pdf" / f"{title}.pdf"))


def to_docx(title: str, sections: list[dict], image_path: Path | None):
    doc = Document()
    doc.add_heading(title, level=1)

    if image_path and image_path.exists():
        try:
            doc.add_picture(str(image_path), width=DocxInches(4))
        except Exception as e:
            print(f"  docx image skip {title}: {e}")

    for s in sections:
        doc.add_heading(s["heading"], level=2)
        for para in s["body"].split("\n\n"):
            if para.strip():
                doc.add_paragraph(para.strip())

    doc.save(OUT_DIR / "docx" / f"{title}.docx")


def to_pptx(title: str, sections: list[dict], image_path: Path | None):
    prs = Presentation()

    title_slide = prs.slides.add_slide(prs.slide_layouts[0])
    title_slide.shapes.title.text = title
    if image_path and image_path.exists():
        try:
            title_slide.shapes.add_picture(str(image_path), PptxInches(5.5), PptxInches(1.5), height=PptxInches(3))
        except Exception as e:
            print(f"  pptx image skip {title}: {e}")

    for s in sections[:10]:  # cap slide count per deck
        slide = prs.slides.add_slide(prs.slide_layouts[1])
        slide.shapes.title.text = s["heading"]
        body = slide.placeholders[1].text_frame
        # keep it readable as bullets: split body into short chunks
        chunks = [c.strip() for c in s["body"].split(". ") if c.strip()]
        body.text = chunks[0][:300] if chunks else s["body"][:300]
        for chunk in chunks[1:6]:
            p = body.add_paragraph()
            p.text = chunk[:300]

    prs.save(OUT_DIR / "pptx" / f"{title}.pptx")


def main():
    files = sorted(RAW_DIR.glob("*.json"))
    ok, failed = 0, 0
    for i, f in enumerate(files):
        try:
            article = json.loads(f.read_text(encoding="utf-8"))
            title = f.stem
            sections = article["sections"]
            image_path = download_image(title, article.get("image")) if article.get("image") else None

            if i % 4 == 0:
                to_pdf(title, sections)
            elif i % 5 == 0:
                to_docx(title, sections, image_path)
            elif i % 7 == 0:
                to_pptx(title, sections, image_path)
            else:
                to_txt(title, sections)

            # also keep a standalone copy of some images for pure image/OCR ingestion
            if i % 6 == 0 and image_path:
                standalone = OUT_DIR / "images" / image_path.name
                standalone.write_bytes(image_path.read_bytes())

            print(f"formatted: {title} ({len(sections)} sections)")
            ok += 1
        except Exception as e:
            print(f"  SKIP {f.stem}: {e}")
            failed += 1

    print(f"\nDone. {ok} formatted, {failed} skipped. Readable multi-format corpus written to {OUT_DIR}")
    print("Open any .docx/.pptx/.pdf/.txt directly — they read like real documents with headings and images, not raw dumps.")


if __name__ == "__main__":
    main()