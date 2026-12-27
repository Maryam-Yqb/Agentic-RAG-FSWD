import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditLog } from '../database/entities';

export type AuditActor = { id: number | null; username: string };
type Entry = Pick<AuditLog, 'action' | 'entityType' | 'entityId' | 'details'>;

@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>) {}

  /**
   * Takes the transaction that makes the change, so the change and its audit
   * entry are saved together or not at all.
   */
  async record(manager: EntityManager, actor: AuditActor, entry: Entry) {
    await manager.insert(AuditLog, { ...entry, actorId: actor.id, actorUsername: actor.username });
  }

  async list(limit: number, offset: number) {
    const [rows, total] = await this.logs.findAndCount({ order: { id: 'DESC' }, take: limit, skip: offset });
    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        actor: r.actorUsername,
        action: r.action,
        entity_type: r.entityType,
        entity_id: r.entityId,
        details: r.details,
        created_at: r.createdAt,
      })),
    };
  }
}
