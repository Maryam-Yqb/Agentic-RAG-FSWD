import { MigrationInterface, QueryRunner } from 'typeorm';

/** IF NOT EXISTS lets a database created by the earlier Prisma setup keep its data. */
export class InitialSchema1700000000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`CREATE EXTENSION IF NOT EXISTS vector`);
    await db.query(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT NOT NULL,
      hashed_password TEXT NOT NULL,
      created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users (username)`);

    await db.query(`CREATE TABLE IF NOT EXISTS documents (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      page_count INTEGER NOT NULL,
      created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await db.query(`CREATE INDEX IF NOT EXISTS documents_user_id_idx ON documents (user_id)`);

    await db.query(`CREATE TABLE IF NOT EXISTS chunks (
      id SERIAL PRIMARY KEY,
      document_id INTEGER NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
      page INTEGER NOT NULL,
      content TEXT NOT NULL,
      embedding vector(384) NOT NULL,
      search tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED)`);
    await db.query(`CREATE INDEX IF NOT EXISTS chunks_document_id_idx ON chunks (document_id)`);
    // no approximate vector index: searches are limited to one user's chunks
    await db.query(`CREATE INDEX IF NOT EXISTS chunks_search_idx ON chunks USING GIN (search)`);

    await db.query(`CREATE TABLE IF NOT EXISTS conversations (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT 'New Chat',
      created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await db.query(`CREATE INDEX IF NOT EXISTS conversations_user_id_idx ON conversations (user_id)`);

    await db.query(`CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      citations TEXT,
      created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await db.query(`CREATE INDEX IF NOT EXISTS messages_conversation_id_idx ON messages (conversation_id)`);
  }

  async down(db: QueryRunner) {
    for (const table of ['messages', 'conversations', 'chunks', 'documents', 'users']) {
      await db.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
