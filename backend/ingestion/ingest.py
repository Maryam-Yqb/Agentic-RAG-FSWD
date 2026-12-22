"""Step 3: ingestion & indexing.
Uses `unstructured` to partition every format (txt/pdf/docx/pptx/images-with-OCR)
into clean text elements, chunks them, embeds with sentence-transformers, stores
vectors in ChromaDB, and builds a parallel BM25 index for hybrid retrieval.

Run after fetch_wikipedia.py and make_multiformat.py.
Requires: `sudo apt-get install tesseract-ocr poppler-utils` for PDF/image OCR.
"""
import pickle
import uuid
from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer
from rank_bm25 import BM25Okapi
from unstructured.partition.auto import partition

MULTIFORMAT_DIR = Path(__file__).parent.parent / "data" / "multiformat"
CHROMA_DIR = Path(__file__).parent.parent / "data" / "chroma_db"
BM25_PATH = Path(__file__).parent.parent / "data" / "bm25_index.pkl"

CHUNK_SIZE = 800     # chars per chunk
CHUNK_OVERLAP = 120

EXT_TO_TYPE = {".txt": "txt", ".pdf": "pdf", ".docx": "docx", ".pptx": "pptx",
               ".jpg": "image", ".jpeg": "image", ".png": "image"}


def chunk_text(text: str) -> list[str]:
    chunks, start = [], 0
    while start < len(text):
        end = start + CHUNK_SIZE
        chunks.append(text[start:end])
        start = end - CHUNK_OVERLAP
    return [c.strip() for c in chunks if len(c.strip()) > 40]


def extract_text(path: Path) -> str:
    elements = partition(filename=str(path))
    return "\n".join(el.text for el in elements if getattr(el, "text", None))


def main():
    embedder = SentenceTransformer("all-MiniLM-L6-v2")
    client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    collection = client.get_or_create_collection("wikipedia_chunks")

    all_chunks = []  # for BM25: list of {id, text, source, doc_type, file_path}
    ids, texts, metadatas = [], [], []

    files = [p for ext in EXT_TO_TYPE for p in (MULTIFORMAT_DIR).rglob(f"*{ext}")]
    print(f"Found {len(files)} source files to ingest.")

    for path in files:
        doc_type = EXT_TO_TYPE[path.suffix.lower()]
        try:
            text = extract_text(path)
        except Exception as e:
            print(f"  skip {path.name}: {e}")
            continue
        if not text.strip():
            continue

        # Store relative path from multiformat dir for file serving
        relative_path = str(path.relative_to(MULTIFORMAT_DIR)).replace("\\", "/")

        for chunk in chunk_text(text):
            chunk_id = str(uuid.uuid4())
            meta = {"source": path.name, "doc_type": doc_type, "file_path": relative_path}
            ids.append(chunk_id)
            texts.append(chunk)
            metadatas.append(meta)
            all_chunks.append({
                "id": chunk_id,
                "text": chunk,
                "source": path.name,
                "doc_type": doc_type,
                "file_path": relative_path
            })

        print(f"ingested: {path.name} ({doc_type})")

    if not texts:
        print("No text extracted — nothing to index.")
        return

    print(f"\nEmbedding {len(texts)} chunks...")
    embeddings = embedder.encode(texts, show_progress_bar=True, batch_size=64).tolist()

    print("Writing to ChromaDB...")
    BATCH = 500
    for i in range(0, len(ids), BATCH):
        collection.add(
            ids=ids[i:i+BATCH],
            embeddings=embeddings[i:i+BATCH],
            documents=texts[i:i+BATCH],
            metadatas=metadatas[i:i+BATCH],
        )

    print("Building BM25 index...")
    tokenized = [c["text"].lower().split() for c in all_chunks]
    bm25 = BM25Okapi(tokenized)
    BM25_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(BM25_PATH, "wb") as f:
        pickle.dump({"bm25": bm25, "chunks": all_chunks}, f)

    print(f"\nDone. {len(texts)} chunks indexed into ChromaDB + BM25 "
          f"from {len(files)} files across {len(EXT_TO_TYPE)} formats.")


if __name__ == "__main__":
    main()
