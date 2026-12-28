import { MigrationInterface, QueryRunner } from 'typeorm';

export class SettingsAndSession1700000000005 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0`);
    await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_key ON users (LOWER(username))`);

    // Drop any existing FK constraint on documents.user_id regardless of generated name.
    await db.query(`
      DO $$
      DECLARE
        fk_name TEXT;
      BEGIN
        SELECT c.conname INTO fk_name
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'documents'::regclass
          AND c.contype = 'f'
          AND a.attname = 'user_id';
        IF fk_name IS NOT NULL THEN
          EXECUTE format('ALTER TABLE documents DROP CONSTRAINT %I', fk_name);
        END IF;
      END $$;
    `);
    await db.query(
      `ALTER TABLE documents ADD CONSTRAINT documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL`,
    );
  }

  async down(db: QueryRunner) {
    await db.query(`ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_user_id_fkey`);
    await db.query(
      `ALTER TABLE documents ADD CONSTRAINT documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE`,
    );
    await db.query(`DROP INDEX IF EXISTS users_username_lower_key`);
    await db.query(`ALTER TABLE users DROP COLUMN IF EXISTS token_version`);
  }
}
