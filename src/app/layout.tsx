import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Oak Fitness", template: "%s · Oak Fitness" },
  description: "Weekly check-ins, diet and training plans for Oak Fitness clients.",
  // Icons come from src/app/icon.png and apple-icon.png; the manifest is src/app/manifest.ts.
  applicationName: "Oak Fitness",
  appleWebApp: { capable: true, title: "Oak", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#1c1c1c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} antialiased`}>{children}</body>
    </html>
  );
}
