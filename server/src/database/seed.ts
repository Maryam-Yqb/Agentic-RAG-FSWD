// Creates demo accounts and sample records. Safe to run more than once.
import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module';
import { AuthUser } from '../auth/auth-user';
import { DocumentsService } from '../documents/documents.service';
import { Conversation, Document, Message, Role, User } from './entities';

function password(variable: string, demoDefault: string) {
  const value = process.env[variable];
  if (value) return value;
  // the demo passwords are public, so never use them on a deployed site
  if (process.env.NODE_ENV === 'production') throw new Error(`Set ${variable} before seeding in production`);
  return demoDefault;
}

async function seed() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const db = app.get(DataSource);
    const account = async (username: string, role: Role, secret: string): Promise<User> => {
      const users = db.getRepository(User);
      const found = await users.findOneBy({ username });
      if (found) return found;
      console.log(`created ${role} "${username}"`);
      return users.save(users.create({ username, role, hashedPassword: await bcrypt.hash(secret, 12) }));
    };
    await account('admin', Role.Admin, password('SEED_ADMIN_PASSWORD', 'Admin1234'));
    const student = await account('student', Role.User, password('SEED_USER_PASSWORD', 'Student1234'));

    if (await db.getRepository(Document).existsBy({ userId: student.id })) return;
    const actor: AuthUser = { id: student.id, username: student.username, role: student.role, createdAt: student.createdAt };
    const file = readFileSync(join(__dirname, '../../sample-data/biology-notes.pdf'));
    const document = await app.get(DocumentsService).upload(actor, 'biology-notes.pdf', file);

    const chat = await db.getRepository(Conversation).save({ userId: student.id, title: 'Where is ATP made?' });
    const citation = {
      index: 1,
      document_id: document.id,
      source: document.filename,
      page: 2,
      doc_type: 'pdf',
      text: 'Cellular respiration takes place mainly in the mitochondria.',
    };
    await db.getRepository(Message).insert([
      { conversationId: chat.id, role: 'user', content: 'Where is ATP made?', citations: null },
      {
        conversationId: chat.id,
        role: 'assistant',
        content: 'ATP is made mainly in the mitochondria, during cellular respiration [Source 1].',
        citations: JSON.stringify([citation]),
      },
    ]);
    console.log('created a sample document and chat for "student"');
  } finally {
    await app.close();
  }
}

seed().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
