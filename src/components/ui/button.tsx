import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';

const button = cva('button', {
  variants: {
    variant: { default: 'primary', outline: '', ghost: 'button-ghost', destructive: 'button-destructive' },
    size: { default: '', icon: 'button-icon' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof button> & { asChild?: boolean };

export function Button({ asChild, className, variant, size, type, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return <Component data-slot="button" type={asChild ? type : type ?? 'button'}
    className={twMerge(clsx(button({ variant, size }), className))} {...props} />;
}
