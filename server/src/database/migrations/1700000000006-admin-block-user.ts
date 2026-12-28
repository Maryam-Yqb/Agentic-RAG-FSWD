import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminBlockUser1700000000006 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT false`);
  }

  async down(db: QueryRunner) {
    await db.query(`ALTER TABLE users DROP COLUMN IF EXISTS is_blocked`);
  }
}
