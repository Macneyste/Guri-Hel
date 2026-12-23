import type { ReactNode } from 'react';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid justify-items-start gap-3 rounded-card border border-line bg-surface p-4">
      <h2 className="text-title">{title}</h2>
      {children}
    </section>
  );
}
