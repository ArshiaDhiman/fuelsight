import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './config/typeorm.config';

// The migration CLI runs outside Nest, so load .env from the repo root.
loadEnv({ path: __dirname + '/../../../.env' });

export default new DataSource(buildDataSourceOptions());
