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
      <head>
        {/* Optional "ARPU+" look: set before first paint from localStorage, or with ?skin=arpu / ?skin=classic in the link. */}
        <script dangerouslySetInnerHTML={{ __html: `try{var u=new URLSearchParams(location.search).get("skin");if(u==="arpu"||u==="classic")localStorage.setItem("taskr-skin",u);if(localStorage.getItem("taskr-skin")==="arpu")document.documentElement.dataset.skin="arpu"}catch(e){}` }} />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap" />
      </head>
      <body className="min-h-dvh">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {children}
          <Pwa />
        </ThemeProvider>
      </body>
    </html>
  );
}
