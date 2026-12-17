import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Button } from './button';

type ConfirmActionProps = {
  triggerIcon?: React.ReactNode;
  triggerLabel?: string;
  title: string;
  label: string;
  description: string;
  disabled?: boolean;
  destructive?: boolean;
  onConfirm: () => void;
};

export function ConfirmAction({ triggerIcon, triggerLabel, title, label, description, disabled, destructive, onConfirm }: ConfirmActionProps) {
  return <AlertDialog.Root>
    <AlertDialog.Trigger asChild>
      <Button variant="outline" disabled={disabled} className={triggerIcon ? 'row-action row-remove' : undefined}
        title={triggerLabel} aria-label={triggerLabel}>{triggerIcon ?? label}</Button>
    </AlertDialog.Trigger>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="dialog-overlay" />
      <AlertDialog.Content className="dialog-content">
        <AlertDialog.Title>{title}</AlertDialog.Title>
        <AlertDialog.Description>{description}</AlertDialog.Description>
        <div className="dialog-actions">
          <AlertDialog.Cancel asChild><Button variant="outline">Cancel</Button></AlertDialog.Cancel>
          <AlertDialog.Action asChild>
            <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>{label}</Button>
          </AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}
