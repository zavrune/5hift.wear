"use client";

import Link from "next/link";
import { Truck, ShieldCheck, RefreshCw, Phone, MessageSquare, MapPin } from "lucide-react";
import { useStoreContactSettings } from "@/hooks/useStoreContactSettings";
import { DEFAULT_INSTAGRAM_URL, getTelephoneHref, getWhatsAppHref } from "@/lib/store-contact";

export default function Footer() {
  const settings = useStoreContactSettings();
  const phoneHref = getTelephoneHref(settings?.phone);
  const whatsappHref = getWhatsAppHref(settings?.whatsappNumber);
  return (
    <footer className="bg-[#111111] text-white border-t border-[#222]">
      {/* Guarantees Bar */}
      <div className="border-b border-[#222] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#222] flex items-center justify-center mb-3 text-white">
                <Truck className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold">توصيل لـ 58 ولاية</h4>
              <p className="text-xs text-[#858585] mt-1">شحن سريع إلى باب المنزل أو المكتب</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#222] flex items-center justify-center mb-3 text-white">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold">الدفع عند الاستلام</h4>
              <p className="text-xs text-[#858585] mt-1">افحص وعاين قطعتك قبل الدفع</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#222] flex items-center justify-center mb-3 text-white">
                <RefreshCw className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold">استبدال المقاس</h4>
              <p className="text-xs text-[#858585] mt-1">إمكانية تبديل المقاس خلال 48 ساعة</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-[#222] flex items-center justify-center mb-3 text-white">
                <Phone className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold">خدمة زبائن مستمرة</h4>
              <p className="text-xs text-[#858585] mt-1">متابعة هاتفية وتأكيد القياسات</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 lg:gap-12">
          {/* Brand Col */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-1.5">
              <span className="shift-logo text-3xl font-black tracking-tighter text-white">5HIFT</span>
              <span className="w-2 h-2 rounded-full bg-white inline-block mb-1"></span>
            </div>
            <p className="text-xs tracking-[0.25em] font-mono text-[#858585] uppercase">
              SHIFT YOUR STYLE.
            </p>
            <p className="text-sm text-[#858585] leading-relaxed max-w-sm">
              العلامة الجزائرية الرائدة في الأزياء العصرية والستريتوير. نبتكر قطعاً عملية بجودة استثنائية وخامات قطنية ممتازة تلائم أسلوب حياتك اليومي.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <a
                href={settings?.instagramUrl || DEFAULT_INSTAGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="w-9 h-9 rounded-full bg-[#222] hover:bg-white hover:text-black flex items-center justify-center transition"
                aria-label="Instagram"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="w-9 h-9 rounded-full bg-[#222] hover:bg-emerald-600 hover:text-white flex items-center justify-center transition"
                  aria-label="WhatsApp"
                >
                  <MessageSquare className="w-4 h-4" />
                </a>
              )}
              {phoneHref && (
                <a
                  href={phoneHref}
                  className="w-9 h-9 rounded-full bg-[#222] hover:bg-white hover:text-black flex items-center justify-center transition"
                  aria-label="Phone"
                >
                  <Phone className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          {/* Navigation Links */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-4">
              التشكيلات
            </h3>
            <ul className="space-y-2.5 text-sm text-[#858585]">
              <li>
                <Link href="/collection/men" className="hover:text-white transition">
                  تشكيلة الرجال
                </Link>
              </li>
              <li>
                <Link href="/collection/women" className="hover:text-white transition">
                  تشكيلة النساء
                </Link>
              </li>
              <li>
                <Link href="/collection/new-arrivals" className="hover:text-white transition">
                  وصل حديثاً
                </Link>
              </li>
              <li>
                <Link href="/collection/best-sellers" className="hover:text-white transition">
                  الأكثر طلباً ومبيعاً
                </Link>
              </li>
              <li>
                <Link href="/categories" className="hover:text-white transition">
                  جميع التصنيفات
                </Link>
              </li>
            </ul>
          </div>

          {/* Quick Categories */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-4">
              التصنيفات
            </h3>
            <ul className="space-y-2.5 text-sm text-[#858585]">
              <li>
                <Link href="/categories/hoodies" className="hover:text-white transition">
                  هوديز أوفرسايز
                </Link>
              </li>
              <li>
                <Link href="/categories/t-shirts" className="hover:text-white transition">
                  تيشرتات ستوديو
                </Link>
              </li>
              <li>
                <Link href="/categories/pants" className="hover:text-white transition">
                  سراويل كارجو
                </Link>
              </li>
              <li>
                <Link href="/categories/jackets" className="hover:text-white transition">
                  جاكيتات وبومبر
                </Link>
              </li>
              <li>
                <Link href="/categories/jeans" className="hover:text-white transition">
                  جينز وايد ليغ
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Service & Algerian Info */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-4">
              خدمة الزبائن
            </h3>
            <ul className="space-y-2.5 text-sm text-[#858585]">
              <li>
                <Link href="/track-order" className="hover:text-white transition">
                  تتبع حالة الطلبية
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white transition">
                  الاتصال بخدمة العملاء
                </Link>
              </li>
              <li className="flex items-center gap-1.5 text-xs text-[#858585] pt-1">
                <MapPin className="w-3.5 h-3.5 text-white" />
                <span>الجزائر العاصمة، الجزائر</span>
              </li>
              {settings?.phone && (
                <li className="text-xs text-[#858585]">
                  الهاتف: <span className="font-mono text-white" dir="ltr">{settings.phone}</span>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-10 mt-10 border-t border-[#222] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#858585]">
          <p>© {new Date().getFullYear()} 5HIFT CLOTHING ALGERIA. جميع الحقوق محفوظة.</p>
          <div className="flex items-center gap-4">
            <span>التوصيل عبر Yalidine & ZR Express</span>
            <span>•</span>
            <span>العملة: الدينار الجزائري (DZD)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
