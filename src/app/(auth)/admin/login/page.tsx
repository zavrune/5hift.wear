"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shield, Lock, User, AlertCircle, Loader2, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "فشل تسجيل الدخول");
      }

      router.push("/admin");
      router.refresh();
    } catch (err: any) {
      setError(err.message || "اسم المستخدم أو كلمة المرور غير صحيحة");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#111111] text-white flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <Link href="/" className="inline-block">
            <span className="shift-logo text-4xl font-black tracking-tighter text-white">5HIFT</span>
            <span className="w-2.5 h-2.5 rounded-full bg-white inline-block mb-1 mr-1"></span>
          </Link>
          <p className="text-xs tracking-[0.25em] font-mono text-[#858585] uppercase">
            SHIFT YOUR STYLE • ADMIN PORTAL
          </p>
          <h2 className="text-lg font-bold text-white pt-2">
            تسجيل الدخول إلى لوحة إدارة المتجر
          </h2>
        </div>

        {/* Form Card */}
        <div className="mt-8 bg-[#1a1a1a] py-8 px-6 shadow-2xl rounded-2xl border border-white/10 sm:px-10">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3 bg-red-950/50 border border-red-500/50 text-red-300 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                اسم المستخدم
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 pl-10 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-white transition"
                />
                <User className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 pl-10 bg-zinc-900 border border-zinc-700 rounded-lg text-sm text-white focus:outline-none focus:border-white transition"
                />
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-white hover:bg-zinc-200 text-[#111111] font-black text-sm rounded-lg transition flex items-center justify-center gap-2 shadow"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                    <span>جاري التحقق...</span>
                  </>
                ) : (
                  <span>دخول إلى لوحة التحكم</span>
                )}
              </button>
            </div>

            <div className="p-3 bg-zinc-900/80 rounded-lg border border-zinc-800 text-[11px] text-zinc-400 space-y-1">
              <p className="font-semibold text-zinc-300">بيانات الدخول الافتراضية:</p>
              <div className="flex justify-between font-mono">
                <span>المستخدم: <strong className="text-white">admin</strong></span>
                <span>الرمز: <strong className="text-white">admin123</strong></span>
              </div>
            </div>
          </form>

          <div className="mt-6 pt-6 border-t border-zinc-800 text-center">
            <Link
              href="/"
              className="text-xs text-[#858585] hover:text-white flex items-center justify-center gap-1 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>العودة إلى متجر 5HIFT</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
