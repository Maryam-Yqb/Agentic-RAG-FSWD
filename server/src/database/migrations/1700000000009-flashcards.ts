import { MigrationInterface, QueryRunner } from 'typeorm';

export class Flashcards1700000000009 implements MigrationInterface {
  async up(db: QueryRunner) {
    // deleting a document keeps the cards a student has been revising
    await db.query(`
      CREATE TABLE flashcards (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        document_id INTEGER REFERENCES documents (id) ON DELETE SET NULL,
        front TEXT NOT NULL,
        back TEXT NOT NULL,
        ease REAL NOT NULL DEFAULT 2.5,
        interval_days INTEGER NOT NULL DEFAULT 0,
        repetitions INTEGER NOT NULL DEFAULT 0,
        due_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE INDEX flashcards_user_due_idx ON flashcards (user_id, due_at)`);
    await db.query(`
      CREATE TABLE flashcard_reviews (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        flashcard_id INTEGER NOT NULL REFERENCES flashcards (id) ON DELETE CASCADE,
        grade TEXT NOT NULL CHECK (grade IN ('again', 'hard', 'good', 'easy')),
        reviewed_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE INDEX flashcard_reviews_user_idx ON flashcard_reviews (user_id, reviewed_at)`);
    await db.query(`
      CREATE TABLE document_guides (
        document_id INTEGER PRIMARY KEY REFERENCES documents (id) ON DELETE CASCADE,
        guide TEXT NOT NULL,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
  }

  async down(db: QueryRunner) {
    await db.query(`DROP TABLE document_guides`);
    await db.query(`DROP TABLE flashcard_reviews`);
    await db.query(`DROP TABLE flashcards`);
  }
}
