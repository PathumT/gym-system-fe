import { Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { ConfirmAction } from './alert-dialog';
import { Button } from './button';

type EditProps = { name: string; disabled?: boolean } & (
  { to: string; onClick?: never } | { to?: never; onClick: () => void }
);

export function RowEdit({ name, to, onClick, disabled }: EditProps) {
  const label = 'Edit ' + name;
  const icon = <Pencil size={16} aria-hidden="true" />;
  return to && !disabled
    ? <Button asChild variant="outline" className="row-action"><Link to={to} title={label} aria-label={label}>{icon}</Link></Button>
    : <Button variant="outline" className="row-action" title={label} aria-label={label} disabled={disabled} onClick={onClick}>{icon}</Button>;
}

type DeleteProps = { label?: string; name: string; description: string; disabled?: boolean; onConfirm: () => void };

export function RowDelete({ name, label = 'Delete', ...props }: DeleteProps) {
  return <ConfirmAction {...props} destructive label={label} title={label + ' ' + name + '?'}
    triggerLabel={label + ' ' + name} triggerIcon={<Trash2 size={16} aria-hidden="true" />} />;
}
