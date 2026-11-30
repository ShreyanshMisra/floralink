import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Instrument_Sans } from "next/font/google";

import { resolveSiteUrl } from "@/lib/site-url";

import "leaflet/dist/leaflet.css";
import "./globals.css";
import { Providers } from "./providers";

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#164e37",
};

const description =
  "An AI browsing agent drafts biodiversity sightings through WebMCP tools. A person reviews the draft, adds evidence, and submits it.";

export const metadata: Metadata = {
  metadataBase: new URL(resolveSiteUrl()),
  title: {
    default: "FloraLink: agent-assisted biodiversity reporting",
    template: "%s | FloraLink",
  },
  description,
  openGraph: {
    type: "website",
    siteName: "FloraLink",
    title: "FloraLink: agent-assisted biodiversity reporting",
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: "FloraLink: agent-assisted biodiversity reporting",
    description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
