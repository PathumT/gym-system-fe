import { useWriteMutation } from './use-write-mutation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ImageIcon, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { requestError } from './api-ui';
import { api } from './config';
import { Button } from './components/ui/button';
import { ImageFilePicker } from './components/ui/image-file-picker';

function usePrivateImage(route: string, enabled: boolean) {
  return useQuery({
    queryKey: ['private-image', route], enabled,
    queryFn: async () => (await api.get<Blob>(route, { responseType: 'blob' })).data,
  });
}

function useObjectUrl(blob?: Blob | null) {
  const [preview, setPreview] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setPreview({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return preview && preview.blob === blob ? preview.url : undefined;
}

export function PrivateImage({ route, alt, className, width = 96, enabled = true }: {
  route: string; alt: string; className?: string; width?: number; enabled?: boolean;
}) {
  const image = usePrivateImage(route, enabled);
  const url = useObjectUrl(image.data);
  return enabled && url ? <img src={url} className={className} width={width} height={width} alt={alt} /> : null;
}

export function ImageUploader({
  route, label, alt, hasImage, onUploaded, allowWebp = true, readOnly = false, fieldName = 'image',
  saveLabel = 'Upload image', heading: Heading = 'h3',
}: {
  route: string;
  label: string;
  alt: string;
  hasImage: boolean;
  onUploaded: () => void;
  allowWebp?: boolean;
  readOnly?: boolean;
  fieldName?: 'image' | 'photo';
  saveLabel?: string;
  heading?: 'h2' | 'h3';
}) {
  const cache = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [loadedPreview, setLoadedPreview] = useState<string>();
  const [unreadableUrl, setUnreadableUrl] = useState<string>();
  const saved = usePrivateImage(route, hasImage);
  const currentUrl = useObjectUrl(saved.data);
  const pendingUrl = useObjectUrl(file);
  const upload = useWriteMutation({
    successMessage: label + ' saved.',
    mutationFn: async (selection: File) => {
      const data = new FormData();
      data.set(fieldName, selection);
      await api.post(route, data);
    },
    onSuccess: async (_result, selection) => {
      await cache.cancelQueries({ queryKey: ['private-image', route] });
      cache.setQueryData(['private-image', route], selection);
      setFile(null);
      onUploaded();
      void cache.invalidateQueries({ queryKey: ['private-image', route] });
    },
  });
  function selectFile(selection: File | null) {
    upload.reset();
    setFile(selection);
  }
  const url = pendingUrl ?? currentUrl;
  const unreadable = Boolean(url && url === unreadableUrl);
  return <section className="image-uploader" aria-label={label}>
    <div className="image-uploader-preview">
      <div className="image-preview" data-field={fieldName} data-contain={!allowWebp || undefined}>
        {url && !unreadable ? <img src={url} alt={pendingUrl ? `Selected ${label.toLowerCase()} preview` : alt}
          onLoad={pendingUrl ? () => setLoadedPreview(pendingUrl) : undefined}
          onError={() => setUnreadableUrl(url)} />
          : <ImageIcon size={26} aria-hidden="true" />}
      </div>
      <div className="image-preview-details">
        <Heading>{label}</Heading>
        {file ? <p title={file.name}>{file.name} <span className="image-file-size">({Math.max(1, Math.round(file.size / 1024)).toLocaleString()} KB)</span></p>
          : <p>{saved.isError || unreadable ? 'The saved image could not be loaded.' : url ? 'Current image' : hasImage ? 'Loading saved image…' : 'No image uploaded'}</p>}
      </div>
    </div>
    {!readOnly && <form onSubmit={(event) => {
      event.preventDefault();
      if (file && pendingUrl && pendingUrl === loadedPreview && !upload.isPending) upload.mutate(file);
    }}>
      <ImageFilePicker label={label} onFileChange={selectFile} allowWebp={allowWebp} selected={!!file} busy={upload.isPending} />
      {file && <div className="actions image-upload-actions">
        <Button type="submit" disabled={upload.isPending || !pendingUrl || pendingUrl !== loadedPreview}>{upload.isPending ? 'Uploading…' : saveLabel}</Button>
        <Button variant="ghost" disabled={upload.isPending} onClick={() => selectFile(null)}><X size={16} aria-hidden="true" />Clear selection</Button>
      </div>}
      {file && unreadable && <p className="image-feedback" role="alert">This image could not be opened. Choose another file.</p>}
      {upload.isError && <p className="image-feedback" role="alert">{requestError(upload.error)}</p>}
    </form>}
  </section>;
}
