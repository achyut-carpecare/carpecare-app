import type { Metadata } from "next";
import { Geist_Mono, Noto_Sans_JP } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/sonner";
import { RouteProgressBar } from "@/components/route-progress-bar";

// Brand typeface: Hiragino Sans where available (the system font on
// Mac/iOS/Safari - referenced by name below, not loaded, since it's an
// Apple system font and can't be self-hosted), falling back to Noto Sans
// JP everywhere else. Used for both body and heading text per the brand
// guideline - it doesn't specify a separate heading typeface.
const notoSansJP = Noto_Sans_JP({
  subsets: ["latin"],
  variable: "--font-noto-sans-jp",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Carpe Care — Connecting care with clinical insight",
  description:
    "Carer-worn video to capture neurological events, share securely with clinicians, and facilitate safety and diagnosis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={cn(
        "h-full",
        "antialiased",
        geistMono.variable,
        "font-sans",
        notoSansJP.variable,
      )}
    >
      <body className="min-h-full flex flex-col">
        <RouteProgressBar />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
