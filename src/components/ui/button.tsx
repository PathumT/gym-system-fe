import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';

const button = cva('inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2', {
  variants: {
    variant: { default: 'primary', outline: '' },
  },
  defaultVariants: { variant: 'default' },
});

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof button>;

export function Button({ className, variant, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={twMerge(clsx(button({ variant }), className))} {...props} />;
}
