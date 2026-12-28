import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Relation,
} from 'typeorm';

export enum Role {
  Admin = 'admin',
  User = 'user',
  Teacher = 'teacher',
}

const createdAt = () => CreateDateColumn({ name: 'created_at', type: 'timestamptz', precision: 3 });

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'text', unique: true })
  username!: string;

  @Column({ name: 'hashed_password', type: 'text', select: false })
  hashedPassword!: string;

  @Column({ type: 'enum', enum: Role, enumName: 'user_role', default: Role.User })
  role!: Role;

  @Column({ name: 'token_version', type: 'int', default: 0 })
  tokenVersion!: number;

  @Column({ name: 'is_blocked', type: 'boolean', default: false })
  isBlocked!: boolean;

  /** Stored in lower case. Only usable for reset and Google sign-in once verified. */
  @Column({ type: 'text', nullable: true })
  email!: string | null;

  @Column({ name: 'email_verified_at', type: 'timestamptz', precision: 3, nullable: true })
  emailVerifiedAt!: Date | null;

  @Column({ name: 'google_id', type: 'text', nullable: true, unique: true })
  googleId!: string | null;

  /** False for an account made through Google that never chose a password. */
  @Column({ name: 'has_password', type: 'boolean', default: true })
  hasPassword!: boolean;

  @createdAt()
  createdAt!: Date;

  @OneToMany(() => Document, (document) => document.user)
  documents?: Relation<Document[]>;

  @OneToMany(() => Conversation, (conversation) => conversation.user)
  conversations?: Relation<Conversation[]>;
}

@Entity('documents')
export class Document {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index()
  @Column({ name: 'user_id', type: 'int', nullable: true })
  userId!: number | null;

  @Index()
  @Column({ name: 'is_shared', type: 'boolean', default: false })
  isShared!: boolean;

  @Column({ name: 'source_path', type: 'text', nullable: true })
  sourcePath!: string | null;

  @Column({ name: 'source_url', type: 'text', nullable: true })
  sourceUrl!: string | null;

  @Column({ name: 'unit_label', type: 'text', default: 'page' })
  unitLabel!: 'page' | 'slide' | 'section';

  @Column({ type: 'text' })
  filename!: string;

  @Column({ name: 'mime_type', type: 'text' })
  mimeType!: string;

  @Column({ name: 'page_count' })
  pageCount!: number;

  @createdAt()
  createdAt!: Date;

  @ManyToOne(() => User, (user) => user.documents, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User> | null;

  @OneToMany(() => Chunk, (chunk) => chunk.document)
  chunks?: Relation<Chunk[]>;
}

/**
 * One passage of a page. The `embedding` (pgvector) and `search` (tsvector)
 * columns are written and queried with SQL, so they are not mapped here.
 */
@Entity('chunks')
export class Chunk {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index()
  @Column({ name: 'document_id' })
  documentId!: number;

  @Column()
  page!: number;

  @Column({ type: 'text' })
  content!: string;

  @ManyToOne(() => Document, (document) => document.chunks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document?: Relation<Document>;
}

@Entity('conversations')
export class Conversation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index()
  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'text', default: 'New Chat' })
  title!: string;

  @Column({ type: 'boolean', default: false })
  pinned!: boolean;

  @Column({ name: 'share_token', type: 'text', nullable: true, unique: true })
  shareToken!: string | null;

  @Column({ name: 'course_id', type: 'int', nullable: true })
  courseId!: number | null;

  @createdAt()
  createdAt!: Date;

  @ManyToOne(() => User, (user) => user.conversations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;

  @OneToMany(() => Message, (message) => message.conversation)
  messages?: Relation<Message[]>;
}

@Entity('messages')
@Check(`"role" IN ('user', 'assistant')`)
export class Message {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index()
  @Column({ name: 'conversation_id' })
  conversationId!: number;

  @Column({ type: 'text' })
  role!: 'user' | 'assistant';

  @Column({ type: 'text' })
  content!: string;

  /** JSON string, parsed by the frontend. */
  @Column({ type: 'text', nullable: true })
  citations!: string | null;

  @Column({ type: 'text', nullable: true })
  feedback!: 'up' | 'down' | null;

  @createdAt()
  createdAt!: Date;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: Relation<Conversation>;
}

export type AuditAction = 'create' | 'update' | 'delete';

/** Who did what to which record, and when. Never holds passwords or tokens. */
@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'actor_id', type: 'int', nullable: true })
  actorId!: number | null;

  /** Copied at the time of the action, so the entry survives the account. */
  @Column({ name: 'actor_username', type: 'text' })
  actorUsername!: string;

  @Column({ type: 'text' })
  action!: AuditAction;

  @Column({ name: 'entity_type', type: 'text' })
  entityType!: 'document' | 'user' | 'course' | 'classroom';

  @Column({ name: 'entity_id' })
  entityId!: number;

  @Column({ type: 'text' })
  details!: string;

  @createdAt()
  createdAt!: Date;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actor_id' })
  actor?: Relation<User> | null;
}

export const ENTITIES = [User, Document, Chunk, Conversation, Message, AuditLog];
