import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('price_observation')
// Idempotency guarantee: re-polling the same period updates, never duplicates.
@Index('UQ_price_observation_series_period', ['seriesKey', 'period'], {
  unique: true,
})
export class PriceObservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  seriesKey: string;

  @Column({ type: 'date' })
  period: string; // YYYY-MM-DD

  @Column({ type: 'numeric', precision: 12, scale: 4 })
  value: string; // numeric comes back as string from pg; parse at the edge

  @Column({ type: 'varchar' })
  unit: string;

  // When the value was first seen or last *changed*. Reflects the data's true
  // age relative to the source — only advances when the value actually moves.
  @CreateDateColumn({ type: 'timestamptz' })
  ingestedAt: Date;

  // When we last confirmed this row against EIA. Advances on every poll, even
  // if the value was unchanged — i.e. "we checked, it's still current".
  @Column({ type: 'timestamptz', nullable: true })
  lastFetchedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  sourceFetchId: string | null;
}
