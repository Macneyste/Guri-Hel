import type { ReactNode } from 'react';
import { cx } from './cx';

interface StateProps {
  title: string;
  children?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}

function State({ title, children, icon, action, role }: StateProps & { role: 'status' | 'alert' }) {
  return (
    <div role={role} className="grid justify-items-center gap-2 p-6 text-center">
      {icon}
      <p className="text-title font-semibold">{title}</p>
      {children && <div className="max-w-prose text-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function EmptyState(props: StateProps) {
  return <State {...props} role="status" />;
}

export function ErrorState(props: StateProps) {
  return <State {...props} role="alert" />;
}

/** Decorative. The parent region announces loading with aria-busy or a status text. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cx('animate-pulse rounded-field bg-line', className)} />
  );
}
