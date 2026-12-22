"""Quick script to check if ChromaDB and BM25 indexes have data."""
import pickle
import chromadb
from app.config import settings

# Check ChromaDB
print("=" * 50)
print("Checking ChromaDB Vector Database...")
print("=" * 50)
try:
    chroma_client = chromadb.PersistentClient(path=settings.chroma_dir)
    collection = chroma_client.get_or_create_collection("wikipedia_chunks")
    count = collection.count()
    print(f"✓ ChromaDB collection 'wikipedia_chunks' contains: {count} documents")
    
    if count > 0:
        # Show a sample
        sample = collection.peek(limit=1)
        if sample and sample['ids']:
            print(f"  Sample ID: {sample['ids'][0][:50]}...")
            print(f"  Sample source: {sample['metadatas'][0].get('source', 'unknown')}")
    else:
        print("  ⚠️ ChromaDB is EMPTY - no documents indexed!")
except Exception as e:
    print(f"✗ Error checking ChromaDB: {e}")

# Check BM25
print("\n" + "=" * 50)
print("Checking BM25 Keyword Index...")
print("=" * 50)
try:
    with open(settings.bm25_index_path, "rb") as f:
        bm25_data = pickle.load(f)
    chunks = bm25_data.get("chunks", [])
    print(f"✓ BM25 index loaded with: {len(chunks)} chunks")
    
    if len(chunks) > 0:
        print(f"  Sample source: {chunks[0].get('source', 'unknown')}")
    else:
        print("  ⚠️ BM25 index is EMPTY - no documents indexed!")
except FileNotFoundError:
    print(f"✗ BM25 index file not found at: {settings.bm25_index_path}")
except Exception as e:
    print(f"✗ Error loading BM25 index: {e}")

print("\n" + "=" * 50)
print("Summary")
print("=" * 50)
print("If both indexes are empty or missing, you need to run the")
print("document ingestion script to index your documents first.")
print("=" * 50)
