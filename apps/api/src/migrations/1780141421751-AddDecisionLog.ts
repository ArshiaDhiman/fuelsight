import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDecisionLog1780141421751 implements MigrationInterface {
    name = 'AddDecisionLog1780141421751'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "decision_log" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "recommendationId" uuid NOT NULL, "decision" character varying NOT NULL, "overridePrice" numeric(12,4), "reason" text, "decidedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3c229228911dbbcbedd02c06111" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_fd58d4a63e735c4e0984e434e0" ON "decision_log" ("recommendationId") `);
        await queryRunner.query(`ALTER TABLE "decision_log" ADD CONSTRAINT "FK_fd58d4a63e735c4e0984e434e01" FOREIGN KEY ("recommendationId") REFERENCES "recommendation"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "decision_log" DROP CONSTRAINT "FK_fd58d4a63e735c4e0984e434e01"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fd58d4a63e735c4e0984e434e0"`);
        await queryRunner.query(`DROP TABLE "decision_log"`);
    }

}
