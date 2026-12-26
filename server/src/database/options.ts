import { DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities';
import { InitialSchema1700000000000 } from './migrations/1700000000000-initial-schema';
import { RolesAndAudit1700000000001 } from './migrations/1700000000001-roles-and-audit';

export const databaseOptions = (): DataSourceOptions => ({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: ENTITIES,
  migrations: [InitialSchema1700000000000, RolesAndAudit1700000000001],
  // the schema only changes through migrations
  synchronize: false,
});
