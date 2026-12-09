"use client";

import { Menu, Bell, Shield, Store, User } from "lucide-react";
import Link from "next/link";

interface AdminHeaderProps {
  onToggleSidebar?: () => void;
  title?: string;
}

export default function AdminHeader({ onToggleSidebar, title }: AdminHeaderProps) {
  return (
    <header className="bg-white border-b border-[#e5e5e5] h-16 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="p-2 lg:hidden text-[#111111] hover:bg-[#f2f2f2] rounded-lg"
            aria-label="القائمة"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <h1 className="text-base sm:text-lg font-black text-[#111111]">
          {title || "لوحة تحكم 5HIFT"}
        </h1>
      </div>

      <div className="flex items-center gap-3">
        <Link
          href="/"
          target="_blank"
          className="hidden sm:flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#e5e5e5] hover:border-black text-[#111111] transition"
        >
          <Store className="w-3.5 h-3.5 text-[#858585]" />
          <span>زيارة المتجر</span>
        </Link>

        <div className="flex items-center gap-2 pl-2 border-r border-[#e5e5e5]">
          <div className="w-8 h-8 rounded-full bg-[#111111] text-white flex items-center justify-center text-xs font-bold font-mono">
            AD
          </div>
          <div className="hidden md:block text-right">
            <span className="text-xs font-bold text-[#111111] block">مدير المتجر</span>
            <span className="text-[10px] text-[#858585] block font-mono">admin@5hift.dz</span>
          </div>
        </div>
      </div>
    </header>
  );
}
