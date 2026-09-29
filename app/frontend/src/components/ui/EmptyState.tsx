import type { ReactNode } from "react";

/** Elite Intel empty state: centered title and a hint that says what to do next. */
export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="card empty-state" role="status">
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
