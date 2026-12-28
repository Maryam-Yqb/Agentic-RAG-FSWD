import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountsMedia1700000000013 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      ALTER TABLE users
        ADD COLUMN email TEXT,
        ADD COLUMN email_verified_at TIMESTAMPTZ(3),
        ADD COLUMN google_id TEXT UNIQUE,
        ADD COLUMN has_password BOOLEAN NOT NULL DEFAULT TRUE
    `);
    // only a confirmed address is reserved, so typing someone else's cannot block them
    await db.query(
      `CREATE UNIQUE INDEX users_verified_email_idx ON users (lower(email)) WHERE email_verified_at IS NOT NULL`,
    );
    await db.query(`
      CREATE TABLE auth_tokens (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
        email TEXT NOT NULL,
        expires_at TIMESTAMPTZ(3) NOT NULL
      )
    `);
    await db.query(`
      CREATE TABLE document_mindmaps (
        document_id INTEGER PRIMARY KEY REFERENCES documents (id) ON DELETE CASCADE,
        tree JSONB NOT NULL
      )
    `);
    await db.query(`
      CREATE TABLE document_audio_scripts (
        document_id INTEGER PRIMARY KEY REFERENCES documents (id) ON DELETE CASCADE,
        script TEXT NOT NULL
      )
    `);
  }

  async down(db: QueryRunner) {
    await db.query(`DROP TABLE document_audio_scripts, document_mindmaps, auth_tokens`);
    await db.query(`DROP INDEX users_verified_email_idx`);
    await db.query(
      `ALTER TABLE users DROP COLUMN email, DROP COLUMN email_verified_at, DROP COLUMN google_id, DROP COLUMN has_password`,
    );
  }
}
