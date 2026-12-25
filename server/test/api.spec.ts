import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { configureApp } from '../src/setup';

describe('auth and conversations', () => {
  let app: INestApplication;
  const names = [`test_a_${Date.now()}`, `test_b_${Date.now()}`];
  const password = 'pass-1234';
  const http = () => request(app.getHttpServer());
  const signup = async (username: string) =>
    (await http().post('/api/auth/signup').send({ username, password }).expect(200)).body.access_token as string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.get(PrismaService).user.deleteMany({ where: { username: { in: names } } });
    await app.close();
  });

  it('signs up, logs in, rejects duplicates and bad passwords', async () => {
    await signup(names[0]);
    const login = await http().post('/api/auth/login').send({ username: names[0], password }).expect(200);
    expect(login.body).toMatchObject({ token_type: 'bearer', username: names[0] });

    const dup = await http().post('/api/auth/signup').send({ username: names[0], password }).expect(400);
    expect(dup.body.detail).toBe('Username already taken');
    await http().post('/api/auth/login').send({ username: names[0], password: 'wrong' }).expect(401);
    await http().get('/api/conversations/').expect(401);
  });

  it("keeps each user's chats private", async () => {
    const owner = (await http().post('/api/auth/login').send({ username: names[0], password })).body.access_token;
    const other = await signup(names[1]);
    const as = (token: string) => ({ Authorization: `Bearer ${token}` });

    const { body: chat } = await http().post('/api/conversations/').set(as(owner)).expect(200);
    expect(chat).toMatchObject({ title: 'New Chat' });

    expect((await http().get('/api/conversations/').set(as(other)).expect(200)).body).toEqual([]);
    await http().get(`/api/conversations/${chat.id}/messages`).set(as(other)).expect(404);
    await http().delete(`/api/conversations/${chat.id}`).set(as(other)).expect(404);

    await http().get(`/api/conversations/${chat.id}/messages`).set(as(owner)).expect(200);
    await http().delete(`/api/conversations/${chat.id}`).set(as(owner)).expect(200);
  });
});
