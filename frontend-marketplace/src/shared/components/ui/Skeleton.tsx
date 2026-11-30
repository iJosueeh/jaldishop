import React from 'react';
import { cn } from '@/shared/utils/cn';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: 'default' | 'warm';
}

export function Skeleton({
  className,
  tone = 'default',
  ...props
}: SkeletonProps) {
  return (
    <div
      className={cn(
        'rounded-xl',
        tone === 'warm'
          ? 'skeleton-shimmer'
          : 'animate-pulse bg-slate-200/80 dark:bg-slate-800/80',
        className
      )}
      {...props}
    />
  );
}
