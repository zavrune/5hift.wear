"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Shirt,
  Layers,
  ShoppingBag,
  Users,
  Truck,
  Boxes,
  Settings,
  Store,
  LogOut,
} from "lucide-react";

interface AdminSidebarProps {
  onClose?: () => void;
}

export default function AdminSidebar({ onClose }: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const menuItems = [
    { label: "نظرة عامة", href: "/admin", icon: LayoutDashboard },
    { label: "الطلبات", href: "/admin/orders", icon: ShoppingBag },
    { label: "المنتجات", href: "/admin/products", icon: Shirt },
    { label: "التصنيفات", href: "/admin/categories", icon: Layers },
    { label: "المخزون", href: "/admin/inventory", icon: Boxes },
    { label: "أسعار التوصيل (58 ولاية)", href: "/admin/delivery", icon: Truck },
    { label: "شركات الشحن", href: "/admin/shipping", icon: Truck },
    { label: "الزبائن", href: "/admin/customers", icon: Users },
    { label: "إعدادات المتجر", href: "/admin/settings", icon: Settings },
  ];

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/admin/login");
  };

  return (
    <aside className="w-64 bg-[#111111] text-white flex flex-col h-full border-l border-zinc-800">
      {/* Brand Header */}
      <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
        <Link href="/admin" className="flex items-center gap-1.5">
          <span className="shift-logo text-2xl font-black text-white">5HIFT</span>
          <span className="text-[10px] bg-white text-black font-bold px-1.5 py-0.5 rounded font-mono">
            ADMIN
          </span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 px-3 block mb-2">
          إدارة المتجر
        </span>

        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                isActive
                  ? "bg-white text-[#111111] shadow-md font-bold"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800/60"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Actions */}
      <div className="p-4 border-t border-zinc-800 space-y-2">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between px-3 py-2 text-xs text-zinc-400 hover:text-white hover:bg-zinc-800/60 rounded-lg transition"
        >
          <span className="flex items-center gap-2">
            <Store className="w-4 h-4" />
            <span>معاينة المتجر المباشر</span>
          </span>
          <span className="text-[10px] bg-zinc-800 px-1.5 py-0.5 rounded">فتح</span>
        </Link>

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-950/40 hover:text-red-300 rounded-lg transition text-right"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </aside>
  );
}
