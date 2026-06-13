import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter"
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono"
});

export const metadata: Metadata = {
  title: "DevPulse — Engineering Team Health Dashboard",
  description:
    "Track GitHub activity, PR flow, DORA metrics, code churn, and sustainable work patterns from one operational view.",
  keywords: ["engineering metrics", "DORA", "developer dashboard", "GitHub analytics", "team health"],
  openGraph: {
    title: "DevPulse",
    description: "Engineering team health, flow, and code quality dashboard",
    type: "website"
  }
};

const themeScript = `(function(){var t=localStorage.getItem("devpulse-theme")||"dark";document.documentElement.setAttribute("data-theme",t)})()`;

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${inter.variable} ${jetbrainsMono.variable} font-sans`} style={{ fontFamily: "var(--font-inter), system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
