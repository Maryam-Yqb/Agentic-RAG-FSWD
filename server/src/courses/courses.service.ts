import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth-user';

type CourseRow = {
  id: number;
  name: string;
  color: string;
  created_at: Date;
  document_count: number;
  chat_count: number;
};

const SELECT = `SELECT c.id, c.name, c.color, c.created_at,
  (SELECT count(*)::int FROM course_documents cd WHERE cd.course_id = c.id) AS document_count,
  (SELECT count(*)::int FROM conversations v WHERE v.course_id = c.id) AS chat_count
  FROM courses c`;

/** A user's subjects. Every read and write is scoped to the owner. */
@Injectable()
export class CoursesService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  list(userId: number): Promise<CourseRow[]> {
    return this.db.query(`${SELECT} WHERE c.user_id = $1 ORDER BY lower(c.name)`, [userId]);
  }

  /** Another user's course reads as missing, so ids reveal nothing. */
  async getOwned(userId: number, id: number, manager: EntityManager = this.db.manager) {
    const [course] = await manager.query<CourseRow[]>(`${SELECT} WHERE c.id = $1 AND c.user_id = $2`, [id, userId]);
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  async details(userId: number, id: number) {
    const course = await this.getOwned(userId, id);
    const documents = await this.db.query(
      `SELECT d.id, d.filename, d.mime_type, d.page_count, d.is_shared, d.unit_label, d.created_at
       FROM course_documents cd JOIN documents d ON d.id = cd.document_id
       WHERE cd.course_id = $1 AND (d.user_id = $2 OR d.is_shared OR d.id IN (SELECT class_document_ids($2)))
       ORDER BY lower(d.filename)`,
      [id, userId],
    );
    return { ...course, documents };
  }

  async create(user: AuthUser, name: string, color = 'indigo') {
    return this.db.transaction(async (manager) => {
      const [{ id }] = await this.uniqueName(() =>
        manager.query(`INSERT INTO courses (user_id, name, color) VALUES ($1, $2, $3) RETURNING id`, [
          user.id,
          name,
          color,
        ]),
      );
      await this.audit.record(manager, user, { action: 'create', entityType: 'course', entityId: id, details: name });
      return this.getOwned(user.id, id, manager);
    });
  }

  async update(user: AuthUser, id: number, changes: { name?: string; color?: string }) {
    return this.db.transaction(async (manager) => {
      const course = await this.getOwned(user.id, id, manager);
      const name = changes.name ?? course.name;
      await this.uniqueName(() =>
        manager.query(`UPDATE courses SET name = $1, color = $2 WHERE id = $3`, [
          name,
          changes.color ?? course.color,
          id,
        ]),
      );
      await this.audit.record(manager, user, {
        action: 'update',
        entityType: 'course',
        entityId: id,
        details: name === course.name ? name : `${course.name} -> ${name}`,
      });
      return this.getOwned(user.id, id, manager);
    });
  }

  async remove(user: AuthUser, id: number) {
    await this.db.transaction(async (manager) => {
      const course = await this.getOwned(user.id, id, manager);
      await manager.query(`DELETE FROM courses WHERE id = $1`, [id]);
      await this.audit.record(manager, user, {
        action: 'delete',
        entityType: 'course',
        entityId: id,
        details: course.name,
      });
    });
    return { ok: true };
  }

  /** Replaces the course's documents with the given set. */
  async setDocuments(userId: number, id: number, documentIds: number[]) {
    const ids = [...new Set(documentIds)];
    await this.db.transaction(async (manager) => {
      await this.getOwned(userId, id, manager);
      const [{ count }] = await manager.query<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM documents WHERE id = ANY($1) AND (user_id = $2 OR is_shared OR id IN (SELECT class_document_ids($2)))`,
        [ids, userId],
      );
      if (count !== ids.length) throw new BadRequestException('One or more documents are not available to you');
      await manager.query(`DELETE FROM course_documents WHERE course_id = $1`, [id]);
      await manager.query(
        `INSERT INTO course_documents (course_id, document_id) SELECT $1, unnest($2::int[])`,
        [id, ids],
      );
    });
    return this.details(userId, id);
  }

  private async uniqueName<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('You already have a course with that name');
      }
      throw error;
    }
  }
}
