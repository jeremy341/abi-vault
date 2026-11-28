import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
  icon,
  size,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  size?: "sm";
}) {
  return (
    <div className="ui-empty" data-size={size} role="status">
      {icon ? <span className="ui-tile" aria-hidden="true">{icon}</span> : null}
      <strong className="ui-empty-title">{title}</strong>
      {description ? <span className="ui-empty-desc">{description}</span> : null}
      {action ? <div className="ui-empty-action">{action}</div> : null}
    </div>
  );
}
