import { MigrationInterface, QueryRunner } from 'typeorm';

export class PinnedConversations1700000000003 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TABLE conversations ADD COLUMN pinned BOOLEAN NOT NULL DEFAULT false`);
  }

  async down(db: QueryRunner) {
    await db.query(`ALTER TABLE conversations DROP COLUMN pinned`);
  }
}
