import { clsx } from 'clsx';
import type { ComponentProps } from 'react';

export function Badge({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="badge" className={clsx('member-status', className)} {...props} />;
}
