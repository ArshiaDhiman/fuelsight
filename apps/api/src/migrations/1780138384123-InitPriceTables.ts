import { MigrationInterface, QueryRunner } from "typeorm";

export class InitPriceTables1780138384123 implements MigrationInterface {
    name = 'InitPriceTables1780138384123'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
        await queryRunner.query(`CREATE TABLE "price_observation" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "seriesKey" character varying NOT NULL, "period" date NOT NULL, "value" numeric(12,4) NOT NULL, "unit" character varying NOT NULL, "ingestedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "sourceFetchId" uuid, CONSTRAINT "PK_4001253d0205b287f5b183dbf8a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_price_observation_series_period" ON "price_observation" ("seriesKey", "period") `);
        await queryRunner.query(`CREATE TABLE "ingestion_run" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "seriesKey" character varying NOT NULL, "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "finishedAt" TIMESTAMP WITH TIME ZONE, "status" character varying NOT NULL DEFAULT 'success', "rowsInserted" integer NOT NULL DEFAULT '0', "rowsUpdated" integer NOT NULL DEFAULT '0', "errorMessage" text, CONSTRAINT "PK_6c333b396068ef1783a22896b23" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_139d2a7d0aa63d052283660b7d" ON "ingestion_run" ("seriesKey", "startedAt") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_139d2a7d0aa63d052283660b7d"`);
        await queryRunner.query(`DROP TABLE "ingestion_run"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_price_observation_series_period"`);
        await queryRunner.query(`DROP TABLE "price_observation"`);
    }

}
