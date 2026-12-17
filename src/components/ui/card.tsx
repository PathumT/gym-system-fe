import { clsx } from 'clsx';
import type { ComponentProps } from 'react';

type CardProps = ComponentProps<'div'> & { as?: 'div' | 'section' | 'article' };

export function Card({ as: Component = 'div', className, ...props }: CardProps) {
  return <Component data-slot="card" className={clsx('panel', className)} {...props} />;
}
