import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type IngestionStatus = 'success' | 'failure' | 'partial';

@Entity('ingestion_run')
@Index(['seriesKey', 'startedAt'])
export class IngestionRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  seriesKey: string;

  @CreateDateColumn({ type: 'timestamptz' })
  startedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  @Column({ type: 'varchar', default: 'success' })
  status: IngestionStatus;

  @Column({ type: 'int', default: 0 })
  rowsInserted: number;

  @Column({ type: 'int', default: 0 })
  rowsUpdated: number;

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null;
}
