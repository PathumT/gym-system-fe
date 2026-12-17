import { clsx } from 'clsx';
import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';

export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return <span className="native-select">
    <select data-slot="native-select" className={clsx('native-select-field', className)} {...props} />
    <ChevronDown size={16} aria-hidden="true" />
  </span>;
}
