CREATE TABLE "documents" (
  "id" SERIAL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "filename" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "page_count" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "documents_user_id_idx" ON "documents"("user_id");

CREATE TABLE "chunks" (
  "id" SERIAL PRIMARY KEY,
  "document_id" INTEGER NOT NULL REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "page" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "embedding" vector(384) NOT NULL,
  "search" tsvector GENERATED ALWAYS AS (to_tsvector('english', "content")) STORED
);
CREATE INDEX "chunks_document_id_idx" ON "chunks"("document_id");
CREATE INDEX "chunks_search_idx" ON "chunks" USING GIN ("search");
-- No approximate vector index: search is filtered to one user's chunks, where
-- an exact scan is fast and never drops matches.
