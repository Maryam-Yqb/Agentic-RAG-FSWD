import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth-user';
import type { StoredQuizQuestion } from '../study/study.service';
import { CreateAssignmentDto } from './classroom.dto';

// no 0/O or 1/I, so a code can be read aloud
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

type Classroom = { id: number; teacher_id: number; name: string; join_code: string; teacher: string };

@Injectable()
export class ClassroomsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(userId: number) {
    const rows = await this.db.query(
      `SELECT c.id, c.name, u.username AS teacher, c.teacher_id = $1 AS teaching,
              CASE WHEN c.teacher_id = $1 THEN c.join_code END AS join_code,
              (SELECT count(*)::int FROM classroom_members m WHERE m.classroom_id = c.id) AS member_count
       FROM classrooms c JOIN users u ON u.id = c.teacher_id
       WHERE c.teacher_id = $1 OR EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = c.id AND m.user_id = $1)
       ORDER BY lower(c.name)`,
      [userId],
    );
    return rows;
  }

  async create(user: AuthUser, name: string) {
    const id = await this.db.transaction(async (manager) => {
      const [{ id }] = await manager.query(
        `INSERT INTO classrooms (teacher_id, name, join_code) VALUES ($1, $2, $3) RETURNING id`,
        [user.id, name, newCode()],
      );
      await this.audit.record(manager, user, { action: 'create', entityType: 'classroom', entityId: id, details: name });
      return id as number;
    });
    return this.details(user.id, id);
  }

  async remove(user: AuthUser, id: number) {
    await this.db.transaction(async (manager) => {
      const room = await this.asTeacher(user.id, id, manager);
      await manager.query('DELETE FROM classrooms WHERE id = $1', [id]);
      await this.audit.record(manager, user, { action: 'delete', entityType: 'classroom', entityId: id, details: room.name });
    });
    return { ok: true };
  }

  async join(userId: number, code: string) {
    const [room] = await this.db.query('SELECT id, teacher_id FROM classrooms WHERE join_code = $1', [code]);
    if (!room) throw new NotFoundException('No classroom has that code');
    if (room.teacher_id === userId) throw new ConflictException('You teach this classroom');
    await this.db.query(`INSERT INTO classroom_members (classroom_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
      room.id,
      userId,
    ]);
    return this.details(userId, room.id);
  }

  async details(userId: number, id: number) {
    const room = await this.asParticipant(userId, id);
    const teaching = room.teacher_id === userId;
    const documents = await this.db.query(
      `SELECT d.id, d.filename, d.page_count, d.unit_label FROM classroom_documents cd
       JOIN documents d ON d.id = cd.document_id WHERE cd.classroom_id = $1 ORDER BY lower(d.filename)`,
      [id],
    );
    const assignments = await this.db.query(
      `SELECT a.id, a.title, a.due_date::text AS due_date, jsonb_array_length(a.questions) AS total, s.score,
              (SELECT count(*)::int FROM assignment_submissions x WHERE x.assignment_id = a.id) AS submitted_count
       FROM assignments a
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.user_id = $2
       WHERE a.classroom_id = $1 ORDER BY a.id DESC`,
      [id, userId],
    );
    // only the teacher sees who is in the class and the code to get in
    const members = teaching
      ? await this.db.query(
          `SELECT u.id, u.username FROM classroom_members m JOIN users u ON u.id = m.user_id
           WHERE m.classroom_id = $1 ORDER BY lower(u.username)`,
          [id],
        )
      : undefined;
    return {
      id: room.id,
      name: room.name,
      teacher: room.teacher,
      teaching,
      join_code: teaching ? room.join_code : null,
      documents,
      members,
      assignments: teaching ? assignments : assignments.map(({ submitted_count, ...a }: Record<string, unknown>) => a),
    };
  }

  /** The teacher removes someone, or a student leaves. */
  async removeMember(userId: number, id: number, memberId: number) {
    const room = await this.asParticipant(userId, id);
    if (room.teacher_id !== userId && memberId !== userId) {
      throw new ForbiddenException('Only the teacher can remove other people');
    }
    await this.db.query('DELETE FROM classroom_members WHERE classroom_id = $1 AND user_id = $2', [id, memberId]);
    return { ok: true };
  }

  async setDocuments(userId: number, id: number, documentIds: number[]) {
    const ids = [...new Set(documentIds)];
    await this.db.transaction(async (manager) => {
      await this.asTeacher(userId, id, manager);
      // only the teacher's own or shared material, so nothing is passed on second-hand
      const [{ count }] = await manager.query(
        `SELECT count(*)::int AS count FROM documents WHERE id = ANY($1) AND (user_id = $2 OR is_shared)`,
        [ids, userId],
      );
      if (count !== ids.length) throw new BadRequestException('You can only add your own or shared documents');
      await manager.query('DELETE FROM classroom_documents WHERE classroom_id = $1', [id]);
      await manager.query(`INSERT INTO classroom_documents (classroom_id, document_id) SELECT $1, unnest($2::int[])`, [id, ids]);
    });
    return this.details(userId, id);
  }

  async assign(userId: number, id: number, dto: CreateAssignmentDto) {
    await this.asTeacher(userId, id);
    const [quiz] = await this.db.query('SELECT title, questions FROM quizzes WHERE id = $1 AND user_id = $2', [
      dto.quiz_id,
      userId,
    ]);
    if (!quiz) throw new NotFoundException('Quiz not found');
    if (dto.due_date && Number.isNaN(Date.parse(dto.due_date))) throw new BadRequestException('Enter a real due date');
    const [{ id: assignmentId }] = await this.db.query(
      `INSERT INTO assignments (classroom_id, title, questions, due_date) VALUES ($1, $2, $3::jsonb, $4) RETURNING id`,
      [id, dto.title || quiz.title, JSON.stringify(quiz.questions), dto.due_date ?? null],
    );
    return this.assignment(userId, assignmentId);
  }

  /** Answers are revealed to a student only after submitting; the teacher also sees everyone's score. */
  async assignment(userId: number, assignmentId: number) {
    const { assignment, room } = await this.findAssignment(userId, assignmentId);
    const teaching = room.teacher_id === userId;
    const [mine] = await this.db.query(
      'SELECT answers, score FROM assignment_submissions WHERE assignment_id = $1 AND user_id = $2',
      [assignmentId, userId],
    );
    const reveal = teaching || Boolean(mine);
    const results = teaching
      ? await this.db.query(
          `SELECT u.username, s.score, s.total, s.submitted_at FROM assignment_submissions s
           JOIN users u ON u.id = s.user_id WHERE s.assignment_id = $1 ORDER BY lower(u.username)`,
          [assignmentId],
        )
      : undefined;
    return {
      id: assignment.id,
      classroom_id: room.id,
      title: assignment.title,
      due_date: assignment.due_date,
      teaching,
      score: mine?.score ?? null,
      my_answers: mine?.answers ?? null,
      questions: assignment.questions.map((q: StoredQuizQuestion) => ({
        question: q.question,
        options: q.options,
        ...(reveal && { correct_index: q.correct_index, explanation: q.explanation }),
      })),
      results,
    };
  }

  async submit(userId: number, assignmentId: number, answers: number[]) {
    const { assignment, room } = await this.findAssignment(userId, assignmentId);
    if (room.teacher_id === userId) throw new BadRequestException('Teachers do not submit their own assignments');
    const questions: StoredQuizQuestion[] = assignment.questions;
    if (answers.length !== questions.length) throw new BadRequestException(`Expected ${questions.length} answers`);
    const score = questions.filter((q, i) => answers[i] === q.correct_index).length;
    const saved = await this.db.query(
      `INSERT INTO assignment_submissions (assignment_id, user_id, answers, score, total)
       VALUES ($1, $2, $3::jsonb, $4, $5) ON CONFLICT DO NOTHING RETURNING score`,
      [assignmentId, userId, JSON.stringify(answers), score, questions.length],
    );
    if (!saved.length) throw new ConflictException('You have already submitted this assignment');
    return this.assignment(userId, assignmentId);
  }

  private async findAssignment(userId: number, assignmentId: number) {
    const [assignment] = await this.db.query(
      'SELECT id, classroom_id, title, questions, due_date::text AS due_date FROM assignments WHERE id = $1',
      [assignmentId],
    );
    if (!assignment) throw new NotFoundException('Assignment not found');
    return { assignment, room: await this.asParticipant(userId, assignment.classroom_id) };
  }

  /** Outsiders are told the classroom does not exist. */
  private async asParticipant(userId: number, id: number, manager: EntityManager = this.db.manager): Promise<Classroom> {
    const [room] = await manager.query(
      `SELECT c.id, c.teacher_id, c.name, c.join_code, u.username AS teacher
       FROM classrooms c JOIN users u ON u.id = c.teacher_id
       WHERE c.id = $1 AND (c.teacher_id = $2
         OR EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = c.id AND m.user_id = $2))`,
      [id, userId],
    );
    if (!room) throw new NotFoundException('Classroom not found');
    return room;
  }

  private async asTeacher(userId: number, id: number, manager?: EntityManager) {
    const room = await this.asParticipant(userId, id, manager);
    if (room.teacher_id !== userId) throw new ForbiddenException('Only the teacher can do this');
    return room;
  }
}
