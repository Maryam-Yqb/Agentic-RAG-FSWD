import { DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities';
import { InitialSchema1700000000000 } from './migrations/1700000000000-initial-schema';
import { RolesAndAudit1700000000001 } from './migrations/1700000000001-roles-and-audit';
import { SharedKnowledgeBase1700000000002 } from './migrations/1700000000002-shared-knowledge-base';
import { PinnedConversations1700000000003 } from './migrations/1700000000003-pinned-conversations';
import { MessageFeedback1700000000004 } from './migrations/1700000000004-message-feedback';
import { SettingsAndSession1700000000005 } from './migrations/1700000000005-settings-and-session';
import { AdminBlockUser1700000000006 } from './migrations/1700000000006-admin-block-user';
import { StudyTools1700000000007 } from './migrations/1700000000007-study-tools';
import { Courses1700000000008 } from './migrations/1700000000008-courses';
import { Flashcards1700000000009 } from './migrations/1700000000009-flashcards';
import { Planner1700000000010 } from './migrations/1700000000010-planner';
import { FilesImportsNotes1700000000011 } from './migrations/1700000000011-files-imports-notes';
import { ClassroomsSharing1700000000012 } from './migrations/1700000000012-classrooms-sharing';
import { AccountsMedia1700000000013 } from './migrations/1700000000013-accounts-media';

export const databaseOptions = (): DataSourceOptions => ({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: ENTITIES,
  migrations: [
    InitialSchema1700000000000,
    RolesAndAudit1700000000001,
    SharedKnowledgeBase1700000000002,
    PinnedConversations1700000000003,
    MessageFeedback1700000000004,
    SettingsAndSession1700000000005,
    AdminBlockUser1700000000006,
    StudyTools1700000000007,
    Courses1700000000008,
    Flashcards1700000000009,
    Planner1700000000010,
    FilesImportsNotes1700000000011,
    ClassroomsSharing1700000000012,
    AccountsMedia1700000000013,
  ],
  // the schema only changes through migrations
  synchronize: false,
});
