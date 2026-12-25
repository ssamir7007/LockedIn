import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LockedIn — Turn ambition into action", template: "%s | LockedIn" },
  description: "A personalized success roadmap and interview prep platform for computer science students.",
};

export const viewport: Viewport = { themeColor: "#0c0d0d", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className="antialiased"><a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-lime-300 focus:p-3 focus:text-black">Skip to content</a>{children}</body></html>;
}
