import { MigrationInterface, QueryRunner } from 'typeorm';

export class RolesAndAudit1700000000001 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`CREATE TYPE user_role AS ENUM ('admin', 'user')`);
    await db.query(`ALTER TABLE users ADD COLUMN role user_role NOT NULL DEFAULT 'user'`);
    await db.query(`ALTER TABLE messages ADD CONSTRAINT messages_role_check CHECK (role IN ('user', 'assistant'))`);
    await db.query(`CREATE TABLE audit_logs (
      id SERIAL PRIMARY KEY,
      actor_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
      actor_username TEXT NOT NULL,
      action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete')),
      entity_type TEXT NOT NULL CHECK (entity_type IN ('document', 'user')),
      entity_id INTEGER NOT NULL,
      details TEXT NOT NULL,
      created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  }

  async down(db: QueryRunner) {
    await db.query(`DROP TABLE audit_logs`);
    await db.query(`ALTER TABLE messages DROP CONSTRAINT messages_role_check`);
    await db.query(`ALTER TABLE users DROP COLUMN role`);
    await db.query(`DROP TYPE user_role`);
  }
}
