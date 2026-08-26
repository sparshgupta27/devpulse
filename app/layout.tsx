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
  title: "DevPulse — Repo Insights Tool",
  description:
    "Answers operational questions about a repo's review process from its GitHub event stream — plus grounded codebase Q&A and a structure graph.",
  keywords: ["GitHub insights", "PR review latency", "codebase Q&A", "repo analytics", "engineering tooling"],
  openGraph: {
    title: "DevPulse",
    description: "Answers operational questions about a repo's review process from its GitHub event stream",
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
      <body className={`${manrope.variable} ${jetbrainsMono.variable} font-sans`} style={{ fontFamily: "var(--font-sans), system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
