export interface WilayaItem {
  code: number;
  nameAr: string;
  nameEn: string;
  homePrice: number | null;
  officePrice: number | null;
  isDeliveryActive: boolean;
  communes?: string[];
}

export interface ProductVariantItem {
  id?: number;
  productId?: number;
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  stock: number;
  sku?: string | null;
}

export interface ProductImageItem {
  id?: number;
  productId?: number;
  imageUrl: string;
  altText?: string | null;
  displayOrder?: number;
  isPrimary?: boolean;
}

export interface ProductWithDetails {
  id: number;
  nameAr: string;
  nameEn: string;
  slug: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  price: number;
  discountPrice: number | null;
  categoryId: number | null;
  categoryNameAr?: string | null;
  categoryNameEn?: string | null;
  gender: string;
  status: string;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  images: ProductImageItem[];
  variants: ProductVariantItem[];
}

export interface OrderItemRecord {
  id: number;
  orderId: number;
  productId: number | null;
  variantId: number | null;
  productNameAr: string;
  productNameEn: string | null;
  colorName: string | null;
  colorHex: string | null;
  size: string | null;
  price: number;
  quantity: number;
  totalPrice: number;
}

export interface OrderWithItems {
  id: number;
  orderNumber: string;
  firstName: string;
  lastName: string;
  phone: string;
  wilayaCode: number;
  wilayaName: string;
  commune: string;
  deliveryMethod: "home" | "office";
  address: string | null;
  notes: string | null;
  subtotal: number;
  deliveryPrice: number;
  totalPrice: number;
  status: "pending" | "confirmed" | "preparing" | "shipped" | "delivered" | "cancelled";
  stockDeducted: boolean;
  internalNotes: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  items: OrderItemRecord[];
}

export interface StoreSettingsData {
  id: number;
  storeName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  instagramUrl: string;
  announcementBar: string;
  announcementActive: boolean;
  heroHeadline: string;
  heroSubheadline: string;
  currency: string;
}
