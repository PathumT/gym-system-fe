import { clsx } from 'clsx';
import type { ComponentProps } from 'react';

export function TableContainer({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="table-container" className={clsx('table-wrap', className)} {...props} />;
}

export function Table(props: ComponentProps<'table'>) {
  return <table data-slot="table" {...props} />;
}

export function TableHeader(props: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" {...props} />;
}

export function TableBody(props: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" {...props} />;
}

export function TableRow(props: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" {...props} />;
}

export function TableHead(props: ComponentProps<'th'>) {
  return <th data-slot="table-head" scope="col" {...props} />;
}

export function TableCell(props: ComponentProps<'td'>) {
  return <td data-slot="table-cell" {...props} />;
}

export function TableCaption(props: ComponentProps<'caption'>) {
  return <caption data-slot="table-caption" {...props} />;
}
