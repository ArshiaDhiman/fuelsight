'use client';

import { Header } from '@/components/Header';
import { PriceCardsRow } from '@/components/PriceCardsRow';
import { SystemHealth } from '@/components/SystemHealth';
import { TrendsChart } from '@/components/TrendsChart';

export default function Home() {
  return (
    <main className="mx-auto max-w-7xl px-6 py-8">
      <Header />

      <section className="mb-6">
        <PriceCardsRow />
      </section>

      <section className="mb-6">
        <h2 className="mb-3 text-lg font-semibold text-slate-800">
          Historical trends
        </h2>
        <TrendsChart />
      </section>

      <section className="mb-6">
        <SystemHealth />
      </section>
    </main>
  );
}
