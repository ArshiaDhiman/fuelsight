import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Removes the recommendation, decision_log, and derived_signal tables.
 * The recommendation/decisions feature and the derived-signals layer were
 * dropped from the app; this reverses the schema that backed them.
 *
 * Drop order respects the FK: decision_log references recommendation, so it
 * goes first. down() recreates the tables to keep the migration reversible.
 */
export class DropRecommendationsSignalsDecisions1780200000000
  implements MigrationInterface
{
  name = 'DropRecommendationsSignalsDecisions1780200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "decision_log" DROP CONSTRAINT IF EXISTS "FK_fd58d4a63e735c4e0984e434e01"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_fd58d4a63e735c4e0984e434e0"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "decision_log"`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_373620e7a361ec517b2c3b3ae3"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "recommendation"`);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."UQ_derived_signal_series_asof"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "derived_signal"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Recreate derived_signal.
    await queryRunner.query(
      `CREATE TABLE "derived_signal" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "seriesKey" character varying NOT NULL, "asOf" date NOT NULL, "changePctVsPrev" numeric(12,6), "ma7" numeric(12,4), "ma30" numeric(12,4), "trendLabel" character varying NOT NULL, "computedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b9230fd9ff4dfdef026645e0225" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_derived_signal_series_asof" ON "derived_signal" ("seriesKey", "asOf") `,
    );

    // Recreate recommendation.
    await queryRunner.query(
      `CREATE TABLE "recommendation" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "productKey" character varying NOT NULL, "generatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "asOfPeriod" date NOT NULL, "suggestedAction" character varying NOT NULL, "confidence" character varying NOT NULL, "reasoning" jsonb NOT NULL, "basedOnObservationIds" uuid array NOT NULL DEFAULT '{}', CONSTRAINT "PK_17cb51984a6627ef2ce7370e23c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_373620e7a361ec517b2c3b3ae3" ON "recommendation" ("productKey", "asOfPeriod") `,
    );

    // Recreate decision_log + its FK to recommendation.
    await queryRunner.query(
      `CREATE TABLE "decision_log" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "recommendationId" uuid NOT NULL, "decision" character varying NOT NULL, "overridePrice" numeric(12,4), "reason" text, "decidedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3c229228911dbbcbedd02c06111" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fd58d4a63e735c4e0984e434e0" ON "decision_log" ("recommendationId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "decision_log" ADD CONSTRAINT "FK_fd58d4a63e735c4e0984e434e01" FOREIGN KEY ("recommendationId") REFERENCES "recommendation"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
