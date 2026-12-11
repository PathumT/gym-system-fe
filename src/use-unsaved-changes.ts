import { useEffect, useState, type MouseEvent } from 'react';

export function useUnsavedChanges() {
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);
  return {
    mark: () => setDirty(true),
    clear: () => setDirty(false),
    confirm: (event: MouseEvent) => {
      if (dirty && !window.confirm('Leave this form and discard the unsaved changes?')) event.preventDefault();
    },
  };
}
