import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "cardsharp",
  description: "Card rewards optimizer",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <nav className="flex gap-4 overflow-x-auto whitespace-nowrap border-b px-4 py-3 text-sm sm:px-8">
          <Link href="/" className="font-semibold">cardsharp</Link>
          <Link href="/transactions">Transactions</Link>
          <Link href="/credits">Credits</Link>
          <Link href="/lookup">Which card?</Link>
          <Link href="/accounts">Accounts</Link>
          <Link href="/settings">Settings</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
