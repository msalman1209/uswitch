import type { Metadata, Viewport } from "next";
import { Caveat, Inter, Sora } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

const sora = Sora({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-signature",
});

export const metadata: Metadata = {
  title: "NexGen Power Solutions - Compare Energy, Broadband & Utilities",
  description: "NexGen Power Solutions - Save money on your household bills by comparing gas & electricity tariffs, green energy, broadband, and mobile deals.",
  metadataBase: new URL("https://uswitch.vercel.app"),
  openGraph: {
    title: "NexGen Power Solutions - Compare Energy, Broadband & Utilities",
    description: "Save money on your household bills by comparing gas & electricity tariffs, green energy, broadband, and mobile deals.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0a192f" },
    { media: "(prefers-color-scheme: dark)", color: "#070f1e" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable} ${caveat.variable}`}>
      <body className="site-body" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Header />
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
