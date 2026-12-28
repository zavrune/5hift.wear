"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, X, Loader2, ArrowLeft } from "lucide-react";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SearchModal({ isOpen, onClose }: SearchModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const handleClose = useCallback(() => {
    setQuery("");
    setResults([]);
    setLoading(false);
    onClose();
  }, [onClose]);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    if (!nextQuery.trim()) {
      setResults([]);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  useEffect(() => {
    if (!query.trim()) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/products?search=${encodeURIComponent(query)}&limit=6`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (!controller.signal.aborted) setResults(data.products || []);
      } catch (err) {
        if (!controller.signal.aborted) console.error("Search error", err);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white w-full max-w-2xl rounded-xl shadow-2xl border border-[#e5e5e5] overflow-hidden flex flex-col">
        {/* Search Input Bar */}
        <div className="p-4 border-b border-[#e5e5e5] flex items-center gap-3">
          <Search className="w-5 h-5 text-[#858585]" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="ابحث عن هودي، تيشرت، سروال، أو جاكيت..."
            autoFocus
            className="w-full text-base sm:text-lg bg-transparent focus:outline-none placeholder:text-[#858585]"
          />
          {query && (
            <button
              onClick={() => handleQueryChange("")}
              className="text-[#858585] hover:text-[#111111] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={handleClose}
            className="text-xs font-semibold px-2.5 py-1 bg-[#f2f2f2] text-[#111111] rounded hover:bg-[#e5e5e5]"
          >
            إغلاق
          </button>
        </div>

        {/* Results Area */}
        <div className="p-4 max-h-[60vh] overflow-y-auto">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-[#858585] gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#111111]" />
              <span className="text-sm">جاري البحث في تشكيلة 5HIFT...</span>
            </div>
          ) : results.length > 0 ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#858585] uppercase tracking-wider mb-2">
                النتائج ({results.length})
              </p>
              {results.map((product) => {
                const img = product.images?.[0]?.imageUrl || "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg";
                return (
                  <Link
                    key={product.id}
                    href={`/products/${product.slug}`}
                    onClick={handleClose}
                    className="flex items-center gap-4 p-2.5 rounded-lg hover:bg-[#f2f2f2] transition group"
                  >
                    <div className="w-14 h-16 relative bg-[#f2f2f2] rounded overflow-hidden shrink-0">
                      <Image
                        src={img}
                        alt={product.nameAr}
                        fill
                        className="object-cover group-hover:scale-105 transition"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold text-[#111111] truncate group-hover:text-black">
                        {product.nameAr}
                      </h4>
                      <p className="text-xs text-[#858585] truncate font-mono">
                        {product.nameEn}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-sm font-black text-[#111111]">
                          {product.discountPrice || product.price} د.ج
                        </span>
                        {product.discountPrice && (
                          <span className="text-xs text-[#858585] line-through">
                            {product.price} د.ج
                          </span>
                        )}
                      </div>
                    </div>
                    <ArrowLeft className="w-4 h-4 text-[#858585] group-hover:text-[#111111] group-hover:-translate-x-1 transition" />
                  </Link>
                );
              })}
            </div>
          ) : query ? (
            <div className="py-12 text-center text-[#858585]">
              <p className="text-base font-semibold">لم نجد أي قطعة مطابقة لـ &quot;{query}&quot;</p>
              <p className="text-xs mt-1">جرب كلمات أخرى مثل: هودي، كارجو، أوفرسايز، جاكيت</p>
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-[#858585]">
              <p className="font-medium text-[#111111] mb-2">عمليات البحث الشائعة:</p>
              <div className="flex flex-wrap justify-center gap-2 mt-2">
                {["هودي أسود", "تيشرت أوفرسايز", "سراويل كارجو", "جاكيت بومبر", "جينز وايد ليغ"].map((term) => (
                  <button
                    key={term}
                    onClick={() => handleQueryChange(term)}
                    className="text-xs bg-[#f2f2f2] hover:bg-[#e5e5e5] text-[#111111] px-3 py-1.5 rounded-full transition"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
