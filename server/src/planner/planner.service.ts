import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { buildPlan, daysBetween, MAX_PLAN_DAYS } from './plan';
import { CreateExamDto } from './planner.dto';
import { todayIn, zone } from './today';

const EXAM = `SELECT e.id, e.title, e.exam_date::text AS exam_date, e.course_id, c.name AS course_name,
  (SELECT count(*)::int FROM study_tasks t WHERE t.exam_id = e.id) AS task_count,
  (SELECT count(*)::int FROM study_tasks t WHERE t.exam_id = e.id AND t.done_at IS NOT NULL) AS done_count
  FROM exams e LEFT JOIN courses c ON c.id = e.course_id`;

/** Exams and their day-by-day revision plans. Another user's ids read as missing. */
@Injectable()
export class PlannerService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  list(userId: number) {
    return this.db.query(`${EXAM} WHERE e.user_id = $1 ORDER BY e.exam_date, e.id`, [userId]);
  }

  async details(userId: number, id: number) {
    const exam = await this.getOwned(userId, id);
    const tasks = await this.db.query(
      `SELECT id, day::text AS day, title, document_id, done_at IS NOT NULL AS done
       FROM study_tasks WHERE exam_id = $1 ORDER BY day, id`,
      [id],
    );
    return { ...exam, tasks };
  }

  async create(userId: number, dto: CreateExamDto) {
    const today = todayIn(zone(dto.tz));
    const away = daysBetween(today, dto.exam_date);
    if (!Number.isFinite(away) || away < 0) throw new BadRequestException('The exam date must be today or later');
    if (away > MAX_PLAN_DAYS) throw new BadRequestException(`Plan at most ${MAX_PLAN_DAYS} days ahead`);

    const id = await this.db.transaction(async (manager) => {
      if (dto.course_id) {
        const rows = await manager.query('SELECT 1 FROM courses WHERE id = $1 AND user_id = $2', [dto.course_id, userId]);
        if (!rows.length) throw new NotFoundException('Course not found');
      }
      const [exam] = await manager.query<{ id: number }[]>(
        `INSERT INTO exams (user_id, course_id, title, exam_date) VALUES ($1, $2, $3, $4) RETURNING id`,
        [userId, dto.course_id ?? null, dto.title, dto.exam_date],
      );
      await this.writePlan(manager, userId, exam.id, dto.course_id ?? null, today, dto.exam_date);
      return exam.id;
    });
    return this.details(userId, id);
  }

  /** Re-spreads what is left, for example after missing days or adding documents. */
  async replan(userId: number, id: number, tz?: string) {
    const exam = await this.getOwned(userId, id);
    const today = todayIn(zone(tz));
    if (daysBetween(today, exam.exam_date) < 0) throw new BadRequestException('This exam has passed');
    await this.db.transaction(async (manager) => {
      await manager.query(`DELETE FROM study_tasks WHERE exam_id = $1 AND done_at IS NULL`, [id]);
      await this.writePlan(manager, userId, id, exam.course_id, today, exam.exam_date);
    });
    return this.details(userId, id);
  }

  async remove(userId: number, id: number) {
    await this.getOwned(userId, id);
    await this.db.query('DELETE FROM exams WHERE id = $1', [id]);
    return { ok: true };
  }

  async setDone(userId: number, taskId: number, done: boolean) {
    const [task] = await this.db.query(
      `SELECT t.id FROM study_tasks t JOIN exams e ON e.id = t.exam_id WHERE t.id = $1 AND e.user_id = $2`,
      [taskId, userId],
    );
    if (!task) throw new NotFoundException('Task not found');
    await this.db.query(`UPDATE study_tasks SET done_at = ${done ? 'now()' : 'NULL'} WHERE id = $1`, [taskId]);
    return { id: taskId, done };
  }

  private async writePlan(
    manager: EntityManager,
    userId: number,
    examId: number,
    courseId: number | null,
    today: string,
    examDate: string,
  ) {
    // documents already studied are not scheduled again
    const documents = courseId
      ? await manager.query<{ id: number; filename: string }[]>(
          `SELECT d.id, d.filename FROM course_documents cd JOIN documents d ON d.id = cd.document_id
           WHERE cd.course_id = $1 AND (d.user_id = $2 OR d.is_shared OR d.id IN (SELECT class_document_ids($2)))
             AND NOT EXISTS (SELECT 1 FROM study_tasks t WHERE t.exam_id = $3 AND t.document_id = d.id)
           ORDER BY d.id`,
          [courseId, userId, examId],
        )
      : [];
    const tasks = buildPlan(today, examDate, documents);
    await manager.query(
      `INSERT INTO study_tasks (exam_id, day, title, document_id)
       SELECT $1, * FROM unnest($2::date[], $3::text[], $4::int[])`,
      [examId, tasks.map((t) => t.day), tasks.map((t) => t.title), tasks.map((t) => t.document_id)],
    );
  }

  private async getOwned(userId: number, id: number) {
    const [exam] = await this.db.query(`${EXAM} WHERE e.id = $1 AND e.user_id = $2`, [id, userId]);
    if (!exam) throw new NotFoundException('Exam not found');
    return exam;
  }
}
