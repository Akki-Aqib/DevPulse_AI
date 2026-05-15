import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { AuthProvider } from "@/components/providers/AuthProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DevPulse AI — Understand Any Codebase in Seconds",
  description: "AI-powered code intelligence platform. Connect any GitHub repo and ask natural language questions — get precise, cited answers backed by AST-level code comprehension.",
  keywords: "code intelligence, AI, RAG, codebase understanding, GitHub, developer tools",
  openGraph: {
    title: "DevPulse AI — Code Intelligence Platform",
    description: "Understand any codebase in seconds, not weeks.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className={`${inter.className} bg-[#09090b] text-white antialiased`}>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}