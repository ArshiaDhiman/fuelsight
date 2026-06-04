import type { DataSourceOptions } from 'typeorm';

/**
 * Single TypeORM config consumed by both the Nest runtime (TypeOrmModule)
 * and the standalone migration CLI (data-source.ts). synchronize is OFF —
 * schema changes go through generated migrations, applied via `make migrate`.
 */
export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set');
  }

  return {
    type: 'postgres',
    url,
    entities: [__dirname + '/../**/*.entity.{ts,js}'],
    migrations: [__dirname + '/../migrations/*.{ts,js}'],
    synchronize: false,
    migrationsRun: false,
    logging: process.env.TYPEORM_LOGGING === 'true',
  };
}
