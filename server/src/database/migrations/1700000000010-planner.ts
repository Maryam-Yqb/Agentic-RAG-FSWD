import { MigrationInterface, QueryRunner } from 'typeorm';

export class Planner1700000000010 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      CREATE TABLE exams (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        course_id INTEGER REFERENCES courses (id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        exam_date DATE NOT NULL,
        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await db.query(`CREATE INDEX exams_user_idx ON exams (user_id, exam_date)`);
    await db.query(`
      CREATE TABLE study_tasks (
        id SERIAL PRIMARY KEY,
        exam_id INTEGER NOT NULL REFERENCES exams (id) ON DELETE CASCADE,
        document_id INTEGER REFERENCES documents (id) ON DELETE SET NULL,
        day DATE NOT NULL,
        title TEXT NOT NULL,
        done_at TIMESTAMPTZ(3)
      )
    `);
    await db.query(`CREATE INDEX study_tasks_exam_idx ON study_tasks (exam_id, day)`);
  }

  async down(db: QueryRunner) {
    await db.query(`DROP TABLE study_tasks`);
    await db.query(`DROP TABLE exams`);
  }
}
