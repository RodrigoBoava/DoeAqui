"use client";

import { useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ShareButtons({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);

  const url = () => `${window.location.origin}${path}`;

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, url: url() });
      } catch {
        // usuário cancelou
      }
      return;
    }
    await copy();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
    } catch {
      window.prompt("Copie o link:", url());
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const whatsapp = () =>
    window.open(`https://wa.me/?text=${encodeURIComponent(`${title} ${url()}`)}`, "_blank", "noopener,noreferrer");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={share}>
        <Share2 aria-hidden /> Compartilhar
      </Button>
      <Button variant="outline" size="sm" onClick={whatsapp}>
        WhatsApp
      </Button>
      <Button variant="ghost" size="sm" onClick={copy} aria-live="polite">
        {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
        {copied ? "Link copiado" : "Copiar link"}
      </Button>
    </div>
  );
}
