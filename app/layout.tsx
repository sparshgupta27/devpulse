import type { Metadata } from "next";
import { Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-sans"
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono"
});

export const metadata: Metadata = {
  title: "DevPulse — Engineering Intelligence & Repo Insights",
  description:
    "Diagnose review latency, PR bottlenecks, code structure, and grounded codebase Q&A from your GitHub event stream.",
  keywords: ["GitHub insights", "PR review latency", "codebase Q&A", "repo analytics", "engineering tooling"],
  openGraph: {
    title: "DevPulse",
    description: "Engineering Intelligence & Repo Insights from GitHub event streams",
    type: "website"
  }
};

const themeScript = `(function(){var t=localStorage.getItem("devpulse-theme")||"light";document.documentElement.setAttribute("data-theme",t)})()`;

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${manrope.variable} ${jetbrainsMono.variable} font-sans antialiased`} style={{ fontFamily: "var(--font-sans), system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
