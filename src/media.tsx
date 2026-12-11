import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from './config';

export function PrivateImage({ route, alt, className, width = 96, enabled = true }: {
  route: string; alt: string; className?: string; width?: number; enabled?: boolean;
}) {
  const [url, setUrl] = useState<string>();
  const image = useQuery({
    queryKey: ['private-image', route], enabled,
    queryFn: async () => (await api.get<Blob>(route, { responseType: 'blob' })).data,
  });
  useEffect(() => {
    if (!image.data) return;
    const value = URL.createObjectURL(image.data);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [image.data]);
  return enabled && url ? <img src={url} className={className} width={width} height={width} alt={alt} /> : null;
}

export function ImageUploader({ route, label, onUploaded, allowWebp = true }: {
  route: string; label: string; onUploaded: () => void; allowWebp?: boolean;
}) {
  const cache = useQueryClient();
  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > 3 * 1024 * 1024) throw new Error('Select an image under 3 MB.');
      const data = new FormData();
      data.set('image', file);
      await api.post(route, data);
    },
    onSuccess: () => {
      onUploaded();
      void cache.invalidateQueries({ queryKey: ['private-image', route] });
    },
  });
  return <form onSubmit={(event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get('image');
    if (file instanceof File && file.size && !upload.isPending) upload.mutate(file, { onSuccess: () => form.reset() });
  }}>
    <label>{label}<input type="file" name="image" accept={allowWebp ? 'image/png,image/jpeg,image/webp' : 'image/png,image/jpeg'} required /></label>
    <button type="submit" disabled={upload.isPending}>{upload.isPending ? 'Uploading…' : 'Upload image'}</button>
    {upload.isError && <p role="alert">{upload.error.message}</p>}
    {upload.isSuccess && <p role="status">Image saved.</p>}
  </form>;
}
