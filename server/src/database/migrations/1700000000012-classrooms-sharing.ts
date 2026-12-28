import { MigrationInterface, QueryRunner } from 'typeorm';

export class ClassroomsSharing1700000000012 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'teacher'`);
    await db.query(`ALTER TABLE conversations ADD COLUMN share_token TEXT UNIQUE`);
    await db.query(`
      CREATE TABLE classrooms (
        id SERIAL PRIMARY KEY,
        teacher_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        join_code TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`
      CREATE TABLE classroom_members (
        classroom_id INTEGER NOT NULL REFERENCES classrooms (id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        joined_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (classroom_id, user_id)
      )
    `);
    await db.query(`
      CREATE TABLE classroom_documents (
        classroom_id INTEGER NOT NULL REFERENCES classrooms (id) ON DELETE CASCADE,
        document_id INTEGER NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
        PRIMARY KEY (classroom_id, document_id)
      )
    `);
    // the questions are copied, so later changes to the teacher's quiz do not alter the assignment
    await db.query(`
      CREATE TABLE assignments (
        id SERIAL PRIMARY KEY,
        classroom_id INTEGER NOT NULL REFERENCES classrooms (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        questions JSONB NOT NULL,
        due_date DATE,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`
      CREATE TABLE assignment_submissions (
        assignment_id INTEGER NOT NULL REFERENCES assignments (id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        answers JSONB NOT NULL,
        score INTEGER NOT NULL,
        total INTEGER NOT NULL,
        submitted_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (assignment_id, user_id)
      )
    `);
    // documents a user may read because of a classroom, as its teacher or a member
    await db.query(`
      CREATE FUNCTION class_document_ids(uid INTEGER) RETURNS SETOF INTEGER LANGUAGE sql STABLE AS $$
        SELECT cd.document_id FROM classroom_documents cd
        JOIN classrooms c ON c.id = cd.classroom_id
        WHERE c.teacher_id = uid
           OR EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = c.id AND m.user_id = uid)
      $$
    `);
    await db.query(`ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_entity_type_check`);
    await db.query(
      `ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_entity_type_check CHECK (entity_type IN ('document', 'user', 'course', 'classroom'))`,
    );
  }

  async down(db: QueryRunner) {
    await db.query(`ALTER TABLE audit_logs DROP CONSTRAINT audit_logs_entity_type_check`);
    await db.query(`DELETE FROM audit_logs WHERE entity_type = 'classroom'`);
    await db.query(
      `ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_entity_type_check CHECK (entity_type IN ('document', 'user', 'course'))`,
    );
    await db.query(`DROP FUNCTION class_document_ids(INTEGER)`);
    await db.query(`DROP TABLE assignment_submissions, assignments, classroom_documents, classroom_members, classrooms`);
    await db.query(`ALTER TABLE conversations DROP COLUMN share_token`);
    // PostgreSQL cannot drop an enum value, so teachers become ordinary users
    await db.query(`UPDATE users SET role = 'user' WHERE role = 'teacher'`);
  }
}
