import AdminProductList from "@/components/AdminProductList";

export default function AdminProductsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[#111111]">المنتجات والتشكيلات</h1>
        <p className="text-xs sm:text-sm text-[#858585]">
          إدارة وتعديل تشكيلات الملابس في 5HIFT، ضبط الأسعار بالدينار الجزائري وتحديث المقاسات والمخزون.
        </p>
      </div>

      <AdminProductList />
    </div>
  );
}
