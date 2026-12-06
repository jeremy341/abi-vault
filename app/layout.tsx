import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Orchard's type pairing, delivered through next/font (self-hosted at build).
const geistSans = Plus_Jakarta_Sans({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: "variable",
});

const geistMono = JetBrains_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: "variable",
});

export const metadata: Metadata = {
  title: "Abi Vault",
  description: "Klassenfinanzen, Kassen, Belege und Sparziele gemeinsam verwalten.",
  applicationName: "Abi Vault",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Abi Vault",
  },
  // Next emits mobile-web-app-capable. Older versions of iOS read the Apple-prefixed tag.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    // The SVG is the crisp tab icon; app/favicon.ico stays as the fallback that Next adds itself.
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  colorScheme: "light dark",
};

/* Runs before first paint so the stored theme applies without a flash. */
const themeScript = `try{if(localStorage.getItem("abi-theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="de"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
