"""Step 1: pull articles from Wikipedia's REST API and save them as raw JSON.
No API key needed. Edit TOPICS to control what your knowledge base covers.
"""
import json
import sys
import time
import requests
from pathlib import Path

# Windows' console (cp1252) can't print every Unicode character in Wikipedia
# titles — without this, print() could crash mid-run.
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

RAW_DIR = Path(__file__).parent.parent / "data" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

WIKI_API = "https://en.wikipedia.org/w/api.php"

# Wikipedia's API rejects requests without a descriptive User-Agent (returns 403).
# See: https://meta.wikimedia.org/wiki/User-Agent_policy
HEADERS = {"User-Agent": "AgenticRAGStudentProject/1.0 (contact: student-project@example.com)"}

# Seed topics -> we pull each page plus a handful of pages it links to,
# so you get breadth without having to hand-list hundreds of titles.
TOPICS = [
    "Artificial intelligence", "Machine learning", "Solar System",
    "Photosynthesis", "World War II", "Python (programming language)",
    "Climate change", "Human brain", "Ancient Egypt", "Quantum mechanics",
]
PAGES_PER_TOPIC = 8  # topic itself + N linked pages


def safe_filename(title: str) -> str:
    """Windows forbids \\ / : * ? " < > | in filenames — strip/replace them."""
    import re
    cleaned = re.sub(r'[\\/:*?"<>|]', "_", title)
    return cleaned.strip().rstrip(".")  # trailing dots/spaces also break Windows


def get_page_extract(title: str) -> dict | None:
    # explaintext=1 keeps Wikipedia's "== Section ==" headers as plain-text
    # markers (not stripped) — we rely on that below to build real headed
    # documents instead of one flat paragraph blob.
    params = {
        "action": "query", "format": "json", "prop": "extracts|pageimages",
        "explaintext": 1, "titles": title,
        "piprop": "thumbnail", "pithumbsize": 500,  # thumbnails, not full-res
        # originals are rate-limited hard by Wikimedia; thumbnails aren't
    }
    r = requests.get(WIKI_API, params=params, headers=HEADERS, timeout=20)
    r.raise_for_status()
    pages = r.json().get("query", {}).get("pages", {})
    for page in pages.values():
        if "extract" in page and page["extract"]:
            return {
                "title": page["title"],
                "sections": split_into_sections(page["extract"]),
                "image": page.get("thumbnail", {}).get("source"),
            }
    return None


def split_into_sections(raw_text: str) -> list[dict]:
    """Turns Wikipedia's plaintext extract (which contains lines like
    '== History ==' / '=== Subsection ===') into [{"heading": ..., "body": ...}]
    so downstream files get real headings/sections instead of one blob."""
    import re
    lines = raw_text.split("\n")
    sections: list[dict] = []
    current_heading = "Introduction"
    current_body: list[str] = []
    heading_re = re.compile(r"^(=+)\s*(.+?)\s*=+$")

    for line in lines:
        m = heading_re.match(line.strip())
        if m:
            if current_body and "\n".join(current_body).strip():
                sections.append({"heading": current_heading, "body": "\n".join(current_body).strip()})
            current_heading = m.group(2).strip()
            current_body = []
        else:
            current_body.append(line)

    if current_body and "\n".join(current_body).strip():
        sections.append({"heading": current_heading, "body": "\n".join(current_body).strip()})

    # drop boilerplate trailing sections Wikipedia always adds
    skip = {"See also", "References", "External links", "Further reading", "Notes"}
    return [s for s in sections if s["heading"] not in skip and s["body"]]


def get_links(title: str, limit: int) -> list[str]:
    params = {
        "action": "query", "format": "json", "prop": "links",
        "titles": title, "pllimit": limit, "plnamespace": 0,
    }
    r = requests.get(WIKI_API, params=params, headers=HEADERS, timeout=20)
    r.raise_for_status()
    pages = r.json().get("query", {}).get("pages", {})
    links = []
    for page in pages.values():
        for link in page.get("links", []):
            links.append(link["title"])
    return links


def main():
    seen = set()
    saved = 0
    for topic in TOPICS:
        titles_to_fetch = [topic] + get_links(topic, PAGES_PER_TOPIC - 1)
        for title in titles_to_fetch:
            if title in seen:
                continue
            seen.add(title)
            try:
                article = get_page_extract(title)
            except Exception as e:
                print(f"  skip {title}: {e}")
                continue
            total_len = sum(len(s["body"]) for s in (article["sections"] if article else []))
            if not article or total_len < 400:
                continue
            fname = RAW_DIR / f"{safe_filename(title)}.json"
            fname.write_text(json.dumps(article, ensure_ascii=False, indent=2), encoding="utf-8")
            saved += 1
            print(f"saved: {title}")
            time.sleep(0.2)  # be polite to the API

    print(f"\nDone. {saved} articles saved to {RAW_DIR}")


if __name__ == "__main__":
    main()