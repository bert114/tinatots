import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { findPrintSlots, printPapers, renderBoothPrint } from '../../lib/booth-print';

const control = 'bs-focus min-h-11 rounded-lg border border-berry/40 bg-paper px-3 text-sm';

export function BoothPrintEditor({ photo, onClose, onOpenStudio }) {
  const api = useApiClient();
  const client = useQueryClient();
  const preview = useRef(null);
  const [paper, setPaper] = useState('Cream');
  const [frame, setFrame] = useState('Strip');
  const [style, setStyle] = useState('original');
  const [paired, setPaired] = useState(false);
  const source = useQuery({
    queryKey: ['booth-print-source', photo.id],
    queryFn: async ({ signal }) => {
      const blob = await api.photos.downloadBlob(photo.id, { version: 'original' }, { signal });
      const image = new Image();
      const url = URL.createObjectURL(blob);
      try {
        image.src = url;
        await image.decode();
        return image;
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  });
  const image = source.data;
  const slots = useMemo(() => image && findPrintSlots(photo.filename, image.width, image.height), [image, photo.filename]);
  useLayoutEffect(() => {
    if (image) renderBoothPrint(preview.current, image, slots, { paper, frame, paired, style });
  }, [image, slots, paper, frame, paired, style]);

  const save = useMutation({
    mutationFn: async () => {
      const blob = await new Promise((resolve, reject) => preview.current.toBlob(
        value => value ? resolve(value) : reject(new Error('Unable to encode this print.')), 'image/jpeg', 0.94
      ));
      const { items: [signed] } = await api.photos.presignBatch([{
        filename: `photostudio-print-${frame}-${slots?.length ?? 1}x${paired ? 2 : 1}-${Date.now()}.jpg`, mimeType: blob.type, sizeBytes: blob.size,
        capturedAt: photo.capturedAt || new Date().toISOString(),
      }]);
      await api.photos.uploadBinary(signed, blob);
      await api.photos.complete(signed.photoId);
    },
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: ['photos'] }),
      client.invalidateQueries({ queryKey: ['auth', 'me'] }),
    ]),
  });
  return (
    <section className="max-h-dvh w-full max-w-3xl overflow-auto rounded-2xl bg-paper p-5 text-berry">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">Edit booth print</h2>
        <button className={control} onClick={onClose}>Close</button>
      </header>
      <div className="grid gap-5 sm:grid-cols-[1fr_13rem]">
        <div className="grid min-h-40 place-items-center rounded-lg bg-matte p-4 text-paper">
          {image ? <canvas ref={preview} aria-label="Edited booth print preview" className="max-h-[58dvh] max-w-full object-contain" /> :
            source.isError ? <button onClick={() => source.refetch()}>Print unavailable · Retry</button> : 'Loading print…'}
        </div>
        <div className="flex flex-col gap-3">
          <label className="grid gap-1">Frame<select disabled={save.isPending} className={control} value={frame} onChange={e => { setFrame(e.target.value); save.reset(); }}>
            {['Strip', 'Film', 'Instant'].map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label className="grid gap-1">Paper theme<select disabled={save.isPending} className={control} value={paper} onChange={e => { setPaper(e.target.value); save.reset(); }}>
            {Object.keys(printPapers).map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label className="grid gap-1">Photo style<select disabled={save.isPending} className={control} value={style} onChange={e => { setStyle(e.target.value); save.reset(); }}>
            <option value="original">As captured</option><option value="bw">Black and white</option><option value="vintage">Vintage</option>
          </select></label>
          {slots?.[0]?.memeRect && <label><input type="checkbox" disabled={save.isPending} checked={paired} onChange={e => { setPaired(e.target.checked); save.reset(); }} /> Include meme references</label>}
          <button className="bs-focus min-h-11 rounded-lg bg-berry px-3 text-paper disabled:opacity-60" disabled={!image || save.isPending || save.isSuccess} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save print as copy'}
          </button>
          <button className={control} onClick={onOpenStudio}>Open Studio tools</button>
          <p role="status">{save.isSuccess ? 'Print saved to Library.' : save.error?.message}</p>
        </div>
      </div>
    </section>
  );
}
