"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Menu, X, PackageCheck, PhoneCall } from "lucide-react";
import SearchModal from "./SearchModal";

export default function Header() {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);
  const preserveFocusForSearchRef = useRef(false);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const bodyOverflow = document.body.style.overflow;
    const rootOverflow = document.documentElement.style.overflow;
    const trigger = menuTriggerRef.current;

    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileMenuOpen(false);
    };
    const desktopBreakpoint = window.matchMedia("(min-width: 1024px)");
    const handleBreakpointChange = (event: MediaQueryListEvent) => {
      if (event.matches) setIsMobileMenuOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    desktopBreakpoint.addEventListener("change", handleBreakpointChange);
    menuCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = rootOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      desktopBreakpoint.removeEventListener("change", handleBreakpointChange);
      const preserveFocusForSearch = preserveFocusForSearchRef.current;
      preserveFocusForSearchRef.current = false;
      if (!preserveFocusForSearch && trigger?.isConnected && !window.matchMedia("(min-width: 1024px)").matches) trigger.focus();
    };
  }, [isMobileMenuOpen]);

  const navLinks = [
    { label: "الرئيسية", href: "/" },
    { label: "الرجال", href: "/collection/men" },
    { label: "النساء", href: "/collection/women" },
    { label: "التصنيفات", href: "/categories" },
    { label: "وصل حديثاً", href: "/collection/new-arrivals" },
    { label: "الأكثر مبيعاً", href: "/collection/best-sellers" },
    { label: "اتصل بنا", href: "/contact" },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#e5e5e5] transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-18 sm:h-20">
            {/* Mobile Menu Button */}
            <div className="flex items-center lg:hidden">
              <button
                ref={menuTriggerRef}
                onClick={() => {
                  preserveFocusForSearchRef.current = false;
                  setIsMobileMenuOpen(true);
                }}
                className="p-2 text-[#111111] hover:text-[#858585] transition focus:outline-none"
                aria-label="القائمة"
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-navigation-drawer"
              >
                <Menu className="w-6 h-6" />
              </button>
            </div>

            {/* Brand Logo - 5HIFT Wordmark */}
            <div className="flex items-center gap-2">
              <Link href="/" className="flex flex-col items-start group">
                <div className="flex items-center gap-1.5">
                  <span className="shift-logo text-2xl sm:text-3xl tracking-tighter font-black text-[#111111] group-hover:opacity-90 transition">
                    5HIFT
                  </span>
                  <span className="w-2 h-2 rounded-full bg-[#111111] inline-block mb-1 group-hover:scale-125 transition"></span>
                </div>
                <span className="text-[9px] sm:text-[10px] tracking-[0.25em] font-bold text-[#858585] uppercase -mt-1 font-mono">
                  SHIFT YOUR STYLE.
                </span>
              </Link>
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center space-x-reverse space-x-6">
              {navLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`text-sm font-semibold transition py-1 relative ${
                      isActive
                        ? "text-[#111111] font-bold"
                        : "text-[#555] hover:text-[#111111]"
                    }`}
                  >
                    {link.label}
                    {isActive && (
                      <span className="absolute bottom-0 right-0 left-0 h-[2px] bg-[#111111] rounded-full"></span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Right Quick Action Icons */}
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Search Icon */}
              <button
                onClick={() => setIsSearchOpen(true)}
                className="p-2 text-[#111111] hover:bg-[#f2f2f2] rounded-full transition flex items-center gap-1"
                title="بحث"
              >
                <Search className="w-5 h-5" />
                <span className="hidden sm:inline text-xs font-medium text-[#858585]">
                  بحث
                </span>
              </button>

              {/* Order Track Button */}
              <Link
                href="/track-order"
                className="hidden sm:flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border border-[#e5e5e5] hover:border-[#111111] text-[#111111] transition bg-white"
                title="تتبع طلبيتك"
              >
                <PackageCheck className="w-4 h-4 text-[#858585]" />
                <span>تتبع طلبي</span>
              </Link>

              {/* Algerian Delivery Badge in Header */}
              <div className="hidden xl:flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-[#f2f2f2] text-[#111111]">
                <span>🇩🇿 58 ولاية</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="إغلاق القائمة"
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <aside
            id="mobile-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="القائمة الرئيسية"
            className="absolute inset-y-0 right-0 max-w-xs w-full bg-white shadow-xl flex flex-col"
          >
            <div className="p-4 border-b border-[#e5e5e5] flex items-center justify-between">
              <div>
                <span className="shift-logo text-xl font-black text-[#111111]">5HIFT</span>
                <p className="text-[9px] tracking-widest text-[#858585]">SHIFT YOUR STYLE.</p>
              </div>
              <button
                ref={menuCloseRef}
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-full hover:bg-[#f2f2f2] text-[#111111]"
                aria-label="إغلاق القائمة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              <button
                onClick={() => {
                  preserveFocusForSearchRef.current = true;
                  setIsMobileMenuOpen(false);
                  setIsSearchOpen(true);
                }}
                className="w-full flex items-center justify-between p-3 bg-[#f2f2f2] rounded-lg text-sm font-semibold text-[#111111] mb-4"
              >
                <span className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-[#858585]" />
                  <span>البحث عن قطعة...</span>
                </span>
                <span className="text-xs text-[#858585]">فتح</span>
              </button>

              <nav aria-label="التنقل الرئيسي">
                <div className="space-y-1">
                  {navLinks.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`block px-3 py-2.5 rounded-lg text-base font-semibold transition ${
                        pathname === link.href
                          ? "bg-[#111111] text-white"
                          : "text-[#111111] hover:bg-[#f2f2f2]"
                      }`}
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>

                <div className="pt-6 mt-6 border-t border-[#e5e5e5] space-y-2">
                  <Link
                    href="/track-order"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#111111] hover:bg-[#f2f2f2] rounded-lg"
                  >
                    <PackageCheck className="w-4 h-4 text-[#858585]" />
                    <span>تتبع طلبيتي بالرقم</span>
                  </Link>
                  <Link
                    href="/contact"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#111111] hover:bg-[#f2f2f2] rounded-lg"
                  >
                    <PhoneCall className="w-4 h-4 text-[#858585]" />
                    <span>اتصل بنا / خدمة الزبائن</span>
                  </Link>
                </div>
              </nav>
            </div>

            <div className="p-4 bg-[#f2f2f2] text-center text-xs text-[#858585]">
              <p>توصيل لكافة الـ 58 ولاية جزائرية 🇩🇿</p>
              <p className="mt-1 font-semibold text-[#111111]">الدفع عند الاستلام</p>
            </div>
          </aside>
        </div>
      )}

      <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </>
  );
}
