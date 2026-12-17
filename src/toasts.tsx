import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ToastContext } from './use-write-mutation';

type Notice = { source: string; message: string; failed: boolean; id: number };
let nextId = 0;

function Toast({ notice, dismiss }: { notice: Notice; dismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(notice.id), notice.failed ? 8500 : 4500);
    return () => window.clearTimeout(timer);
  }, [notice, dismiss]);
  const Icon = notice.failed ? CircleAlert : CircleCheck;
  return <div className="write-toast" role={notice.failed ? 'alert' : 'status'}>
    <Icon size={20} aria-hidden="true" />
    <span>{notice.message}</span>
    <button type="button" aria-label="Dismiss message" onClick={() => dismiss(notice.id)}><X size={17} /></button>
  </div>;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const notify = useCallback((source: string, message: string, failed = false) => {
    const notice = { source, message, failed, id: ++nextId };
    setNotices((current) => [...current.filter((item) => item.source !== source).slice(-2), notice]);
  }, []);
  const dismiss = useCallback((id: number) => setNotices((current) => current.filter((item) => item.id !== id)), []);
  return <ToastContext.Provider value={notify}>
    {children}
    <div className="write-toasts">{notices.map((notice) => <Toast key={notice.id} notice={notice} dismiss={dismiss} />)}</div>
  </ToastContext.Provider>;
}
