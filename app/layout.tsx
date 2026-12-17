import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

import { Preloader, splashScript } from "@/components/preloader";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Driveway Detail",
    template: "%s · Driveway Detail",
  },
  description: "Private booking dashboard for Driveway Detail mobile car detailing (NZ & USA).",
  manifest: "/manifest.webmanifest",
  applicationName: "Driveway Detail",
  appleWebApp: {
    capable: true,
    title: "Driveway Detail",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0C62C5",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-background">
        <script dangerouslySetInnerHTML={{ __html: splashScript }} />
        <Preloader />
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
