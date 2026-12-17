import { Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button } from './button';
import { Input } from './input';

const formats = [
  { type: 'image/jpeg', extension: /\.jpe?g$/i },
  { type: 'image/png', extension: /\.png$/i },
  { type: 'image/webp', extension: /\.webp$/i },
];

export function ImageFilePicker({ label, onFileChange, allowWebp = true, maxMB = 3, busy = false, selected = false }: {
  label: string;
  onFileChange: (file: File | null) => void;
  allowWebp?: boolean;
  maxMB?: number;
  busy?: boolean;
  selected?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string>();
  const allowed = allowWebp ? formats : formats.slice(0, 2);

  function select(files: FileList | null) {
    if (!files?.length || busy) return;
    const file = files[0];
    let problem: string | undefined;
    if (files.length > 1) problem = 'Choose one image at a time.';
    else if (!file.size) problem = 'This image is empty. Choose another file.';
    else if (file.size > maxMB * 1024 * 1024) problem = `Choose an image no larger than ${maxMB} MB.`;
    else if (!allowed.some(({ type, extension }) => file.type ? file.type === type : extension.test(file.name))) {
      problem = allowWebp ? 'Choose a JPEG, PNG, or WebP image.' : 'Choose a JPEG or PNG image.';
    }
    setError(problem);
    onFileChange(problem ? null : file);
  }

  return <div className="image-picker" data-dragging={dragging || undefined}
    onDragOver={(event) => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
      if (!busy) setDragging(true);
    }}
    onDragLeave={(event) => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
    }}
    onDrop={(event) => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      setDragging(false);
      select(event.dataTransfer.files);
    }}>
    <Input ref={input} hidden type="file" aria-label={label} accept={allowed.map(({ type }) => type).join(',')}
      disabled={busy} onChange={(event) => {
        select(event.currentTarget.files);
        event.currentTarget.value = '';
      }} />
    <div className="image-picker-controls">
      <Button variant="outline" aria-describedby={hint} aria-label={selected ? `Choose a different ${label.toLowerCase()}` : `Choose ${label.toLowerCase()}`}
        disabled={busy} onClick={() => input.current?.click()}>
        <Upload size={16} aria-hidden="true" />{selected ? 'Change file' : 'Choose file'}
      </Button>
      <div>
        <p className="image-picker-drop-label">or drop it here</p>
        <p className="image-picker-hint" id={hint}>{allowWebp ? 'JPEG, PNG, or WebP' : 'JPEG or PNG'}, up to {maxMB} MB</p>
      </div>
    </div>
    {error && <p className="image-feedback" role="alert">{error}</p>}
  </div>;
}
