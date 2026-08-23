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
      <body className={`${manrope.variable} ${jetbrainsMono.variable} font-sans`} style={{ fontFamily: "var(--font-sans), system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
