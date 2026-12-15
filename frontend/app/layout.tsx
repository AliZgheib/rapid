import type { Metadata } from "next";
import { Bricolage_Grotesque, Public_Sans } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
});

const text = Public_Sans({
  variable: "--font-text",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Safest Route Planning",
    template: "%s | Safest Route Planning",
  },
  description: "COMP 8700 Team T02: search algorithms on a street map with risk scores",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      {/* Browser extensions inject attributes into <body> before React loads. */}
      <body suppressHydrationWarning>
        <Header />
        {children}
      </body>
    </html>
  );
}
