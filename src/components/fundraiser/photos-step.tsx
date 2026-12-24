"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { addPhotoAction, removePhotoAction } from "@/app/(site)/criar-arrecadacao/actions";
import { cn } from "@/lib/utils";
import type { FundraiserPhoto } from "@/server/repositories/fundraiser";
import { shrinkImage } from "./shrink-image";

const MAX = 8;

export function PhotosStep({ campaignId, photos, onPhotos, onBusy }: { campaignId: string; photos: FundraiserPhoto[]; onPhotos: (update: (p: FundraiserPhoto[]) => FundraiserPhoto[]) => void; onBusy: (busy: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(0);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (files: File[]) => {
    const room = MAX - photos.length;
    const list = files.slice(0, room);
    setError(files.length > room ? `São no máximo ${MAX} fotos.` : null);
    if (list.length === 0) return;
    onBusy(true);
    setSending(list.length);
    // Uma por vez: a primeira enviada vira a capa, na ordem em que a pessoa escolheu.
    for (const file of list) {
      const data = new FormData();
      data.set("campaign_id", campaignId);
      data.set("file", await shrinkImage(file));
      const r = await addPhotoAction(data).catch(() => null);
      if (r?.ok) onPhotos((p) => [...p, r.photo]);
      else setError(r ? r.error : "Não conseguimos enviar a foto. Confira sua internet e tente de novo.");
      setSending((n) => n - 1);
    }
    onBusy(false);
  };

  const remove = async (photo: FundraiserPhoto) => {
    setError(null);
    onBusy(true);
    const r = await removePhotoAction(campaignId, photo.id).catch(() => null);
    if (r?.ok) onPhotos((p) => p.filter((x) => x.id !== photo.id));
    else setError(r ? r.error : "Não conseguimos remover a foto.");
    onBusy(false);
  };

  return (
    <div>
      <input
        ref={input}
        id="photos"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-label="Escolher fotos"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void send(files);
        }}
      />
      {photos.length < MAX && (
        <button
          type="button"
          disabled={sending > 0}
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void send([...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"))); }}
          className={cn("flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors", over ? "border-hope bg-hope-100" : "border-hope/40 bg-hope-50 hover:border-hope")}
        >
          {sending > 0 ? <Loader2 className="size-8 animate-spin text-hope" aria-hidden /> : <Camera className="size-8 text-hope" aria-hidden />}
          <span className="mt-3 font-display text-lg font-bold text-trust">{sending > 0 ? "Enviando…" : photos.length ? "Adicionar mais fotos" : "Escolher fotos"}</span>
          <span className="mt-1 text-sm text-muted">Do celular ou do computador. Ajustamos o tamanho para você.</span>
        </button>
      )}
      {error && <p className="mt-3 text-sm font-medium text-danger" role="alert">{error}</p>}

      {photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="relative aspect-square overflow-hidden rounded-xl bg-hope-50">
              {p.url && <Image src={p.url} alt={`Foto ${i + 1}`} fill sizes="200px" className="object-cover" />}
              {i === 0 && <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2 text-xs font-bold text-trust">Capa</span>}
              <button type="button" onClick={() => remove(p)} aria-label={`Remover foto ${i + 1}`} className="absolute right-1.5 top-1.5 inline-flex size-9 items-center justify-center rounded-full bg-trust/80 text-white hover:bg-danger">
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">Ao enviar, você confirma que as fotos são reais e que tem autorização de quem aparece nelas.</p>
    </div>
  );
}
