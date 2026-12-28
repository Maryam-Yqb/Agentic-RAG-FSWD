import { MigrationInterface, QueryRunner } from 'typeorm';

export class StudyTools1700000000007 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      CREATE TABLE IF NOT EXISTS quizzes (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        document_ids JSONB NOT NULL,
        questions JSONB NOT NULL,
        user_answers JSONB,
        score INTEGER,
        total INTEGER NOT NULL,
        completed_at TIMESTAMPTZ(3),
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE INDEX IF NOT EXISTS quizzes_user_id_idx ON quizzes (user_id)`);

    await db.query(`
      CREATE TABLE IF NOT EXISTS document_summaries (
        id SERIAL PRIMARY KEY,
        document_id INTEGER NOT NULL UNIQUE REFERENCES documents (id) ON DELETE CASCADE,
        summary TEXT NOT NULL,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS bookmarks (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        message_id INTEGER REFERENCES messages (id) ON DELETE SET NULL,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        citations TEXT,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE INDEX IF NOT EXISTS bookmarks_user_id_idx ON bookmarks (user_id)`);
  }

  async down(db: QueryRunner) {
    await db.query(`DROP TABLE IF EXISTS bookmarks`);
    await db.query(`DROP TABLE IF EXISTS document_summaries`);
    await db.query(`DROP TABLE IF EXISTS quizzes`);
  }
}
