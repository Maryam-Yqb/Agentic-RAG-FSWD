import { MigrationInterface, QueryRunner } from 'typeorm';

export class MessageFeedback1700000000004 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TABLE messages ADD COLUMN feedback TEXT CHECK (feedback IN ('up', 'down'))`);
  }

  async down(db: QueryRunner) {
    await db.query(`ALTER TABLE messages DROP COLUMN feedback`);
  }
}
