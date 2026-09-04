import { cn } from '../cn';

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number | string;
  className?: string;
}

export function Skeleton({ width = '100%', height = 16, borderRadius, className }: SkeletonProps) {
  return (
    <span
      className={cn('fl-skeleton', className)}
      style={{ width, height, borderRadius }}
      aria-hidden="true"
    />
  );
}
