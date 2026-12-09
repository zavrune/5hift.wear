import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "5HIFT | متجر الملابس العصرية والستريتوير في الجزائر",
  description: "5HIFT - SHIFT YOUR STYLE. متجر ملابس رجالية ونسائية عصرية في الجزائر. توصيل سريع لكافة الـ 58 ولاية، الدفع عند الاستلام.",
  keywords: ["5HIFT", "ملابس الجزائر", "ستريتوير جزائر", "هوديز", "تيشرتات أوفرسايز", "سراويل كارجو", "ملابس نسائية", "توصيل 58 ولاية"],
  openGraph: {
    title: "5HIFT | SHIFT YOUR STYLE",
    description: "العلامة العصرية للألبسة والستريتوير في الجزائر. تشكيلات رجالية ونسائية فاخرة.",
    locale: "ar_DZ",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-white text-[#111111] antialiased selection:bg-[#111111] selection:text-white font-['Cairo',sans-serif]">
        {children}
      </body>
    </html>
  );
}
