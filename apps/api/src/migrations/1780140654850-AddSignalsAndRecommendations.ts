import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSignalsAndRecommendations1780140654850 implements MigrationInterface {
    name = 'AddSignalsAndRecommendations1780140654850'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "derived_signal" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "seriesKey" character varying NOT NULL, "asOf" date NOT NULL, "changePctVsPrev" numeric(12,6), "ma7" numeric(12,4), "ma30" numeric(12,4), "trendLabel" character varying NOT NULL, "computedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b9230fd9ff4dfdef026645e0225" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_derived_signal_series_asof" ON "derived_signal" ("seriesKey", "asOf") `);
        await queryRunner.query(`CREATE TABLE "recommendation" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "productKey" character varying NOT NULL, "generatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "asOfPeriod" date NOT NULL, "suggestedAction" character varying NOT NULL, "confidence" character varying NOT NULL, "reasoning" jsonb NOT NULL, "basedOnObservationIds" uuid array NOT NULL DEFAULT '{}', CONSTRAINT "PK_17cb51984a6627ef2ce7370e23c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_373620e7a361ec517b2c3b3ae3" ON "recommendation" ("productKey", "asOfPeriod") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_373620e7a361ec517b2c3b3ae3"`);
        await queryRunner.query(`DROP TABLE "recommendation"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_derived_signal_series_asof"`);
        await queryRunner.query(`DROP TABLE "derived_signal"`);
    }

}
