import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aura — AI Fitness & Wellness for Women",
  description:
    "Your personalized AI-powered plan to reach your weight and wellness goals — built for women, backed by science.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
