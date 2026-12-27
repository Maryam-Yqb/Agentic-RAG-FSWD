import { MigrationInterface, QueryRunner } from 'typeorm';

export class SharedKnowledgeBase1700000000002 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TABLE documents ALTER COLUMN user_id DROP NOT NULL`);
    await db.query(`ALTER TABLE documents ADD COLUMN is_shared BOOLEAN NOT NULL DEFAULT false`);
    await db.query(`ALTER TABLE documents ADD COLUMN source_path TEXT`);
    await db.query(`ALTER TABLE documents ADD COLUMN unit_label TEXT NOT NULL DEFAULT 'page'`);
    await db.query(
      `CREATE UNIQUE INDEX documents_source_path_key ON documents (source_path) WHERE source_path IS NOT NULL`,
    );
    await db.query(`CREATE INDEX documents_is_shared_idx ON documents (is_shared)`);
  }

  async down(db: QueryRunner) {
    await db.query(`DROP INDEX IF EXISTS documents_is_shared_idx`);
    await db.query(`DROP INDEX IF EXISTS documents_source_path_key`);
    await db.query(`ALTER TABLE documents DROP COLUMN unit_label`);
    await db.query(`ALTER TABLE documents DROP COLUMN source_path`);
    await db.query(`ALTER TABLE documents DROP COLUMN is_shared`);
    await db.query(`ALTER TABLE documents ALTER COLUMN user_id SET NOT NULL`);
  }
}
