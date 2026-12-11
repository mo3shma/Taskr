import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { Pwa } from "@/components/pwa";
import "./globals.css";


export const metadata: Metadata = {
  title: "Taskr",
  description: "Team task and project management",
  applicationName: "Taskr",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Taskr", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#191919" }],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
          <Pwa />
        </ThemeProvider>
      </body>
    </html>
  );
}
