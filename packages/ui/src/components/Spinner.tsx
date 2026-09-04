import { cn } from '../cn';

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('fl-spinner', className)} role="status" aria-label="Loading" />;
}
