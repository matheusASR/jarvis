import type { ReactNode } from 'react';
import { ArrowUpRight, CircleHelp, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

export function IconTile({
  icon: Icon,
  tone = 'blue',
  size = 19,
}: {
  icon: LucideIcon;
  tone?: string;
  size?: number;
}) {
  return (
    <span className={'icon-tile tone-' + tone} aria-hidden="true">
      <Icon size={size} strokeWidth={1.8} />
    </span>
  );
}
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={'panel ' + className}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function Empty({
  title,
  children,
  icon: Icon = CircleHelp,
}: {
  title: string;
  children?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="empty-state">
      <Icon size={23} aria-hidden="true" />
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}
export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="text-link" to={to}>
      {children}
      <ArrowUpRight aria-hidden="true" size={14} />
    </Link>
  );
}
export function Progress({
  value,
  label,
  tone = 'blue',
}: {
  value: number;
  label: string;
  tone?: string;
}) {
  const percent = Math.max(0, Math.min(100, value));
  return (
    <div
      className={'progress tone-' + tone}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: percent + '%' }} />
    </div>
  );
}
export function Tabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
