import { cn } from '../../utils/cn';

const variants = {
  success: 'badge-success',
  warning: 'badge-warning',
  error: 'badge-error',
  info: 'badge-info',
  gold: 'badge-gold',
  default: 'bg-white/10 text-slate-300 border border-white/10',
};

export function Badge({ children, variant = 'default', className, dot = false }) {
  return (
    <span className={cn('badge', variants[variant], className)}>
      {dot && (
        <span className={cn('w-1.5 h-1.5 rounded-full', {
          'bg-green-400': variant === 'success',
          'bg-yellow-400': variant === 'warning',
          'bg-red-400': variant === 'error',
          'bg-blue-400': variant === 'info',
          'bg-gold-500': variant === 'gold',
          'bg-slate-400': variant === 'default',
        })} />
      )}
      {children}
    </span>
  );
}

// One label/colour per status value used anywhere in the app
// (journey, train, booking payment, ticket and user role values).
const STATUS = {
  scheduled:   { label: 'Scheduled',   variant: 'gold' },
  departed:    { label: 'Departed',    variant: 'info' },
  active:      { label: 'Active',      variant: 'success' },
  completed:   { label: 'Completed',   variant: 'info' },
  cancelled:   { label: 'Cancelled',   variant: 'error' },
  delayed:     { label: 'Delayed',     variant: 'warning' },
  maintenance: { label: 'Maintenance', variant: 'warning' },
  inactive:    { label: 'Inactive',    variant: 'default' },
  paid:        { label: 'Paid',        variant: 'success' },
  pending:     { label: 'Pending',     variant: 'warning' },
  refunded:    { label: 'Refunded',    variant: 'info' },
  valid:       { label: 'Valid',       variant: 'success' },
  passenger:   { label: 'Passenger',   variant: 'info' },
  admin:       { label: 'Admin',       variant: 'gold' },
  super_admin: { label: 'Super Admin', variant: 'error' },
};

export function StatusBadge({ status, dot = true }) {
  const config = STATUS[status?.toLowerCase()] ?? { label: status || 'Unknown', variant: 'default' };
  return <Badge variant={config.variant} dot={dot}>{config.label}</Badge>;
}
