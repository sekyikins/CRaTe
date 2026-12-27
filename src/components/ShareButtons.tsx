"use client";

import { useState } from "react";
import { Share2, Copy, Check } from "lucide-react";

export function ShareButtons({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  const wa = `https://wa.me/?text=${encodeURIComponent(`${title} - ${url}`)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-none border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background">
        <Share2 className="h-3.5 w-3.5" /> Share on WhatsApp
      </a>
      <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-none border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background">
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
