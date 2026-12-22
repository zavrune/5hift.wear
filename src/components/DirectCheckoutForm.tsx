"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Truck,
  Building,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Phone,
  User,
  MapPin,
  Check,
  ChevronDown,
} from "lucide-react";
import { ProductVariantItem, WilayaItem } from "@/lib/types";
import {
  CUSTOM_COMMUNE_OPTION,
  selectCommuneOption,
  updateCustomCommune,
  type CommuneSelection,
} from "@/lib/commune-selection";

interface DirectCheckoutFormProps {
  productId: number;
  productNameAr: string;
  productNameEn: string;
  price: number;
  discountPrice?: number | null;
  variants: ProductVariantItem[];
  preselectedColor?: string;
  preselectedSize?: string;
  onVariantChange?: (color: string, size: string) => void;
}

export default function DirectCheckoutForm({
  productId,
  productNameAr,
  productNameEn,
  price,
  discountPrice,
  variants,
  preselectedColor,
  preselectedSize,
  onVariantChange,
}: DirectCheckoutFormProps) {
  const router = useRouter();

  // Extract unique colors
  const availableColors = useMemo(() => {
    const map = new Map<string, { nameAr: string; nameEn: string; hex: string }>();
    variants.forEach((v) => {
      if (!map.has(v.colorNameAr)) {
        map.set(v.colorNameAr, {
          nameAr: v.colorNameAr,
          nameEn: v.colorNameEn,
          hex: v.colorHex,
        });
      }
    });
    return Array.from(map.values());
  }, [variants]);

  // Selected Variant State
  const [selectedColor, setSelectedColor] = useState<string>(
    preselectedColor || availableColors[0]?.nameAr || ""
  );

  // Available sizes for currently selected color
  const sizesForColor = useMemo(() => {
    return variants.filter((v) => v.colorNameAr === selectedColor);
  }, [variants, selectedColor]);

  const [selectedSize, setSelectedSize] = useState<string>(
    preselectedSize || sizesForColor[0]?.size || ""
  );

  // Sync size when color changes
  useEffect(() => {
    if (sizesForColor.length > 0) {
      const match = sizesForColor.find((s) => s.size === selectedSize);
      if (!match) {
        // Preserve the existing variant auto-selection when a color changes.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelectedSize(sizesForColor[0].size);
        onVariantChange?.(selectedColor, sizesForColor[0].size);
      } else {
        onVariantChange?.(selectedColor, selectedSize);
      }
    }
  }, [selectedColor, sizesForColor, selectedSize, onVariantChange]);

  // Current variant stock
  const currentVariant = useMemo(() => {
    return variants.find(
      (v) => v.colorNameAr === selectedColor && v.size === selectedSize
    );
  }, [variants, selectedColor, selectedSize]);

  const availableStock = currentVariant?.stock ?? 0;
  const [quantity, setQuantity] = useState<number>(1);

  // Customer & Delivery Info
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedWilayaCode, setSelectedWilayaCode] = useState<number>(16); // Default 16 - Alger
  const [communeSelection, setCommuneSelection] = useState<CommuneSelection>({ mode: "listed", value: "" });
  const [deliveryMethod, setDeliveryMethod] = useState<"home" | "office">("home");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  // Wilayas List from API
  const [wilayasList, setWilayasList] = useState<WilayaItem[]>([]);
  const [wilayaSearch, setWilayaSearch] = useState("");
  const [isWilayaDropdownOpen, setIsWilayaDropdownOpen] = useState(false);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch Wilayas on mount
  useEffect(() => {
    fetch("/api/delivery")
      .then((res) => res.json())
      .then((data) => {
        if (data.wilayas && data.wilayas.length > 0) {
          setWilayasList(data.wilayas);
          // Set initial commune if Alger
          const alger = data.wilayas.find((w: WilayaItem) => w.code === 16);
          if (alger && alger.communes && alger.communes.length > 0) {
            setCommuneSelection(selectCommuneOption(alger.communes[0]));
          }
        }
      })
      .catch((err) => console.error("Error loading delivery wilayas:", err));
  }, []);

  const activeWilaya = useMemo(() => {
    return wilayasList.find((w) => w.code === selectedWilayaCode);
  }, [wilayasList, selectedWilayaCode]);

  // Filtered wilayas for search
  const filteredWilayas = useMemo(() => {
    if (!wilayaSearch.trim()) return wilayasList;
    const q = wilayaSearch.toLowerCase().trim();
    return wilayasList.filter(
      (w) =>
        w.nameAr.includes(q) ||
        w.nameEn.toLowerCase().includes(q) ||
        w.code.toString() === q
    );
  }, [wilayasList, wilayaSearch]);

  // Communes for selected wilaya
  const availableCommunes = useMemo(() => {
    return activeWilaya?.communes || [];
  }, [activeWilaya]);

  // When wilaya changes, update default commune
  const handleWilayaSelect = (code: number) => {
    setSelectedWilayaCode(code);
    setIsWilayaDropdownOpen(false);
    setWilayaSearch("");
    const target = wilayasList.find((w) => w.code === code);
    if (target && target.communes && target.communes.length > 0) {
      setCommuneSelection(selectCommuneOption(target.communes[0]));
    } else {
      setCommuneSelection(selectCommuneOption(""));
    }
    if (target?.isDeliveryActive && deliveryMethod === "home" && target.homePrice === null && target.officePrice !== null) {
      setDeliveryMethod("office");
    } else if (target?.isDeliveryActive && deliveryMethod === "office" && target.officePrice === null && target.homePrice !== null) {
      setDeliveryMethod("home");
    }
  };

  // Pricing calculations
  const unitPrice = discountPrice || price;
  const subtotal = unitPrice * quantity;
  const selectedMethodPrice = activeWilaya
    ? deliveryMethod === "office"
      ? activeWilaya.officePrice
      : activeWilaya.homePrice
    : null;
  const isSelectedDeliveryAvailable = activeWilaya
    ? activeWilaya.isDeliveryActive && selectedMethodPrice !== null
    : true;
  const deliveryPrice = activeWilaya
    ? selectedMethodPrice
    : deliveryMethod === "office"
      ? 250
      : 400;
  const finalTotal = deliveryPrice === null ? null : subtotal + deliveryPrice;
  const homeDeliveryAvailable = !activeWilaya || (activeWilaya.isDeliveryActive && activeWilaya.homePrice !== null);
  const officeDeliveryAvailable = !activeWilaya || (activeWilaya.isDeliveryActive && activeWilaya.officePrice !== null);

  // Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    if (!firstName.trim() || !lastName.trim()) {
      setErrorMessage("يرجى إدخال الاسم واللقب");
      return;
    }

    const cleanPhone = phone.replace(/\s+/g, "").replace(/^(\+213|00213)/, "0");
    const phoneRegex = /^0(5|6|7|2)[0-9]{8}$/;
    if (!phoneRegex.test(cleanPhone)) {
      setErrorMessage("يرجى إدخال رقم هاتف جزائري صحيح من 10 أرقام يبدأ بـ 02 أو 05 أو 06 أو 07");
      return;
    }

    if (!selectedWilayaCode) {
      setErrorMessage("يرجى اختيار ولاية التوصيل");
      return;
    }

    if (!isSelectedDeliveryAvailable) {
      setErrorMessage("طريقة التوصيل المختارة غير متاحة أو لم يتم تأكيد سعرها لهذه الولاية.");
      return;
    }

    if (!communeSelection.value.trim()) {
      setErrorMessage("يرجى اختيار أو كتابة البلدية");
      return;
    }

    if (deliveryMethod === "home" && !address.trim()) {
      setErrorMessage("يرجى كتابة عنوان التوصيل بالتفصيل (الحي / الشارع / رقم العمارة)");
      return;
    }

    if (availableStock <= 0) {
      setErrorMessage("عذراً، هذا المقاس غير متوفر حالياً في المخزون");
      return;
    }

    if (quantity > availableStock) {
      setErrorMessage(`عذراً، الكمية المتوفرة حالياً هي ${availableStock} فقط`);
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          size: selectedSize,
          color: selectedColor,
          quantity,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: cleanPhone,
          wilayaCode: selectedWilayaCode,
          commune: communeSelection.value.trim(),
          deliveryMethod,
          address: address.trim(),
          notes: notes.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "فشل تسجيل الطلب");
      }

      // Keep the registered phone in this tab only so the confirmation page can
      // verify the order without putting personal data in the URL.
      try {
        window.sessionStorage.setItem("5hift.order-confirmation", JSON.stringify({
          orderNumber: data.orderNumber,
          phone: cleanPhone,
          expiresAt: Date.now() + 15 * 60 * 1000,
        }));
      } catch {
        // Session storage is optional; the confirmation page will ask for the phone.
      }

      router.push(`/order-confirmation/${encodeURIComponent(data.orderNumber)}`);
    } catch (err: any) {
      console.error("Order submit failed:", err);
      setErrorMessage(err.message || "حدث خطأ غير متوقع، يرجى المحاولة لاحقاً");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="checkout-form-section"
      className="bg-white border-2 border-[#111111] rounded-2xl p-5 sm:p-8 shadow-xl mt-6 transition-all"
    >
      <div className="flex items-center justify-between border-b border-[#e5e5e5] pb-4 mb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#858585]">
            طلب سريع ومباشر • بدون حساب
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-[#111111] mt-0.5">
            استمارة تأكيد الطلب
          </h2>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>الدفع عند الاستلام</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Color Selection */}
        {availableColors.length > 0 && (
          <div>
            <label className="block text-sm font-bold text-[#111111] mb-2.5">
              1. اختر اللون:{" "}
              <span className="text-xs font-medium text-[#858585]">({selectedColor})</span>
            </label>
            <div className="flex flex-wrap gap-2.5">
              {availableColors.map((color) => {
                const isSelected = selectedColor === color.nameAr;
                return (
                  <button
                    key={color.nameAr}
                    type="button"
                    onClick={() => {
                      setSelectedColor(color.nameAr);
                      onVariantChange?.(color.nameAr, selectedSize);
                    }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                      isSelected
                        ? "border-[#111111] bg-[#111111] text-white shadow-sm"
                        : "border-[#e5e5e5] bg-white text-[#111111] hover:border-black"
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: color.hex }}
                    />
                    <span>{color.nameAr}</span>
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Size Selection */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <label className="text-sm font-bold text-[#111111]">
              2. اختر المقاس:{" "}
              <span className="text-xs font-medium text-[#858585]">({selectedSize})</span>
            </label>
            {availableStock > 0 ? (
              <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                متوفر في المخزون: {availableStock} قطعة
              </span>
            ) : (
              <span className="text-xs font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded">
                نفد هذا المقاس
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {sizesForColor.map((variant) => {
              const isSelected = selectedSize === variant.size;
              const isOutOfStock = variant.stock <= 0;
              return (
                <button
                  key={variant.size}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => {
                    setSelectedSize(variant.size);
                    onVariantChange?.(selectedColor, variant.size);
                  }}
                  className={`min-w-14 py-2.5 px-3 rounded-lg border text-sm font-bold transition flex flex-col items-center justify-center relative ${
                    isOutOfStock
                      ? "opacity-40 bg-zinc-100 border-zinc-200 cursor-not-allowed line-through text-[#858585]"
                      : isSelected
                      ? "border-[#111111] bg-[#111111] text-white shadow-md scale-105"
                      : "border-[#e5e5e5] bg-white text-[#111111] hover:border-black"
                  }`}
                >
                  <span>{variant.size}</span>
                  <span className="text-[9px] font-normal opacity-80 mt-0.5">
                    {variant.stock > 0 ? `${variant.stock} قطع` : "نفد"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Quantity */}
        <div>
          <label className="block text-sm font-bold text-[#111111] mb-2">
            3. الكمية المطلوبة:
          </label>
          <div className="inline-flex items-center border-2 border-[#111111] rounded-lg overflow-hidden bg-white">
            <button
              type="button"
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-10 h-10 flex items-center justify-center text-lg font-bold hover:bg-[#f2f2f2] active:bg-[#e5e5e5] transition disabled:opacity-30 disabled:cursor-not-allowed"
            >
              -
            </button>
            <span className="w-12 text-center text-base font-black font-mono">
              {quantity}
            </span>
            <button
              type="button"
              disabled={quantity >= availableStock}
              onClick={() => setQuantity((q) => Math.min(availableStock, q + 1))}
              className="w-10 h-10 flex items-center justify-center text-lg font-bold hover:bg-[#f2f2f2] active:bg-[#e5e5e5] transition disabled:opacity-30 disabled:cursor-not-allowed"
            >
              +
            </button>
          </div>
          {quantity > 1 && (
            <span className="text-xs text-[#858585] mr-3">
              (سعر الوحدة: {unitPrice.toLocaleString()} د.ج)
            </span>
          )}
        </div>

        {/* Step 4: Customer Information */}
        <div className="pt-4 border-t border-[#e5e5e5]">
          <h3 className="text-sm font-bold text-[#111111] mb-3 flex items-center gap-2">
            <User className="w-4 h-4 text-[#858585]" />
            <span>4. معلومات الزبون:</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                الاسم الشخصي <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="مثال: يوسف"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] focus:border-[#111111] focus:ring-1 focus:ring-[#111111] text-sm outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                اللقب (اسم العائلة) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="مثال: بن علي"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] focus:border-[#111111] focus:ring-1 focus:ring-[#111111] text-sm outline-none transition"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#555] mb-1">
                رقم الهاتف (للاتصال والتأكيد) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05 / 06 / 07 XX XX XX XX"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 pl-10 text-right rounded-lg border border-[#e5e5e5] focus:border-[#111111] focus:ring-1 focus:ring-[#111111] text-sm font-mono outline-none transition"
                />
                <Phone className="w-4 h-4 text-[#858585] absolute left-3 top-3" />
              </div>
              <p className="text-[11px] text-[#858585] mt-1">
                سيتصل بك موظف خدمة العملاء هاتفياً لتأكيد المقاس قبل الشحن.
              </p>
            </div>
          </div>
        </div>

        {/* Step 5: Algerian Wilaya & Commune Selection */}
        <div className="pt-4 border-t border-[#e5e5e5]">
          <h3 className="text-sm font-bold text-[#111111] mb-3 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#858585]" />
            <span>5. الولاية والبلدية (58 ولاية):</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Wilaya Selector with Search */}
            <div className="relative">
              <label className="block text-xs font-semibold text-[#555] mb-1">
                الولاية (اختر من 01 إلى 58) <span className="text-red-500">*</span>
              </label>

              <button
                type="button"
                onClick={() => setIsWilayaDropdownOpen(!isWilayaDropdownOpen)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] focus:border-[#111111] text-sm text-right flex items-center justify-between bg-white"
              >
                <span className="font-bold text-[#111111]">
                  {activeWilaya
                    ? `${String(activeWilaya.code).padStart(2, "0")} - ${activeWilaya.nameAr} (${activeWilaya.nameEn})`
                    : "اختر الولاية"}
                </span>
                <ChevronDown className="w-4 h-4 text-[#858585]" />
              </button>

              {isWilayaDropdownOpen && (
                <div className="absolute z-30 right-0 left-0 mt-1 bg-white border border-[#e5e5e5] rounded-xl shadow-2xl max-h-64 overflow-hidden flex flex-col">
                  <div className="p-2 border-b border-[#e5e5e5] bg-[#f9f9f9]">
                    <input
                      type="text"
                      value={wilayaSearch}
                      onChange={(e) => setWilayaSearch(e.target.value)}
                      placeholder="ابحث برقم أو اسم الولاية..."
                      autoFocus
                      className="w-full px-3 py-1.5 text-xs rounded border border-[#e5e5e5] focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <div className="overflow-y-auto max-h-52 divide-y divide-[#f2f2f2]">
                    {filteredWilayas.map((w) => {
                      const methodPrice = deliveryMethod === "office" ? w.officePrice : w.homePrice;
                      const canDeliver = w.isDeliveryActive && (w.homePrice !== null || w.officePrice !== null);
                      const displayedPrice = w.isDeliveryActive && methodPrice !== null
                        ? `${methodPrice.toLocaleString()} د.ج`
                        : canDeliver
                          ? "سعر الطريقة المختارة غير متاح"
                          : "التوصيل غير متاح";
                      return (
                        <button
                          key={w.code}
                          type="button"
                          disabled={!canDeliver}
                          onClick={() => handleWilayaSelect(w.code)}
                          className={`w-full text-right px-3.5 py-2 text-xs sm:text-sm flex items-center justify-between transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            canDeliver ? "hover:bg-[#f2f2f2]" : ""
                          } ${w.code === selectedWilayaCode ? "bg-[#f2f2f2] font-bold text-[#111111]" : ""}`}
                        >
                          <span>
                            <strong className="font-mono ml-2 text-[#858585]">
                              {String(w.code).padStart(2, "0")}
                            </strong>
                            {w.nameAr} - {w.nameEn}
                          </span>
                          <span className="text-[11px] text-[#858585]">{displayedPrice}</span>
                        </button>
                      );
                    })}
                    {filteredWilayas.length === 0 && (
                      <p className="p-3 text-center text-xs text-[#858585]">لا توجد نتائج</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Commune Selector */}
            <div>
              <label className="block text-xs font-semibold text-[#555] mb-1">
                البلدية <span className="text-red-500">*</span>
              </label>
              {availableCommunes.length > 0 ? (
                <div className="space-y-1">
                  <select
                    value={communeSelection.mode === "custom" ? CUSTOM_COMMUNE_OPTION : communeSelection.value}
                    onChange={(e) => setCommuneSelection(selectCommuneOption(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] focus:border-[#111111] text-sm bg-white outline-none"
                  >
                    {availableCommunes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value={CUSTOM_COMMUNE_OPTION}>-- بلدية أخرى (أدخل يدوياً) --</option>
                  </select>
                  {communeSelection.mode === "custom" && (
                    <input
                      type="text"
                      value={communeSelection.value}
                      placeholder="اكتب اسم بلديتك هنا..."
                      required
                      onChange={(e) => setCommuneSelection(updateCustomCommune(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-[#e5e5e5] text-xs mt-1"
                    />
                  )}
                </div>
              ) : (
                <input
                  type="text"
                  required
                  value={communeSelection.value}
                  onChange={(e) => setCommuneSelection(updateCustomCommune(e.target.value))}
                  placeholder="اسم البلدية"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] text-sm outline-none"
                />
              )}
            </div>
          </div>
        </div>

        {/* Step 6: Delivery Method */}
        <div className="pt-4 border-t border-[#e5e5e5]">
          <label className="block text-sm font-bold text-[#111111] mb-2.5">
            6. طريقة التوصيل المفضلة:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Home Delivery */}
            <label
              onClick={() => homeDeliveryAvailable && setDeliveryMethod("home")}
              className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition ${
                !homeDeliveryAvailable ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              } ${deliveryMethod === "home" ? "border-[#111111] bg-black/2 shadow-xs" : "border-[#e5e5e5] hover:border-black/50"}`}
            >
              <input
                type="radio"
                name="deliveryMethod"
                checked={deliveryMethod === "home"}
                disabled={!homeDeliveryAvailable}
                onChange={() => setDeliveryMethod("home")}
                className="mt-1"
              />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#111111] flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#111111]" />
                    <span>توصيل لباب المنزل</span>
                  </span>
                  <span className="text-sm font-black text-[#111111]">
                    {homeDeliveryAvailable ? `${activeWilaya ? activeWilaya.homePrice : 400} د.ج` : "غير متاح / السعر غير مؤكد"}
                  </span>
                </div>
                <p className="text-xs text-[#858585] mt-1">
                  يسلمك عامل التوصيل الطلبية مباشرة إلى عنوان بيتك أو عملك
                </p>
              </div>
            </label>

            {/* Office Delivery / Stop Desk */}
            <label
              onClick={() => officeDeliveryAvailable && setDeliveryMethod("office")}
              className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition ${
                !officeDeliveryAvailable ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              } ${deliveryMethod === "office" ? "border-[#111111] bg-black/2 shadow-xs" : "border-[#e5e5e5] hover:border-black/50"}`}
            >
              <input
                type="radio"
                name="deliveryMethod"
                checked={deliveryMethod === "office"}
                disabled={!officeDeliveryAvailable}
                onChange={() => setDeliveryMethod("office")}
                className="mt-1"
              />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#111111] flex items-center gap-1.5">
                    <Building className="w-4 h-4 text-[#111111]" />
                    <span>استلام من المكتب (Stop Desk)</span>
                  </span>
                  <span className="text-sm font-black text-emerald-800">
                    {officeDeliveryAvailable ? `${activeWilaya ? activeWilaya.officePrice : 250} د.ج` : "غير متاح / السعر غير مؤكد"}
                  </span>
                </div>
                <p className="text-xs text-[#858585] mt-1">
                  تستلم من أقرب مكتب شركة توصيل (Yalidine / ZR) في ولايتك بسعر أوفر
                </p>
              </div>
            </label>
          </div>

          {/* Full address field for home delivery */}
          {deliveryMethod === "home" && (
            <div className="mt-3.5">
              <label className="block text-xs font-semibold text-[#555] mb-1">
                العنوان الكامل <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="الحي، رقم الشارع، رقم العمارة أو علامة مميزة بقربك..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#e5e5e5] text-sm outline-none focus:border-[#111111]"
              />
            </div>
          )}

          {/* Optional notes */}
          <div className="mt-3">
            <label className="block text-xs font-semibold text-[#858585] mb-1">
              ملاحظات إضافية (اختياري)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: يرجى التوصيل بعد الساعة 4 مساءً..."
              className="w-full px-3.5 py-2 rounded-lg border border-[#e5e5e5] text-xs outline-none focus:border-[#111111]"
            />
          </div>
        </div>

        {/* Order Live Summary Card */}
        <div className="bg-[#f9f9f9] border border-[#e5e5e5] rounded-xl p-4.5 space-y-2.5 text-sm">
          <div className="flex justify-between items-center text-[#555]">
            <span>
              سعر القطعة ({quantity} × {unitPrice.toLocaleString()} د.ج):
            </span>
            <span className="font-semibold text-[#111111]">{subtotal.toLocaleString()} د.ج</span>
          </div>
          <div className="flex justify-between items-center text-[#555]">
            <span>
              تكلفة التوصيل (
              {deliveryMethod === "office" ? "إلى المكتب" : "إلى المنزل"} -{" "}
              {activeWilaya?.nameAr || "الجزائر"}):
            </span>
            <span className="font-semibold text-[#111111]">{deliveryPrice === null ? "غير متاح / السعر غير مؤكد" : `${deliveryPrice.toLocaleString()} د.ج`}</span>
          </div>
          <div className="pt-2.5 border-t border-[#e5e5e5] flex justify-between items-baseline">
            <span className="text-base font-bold text-[#111111]">
              المجموع الإجمالي عند الاستلام:
            </span>
            <span className="text-2xl font-black text-[#111111]">
              {finalTotal === null ? "—" : finalTotal.toLocaleString()} {finalTotal !== null && <span className="text-sm font-bold">د.ج</span>}
            </span>
          </div>
          <p className="text-[11px] text-[#858585] text-center pt-1">
            لا توجد أي رسوم إضافية مخفية. الدفع نقداً بالدينار الجزائري بعد استلام الطرد.
          </p>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting || availableStock <= 0 || !isSelectedDeliveryAvailable}
          className="w-full py-4 px-6 bg-[#111111] hover:bg-black text-white text-base sm:text-lg font-black rounded-xl shadow-lg hover:shadow-xl transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed group"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>جاري تسجيل طلبك...</span>
            </>
          ) : availableStock <= 0 ? (
            <span>المنتج غير متوفر حالياً</span>
          ) : !isSelectedDeliveryAvailable ? (
            <span>طريقة التوصيل المختارة غير متاحة لهذه الولاية</span>
          ) : (
            <>
              <span>تأكيد الطلب الآن — الدفع عند الاستلام</span>
              <CheckCircle2 className="w-5 h-5 group-hover:scale-110 transition" />
            </>
          )}
        </button>

        <div className="flex items-center justify-center gap-4 text-[11px] text-[#858585] pt-1">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>معاينة القطعة قبل الدفع</span>
          </span>
          <span>•</span>
          <span>إمكانية الاستبدال متاحة</span>
        </div>
      </form>
    </div>
  );
}
