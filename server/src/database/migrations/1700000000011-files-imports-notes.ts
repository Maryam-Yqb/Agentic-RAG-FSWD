import { MigrationInterface, QueryRunner } from 'typeorm';

export class FilesImportsNotes1700000000011 implements MigrationInterface {
  async up(db: QueryRunner) {
    // the original upload, kept in the database so it survives a redeploy
    await db.query(`
      CREATE TABLE document_files (
        document_id INTEGER PRIMARY KEY REFERENCES documents (id) ON DELETE CASCADE,
        data BYTEA NOT NULL
      )
    `);
    await db.query(`ALTER TABLE documents ADD COLUMN source_url TEXT`);
    await db.query(`
      CREATE TABLE upload_jobs (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        filename TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'done', 'failed')),
        error TEXT,
        document_id INTEGER REFERENCES documents (id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE INDEX upload_jobs_user_idx ON upload_jobs (user_id, id)`);
    await db.query(`
      CREATE TABLE notes (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        document_id INTEGER REFERENCES documents (id) ON DELETE SET NULL,
        page INTEGER,
        quote TEXT,
        body TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE INDEX notes_user_document_idx ON notes (user_id, document_id)`);
  }

  async down(db: QueryRunner) {
    await db.query(`DROP TABLE notes`);
    await db.query(`DROP TABLE upload_jobs`);
    await db.query(`ALTER TABLE documents DROP COLUMN source_url`);
    await db.query(`DROP TABLE document_files`);
  }
}
