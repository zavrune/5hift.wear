"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpLeft, Flame, Sparkles } from "lucide-react";

interface ProductCardProps {
  product: {
    id: number;
    nameAr: string;
    nameEn: string;
    slug: string;
    price: number;
    discountPrice?: number | null;
    categoryNameAr?: string | null;
    isNewArrival?: boolean;
    isBestSeller?: boolean;
    images?: Array<{ imageUrl: string; isPrimary?: boolean }>;
    variants?: Array<{ colorHex?: string; colorNameAr?: string }>;
  };
}

export default function ProductCard({ product }: ProductCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  const primaryImage =
    product.images?.find((img) => img.isPrimary)?.imageUrl ||
    product.images?.[0]?.imageUrl ||
    "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg";

  const secondaryImage =
    product.images?.[1]?.imageUrl || primaryImage;

  const discountPercent = product.discountPrice
    ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
    : null;

  // Unique colors
  const uniqueColors = Array.from(
    new Set(product.variants?.map((v) => v.colorHex).filter(Boolean) as string[])
  ).slice(0, 4);

  return (
    <div
      className="group relative flex flex-col bg-white border border-[#e5e5e5] rounded-xl overflow-hidden hover:shadow-xl transition-all duration-300"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Image Container */}
      <Link
        href={`/products/${product.slug}`}
        className="relative w-full aspect-3/4 bg-[#f2f2f2] overflow-hidden block"
      >
        <Image
          src={isHovered ? secondaryImage : primaryImage}
          alt={product.nameAr}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover object-center group-hover:scale-105 transition-transform duration-500"
        />

        {/* Floating Badges */}
        <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5 z-10">
          {product.isNewArrival && (
            <span className="flex items-center gap-1 bg-[#111111] text-white text-[10px] sm:text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-sm">
              <Sparkles className="w-3 h-3" />
              <span>جديد</span>
            </span>
          )}
          {product.isBestSeller && (
            <span className="flex items-center gap-1 bg-amber-500 text-white text-[10px] sm:text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-sm">
              <Flame className="w-3 h-3" />
              <span>الأكثر طلباً</span>
            </span>
          )}
        </div>

        {discountPercent && (
          <div className="absolute top-2.5 left-2.5 z-10">
            <span className="bg-red-600 text-white text-[10px] sm:text-xs font-black px-2 py-0.5 rounded shadow-sm">
              -{discountPercent}%
            </span>
          </div>
        )}

        {/* Quick Order Hover Overlay Banner */}
        <div className="absolute inset-x-0 bottom-0 p-3 bg-linear-to-t from-black/80 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <span className="bg-white text-[#111111] text-xs font-bold py-2 px-4 rounded-full shadow-lg flex items-center gap-1.5 transform translate-y-2 group-hover:translate-y-0 transition-transform">
            <span>طلب فوري ومباشر</span>
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>

      {/* Product Content Details */}
      <div className="p-4 flex flex-col flex-1 justify-between">
        <div>
          {/* Category */}
          {product.categoryNameAr && (
            <span className="text-[11px] font-semibold text-[#858585] tracking-wider uppercase block mb-1">
              {product.categoryNameAr}
            </span>
          )}

          {/* Title */}
          <Link href={`/products/${product.slug}`} className="block group-hover:text-black">
            <h3 className="text-sm sm:text-base font-bold text-[#111111] line-clamp-1">
              {product.nameAr}
            </h3>
            <p className="text-[11px] text-[#858585] font-mono line-clamp-1 mt-0.5">
              {product.nameEn}
            </p>
          </Link>
        </div>

        <div className="pt-3 mt-3 border-t border-[#f2f2f2] flex items-center justify-between">
          {/* Price */}
          <div className="flex items-baseline gap-2">
            <span className="text-base sm:text-lg font-black text-[#111111]">
              {(product.discountPrice || product.price).toLocaleString()} د.ج
            </span>
            {product.discountPrice && (
              <span className="text-xs text-[#858585] line-through font-medium">
                {product.price.toLocaleString()} د.ج
              </span>
            )}
          </div>

          {/* Color Dots */}
          {uniqueColors.length > 0 && (
            <div className="flex items-center gap-1" title="الألوان المتاحة">
              {uniqueColors.map((hex, i) => (
                <span
                  key={i}
                  className="w-3.5 h-3.5 rounded-full border border-black/20"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
