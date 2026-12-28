import { MigrationInterface, QueryRunner } from 'typeorm';

export class Courses1700000000008 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      CREATE TABLE courses (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT 'indigo',
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE UNIQUE INDEX courses_user_name_idx ON courses (user_id, lower(name))`);
    // many-to-many, so a shared document can sit in each user's own course
    await db.query(`
      CREATE TABLE course_documents (
        course_id INTEGER NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
        document_id INTEGER NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
        PRIMARY KEY (course_id, document_id)
      )
    `);
    await db.query(`ALTER TABLE conversations ADD COLUMN course_id INTEGER REFERENCES courses (id) ON DELETE SET NULL`);
    await db.query(`ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_entity_type_check`);
    await db.query(
      `ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_entity_type_check CHECK (entity_type IN ('document', 'user', 'course'))`,
    );
  }

  async down(db: QueryRunner) {
    await db.query(`ALTER TABLE audit_logs DROP CONSTRAINT audit_logs_entity_type_check`);
    await db.query(`DELETE FROM audit_logs WHERE entity_type = 'course'`);
    await db.query(
      `ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_entity_type_check CHECK (entity_type IN ('document', 'user'))`,
    );
    await db.query(`ALTER TABLE conversations DROP COLUMN course_id`);
    await db.query(`DROP TABLE course_documents`);
    await db.query(`DROP TABLE courses`);
  }
}
