import { bigint, check, index, pgTable, primaryKey, serial, uniqueIndex, varchar, text, integer, boolean, timestamp, customType } from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const adminUsers = pgTable("admin_users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 50 }).notNull().unique(),
  email: varchar("email", { length: 100 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  role: varchar("role", { length: 20 }).default("admin").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  nameAr: varchar("name_ar", { length: 100 }).notNull(),
  nameEn: varchar("name_en", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  description: text("description"),
  image: text("image"),
  displayOrder: integer("display_order").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  nameAr: varchar("name_ar", { length: 200 }).notNull(),
  nameEn: varchar("name_en", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 200 }).notNull().unique(),
  descriptionAr: text("description_ar"),
  descriptionEn: text("description_en"),
  price: integer("price").notNull(), // DZD
  discountPrice: integer("discount_price"),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  gender: varchar("gender", { length: 20 }).default("unisex").notNull(), // men, women, unisex
  status: varchar("status", { length: 20 }).default("active").notNull(), // active, draft, out_of_stock
  isFeatured: boolean("is_featured").default(false).notNull(),
  isNewArrival: boolean("is_new_arrival").default(false).notNull(),
  isBestSeller: boolean("is_best_seller").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const productImages = pgTable("product_images", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
  imageUrl: text("image_url").notNull(),
  imageData: bytea("image_data"),
  contentType: varchar("content_type", { length: 50 }),
  altText: varchar("alt_text", { length: 255 }),
  displayOrder: integer("display_order").default(0).notNull(),
  isPrimary: boolean("is_primary").default(false).notNull(),
}, (table) => [
  index("product_images_uploaded_image_url_idx")
    .on(table.imageUrl)
    .where(sql`${table.imageData} IS NOT NULL`),
]);

// Keep image bytes out of storefront/admin listing queries; uploaded files are served by their image URL.
export const productImageColumns = {
  id: productImages.id,
  productId: productImages.productId,
  imageUrl: productImages.imageUrl,
  altText: productImages.altText,
  displayOrder: productImages.displayOrder,
  isPrimary: productImages.isPrimary,
};

export const productVariants = pgTable("product_variants", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }).notNull(),
  colorNameAr: varchar("color_name_ar", { length: 50 }).notNull(),
  colorNameEn: varchar("color_name_en", { length: 50 }).notNull(),
  colorHex: varchar("color_hex", { length: 20 }).default("#111111").notNull(),
  size: varchar("size", { length: 20 }).notNull(), // S, M, L, XL, XXL, etc.
  stock: integer("stock").default(10).notNull(),
  stockVersion: bigint("stock_version", { mode: "number" }).default(0).notNull(),
  sku: varchar("sku", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const wilayas = pgTable("wilayas", {
  code: integer("code").primaryKey(), // 1 to 58
  nameAr: varchar("name_ar", { length: 100 }).notNull(),
  nameEn: varchar("name_en", { length: 100 }).notNull(),
  homePrice: integer("home_price"), // NULL means home delivery is unavailable or unverified
  officePrice: integer("office_price"), // NULL means office delivery is unavailable or unverified
  isDeliveryActive: boolean("is_delivery_active").default(true).notNull(),
  communes: text("communes"), // comma-separated or JSON list of communes
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: varchar("order_number", { length: 50 }).notNull().unique(),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  phone: varchar("phone", { length: 30 }).notNull(),
  wilayaCode: integer("wilaya_code").notNull(),
  wilayaName: varchar("wilaya_name", { length: 100 }).notNull(),
  commune: varchar("commune", { length: 100 }).notNull(),
  deliveryMethod: varchar("delivery_method", { length: 20 }).notNull(), // 'home' | 'office'
  address: text("address"),
  notes: text("notes"),
  subtotal: integer("subtotal").notNull(),
  deliveryPrice: integer("delivery_price").notNull(),
  totalPrice: integer("total_price").notNull(),
  status: varchar("status", { length: 30 }).default("pending").notNull(), // pending, confirmed, preparing, shipped, delivered, cancelled
  stockDeducted: boolean("stock_deducted").default(false).notNull(),
  internalNotes: text("internal_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }).notNull(),
  productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
  // Keep historical order lines attached to their variant; product/variant deletion is blocked when referenced.
  variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
  productNameAr: varchar("product_name_ar", { length: 200 }).notNull(),
  productNameEn: varchar("product_name_en", { length: 200 }),
  colorName: varchar("color_name", { length: 50 }),
  colorHex: varchar("color_hex", { length: 20 }),
  size: varchar("size", { length: 20 }),
  price: integer("price").notNull(),
  quantity: integer("quantity").default(1).notNull(),
  totalPrice: integer("total_price").notNull(),
});

// Carrier credentials are encrypted by the server before reaching this table.
// Provider identifiers are stable keys (e.g. "dhd-ecotrack") so providers can be added modularly.
export const shippingCompanies = pgTable("shipping_companies", {
  provider: varchar("provider", { length: 50 }).primaryKey(),
  enabled: boolean("enabled").default(false).notNull(),
  encryptedToken: text("encrypted_token"),
  lastConnectionTestAt: timestamp("last_connection_test_at", { withTimezone: true }),
  lastConnectionTestOk: boolean("last_connection_test_ok"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("shipping_companies_single_enabled_uq")
    .on(table.enabled)
    .where(sql`${table.enabled} = true`),
]);

export const shippingShipments = pgTable("shipping_shipments", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "restrict" }).notNull(),
  provider: varchar("provider", { length: 50 }).references(() => shippingCompanies.provider, { onDelete: "restrict" }).notNull(),
  trackingNumber: varchar("tracking_number", { length: 120 }),
  status: varchar("status", { length: 30 }).notNull(),
  providerStatus: varchar("provider_status", { length: 100 }),
  failurePhase: varchar("failure_phase", { length: 30 }),
  retryable: boolean("retryable").default(false).notNull(),
  attemptCount: integer("attempt_count").default(1).notNull(),
  lastError: text("last_error"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("shipping_shipments_order_id_uq").on(table.orderId),
  uniqueIndex("shipping_shipments_provider_tracking_uq")
    .on(table.provider, table.trackingNumber)
    .where(sql`${table.trackingNumber} IS NOT NULL`),
  index("shipping_shipments_status_updated_idx").on(table.status, table.updatedAt),
  check("shipping_shipments_attempt_count_positive", sql`${table.attemptCount} > 0`),
]);

export const orderTrackingRateLimits = pgTable("order_tracking_rate_limits", {
  keyHash: varchar("key_hash", { length: 64 }).notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  attempts: integer("attempts").default(1).notNull(),
}, (table) => [
  primaryKey({ columns: [table.keyHash, table.windowStart], name: "order_tracking_rate_limits_pk" }),
  index("order_tracking_rate_limits_window_start_idx").on(table.windowStart),
]);

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  phone: varchar("phone", { length: 30 }).notNull().unique(),
  wilayaCode: integer("wilaya_code"),
  wilayaName: varchar("wilaya_name", { length: 100 }),
  commune: varchar("commune", { length: 100 }),
  address: text("address"),
  ordersCount: integer("orders_count").default(1).notNull(),
  totalSpent: integer("total_spent").default(0).notNull(),
  lastOrderAt: timestamp("last_order_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const storeSettings = pgTable("store_settings", {
  id: serial("id").primaryKey(),
  storeName: varchar("store_name", { length: 100 }).default("5HIFT").notNull(),
  tagline: varchar("tagline", { length: 200 }).default("SHIFT YOUR STYLE.").notNull(),
  phone: varchar("phone", { length: 50 }).default("0550 12 34 56").notNull(),
  whatsappNumber: varchar("whatsapp_number", { length: 50 }).default("0550123456").notNull(),
  instagramUrl: varchar("instagram_url", { length: 200 }).default("https://instagram.com/5hift.dz").notNull(),
  announcementBar: text("announcement_bar").default("توصيل سريع لجميع 58 ولاية في الجزائر | الدفع عند الاستلام (COD)").notNull(),
  announcementActive: boolean("announcement_active").default(true).notNull(),
  heroHeadline: text("hero_headline").default("SHIFT YOUR STYLE").notNull(),
  heroSubheadline: text("hero_subheadline").default("التشكيلة العصرية الجديدة 2025/2026 متوفرة الآن — تصاميم ستريتوير عصرية بجودة استثنائية وبأفضل الأسعار.").notNull(),
  currency: varchar("20", { length: 20 }).default("د.ج").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Relations
export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  images: many(productImages),
  variants: many(productVariants),
  orderItems: many(orderItems),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, {
    fields: [productImages.productId],
    references: [products.id],
  }),
}));

export const productVariantsRelations = relations(productVariants, ({ one, many }) => ({
  product: one(products, {
    fields: [productVariants.productId],
    references: [products.id],
  }),
  orderItems: many(orderItems),
}));

export const ordersRelations = relations(orders, ({ many }) => ({
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
  variant: one(productVariants, {
    fields: [orderItems.variantId],
    references: [productVariants.id],
  }),
}));
