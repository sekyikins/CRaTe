import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CRaTe — Precision Physical Goods & Modern Commerce",
  description:
    "CRaTe physical-products e-commerce storefront with real-time inventory, configurable fulfilment, and full order tracking.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-stone-50 text-zinc-900 antialiased"
      >
        {children}
      </body>
    </html>
  );
}
