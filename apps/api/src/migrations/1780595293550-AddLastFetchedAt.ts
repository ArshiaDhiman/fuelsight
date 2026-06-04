import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLastFetchedAt1780595293550 implements MigrationInterface {
    name = 'AddLastFetchedAt1780595293550'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "price_observation" ADD "lastFetchedAt" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "price_observation" DROP COLUMN "lastFetchedAt"`);
    }

}
