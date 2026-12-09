import { db } from "./index";
import {
  adminUsers,
  storeSettings,
  wilayas,
  categories,
  products,
  productImages,
  productVariants,
  orders,
  orderItems,
  customers,
} from "./schema";
import { hashPassword } from "../lib/auth";
import { ALGERIA_WILAYAS } from "../lib/algeria-data";
import { count, eq } from "drizzle-orm";

export async function runSeed() {
  console.log("Checking seed status...");

  // 1. Settings
  const [settingsCount] = await db.select({ value: count() }).from(storeSettings);
  if (settingsCount.value === 0) {
    console.log("Seeding store settings...");
    await db.insert(storeSettings).values({
      storeName: "5HIFT",
      tagline: "SHIFT YOUR STYLE.",
      phone: "0550 88 12 34",
      whatsappNumber: "0550881234",
      instagramUrl: "https://instagram.com/5hift.dz",
      announcementBar: "توصيل سريع لكافة الـ 58 ولاية جزائرية 🇩🇿 | الدفع عند الاستلام بعد المعاينة",
      announcementActive: true,
      heroHeadline: "SHIFT YOUR STYLE",
      heroSubheadline: "أحدث تصاميم الستريتوير والملابس العصرية في الجزائر. خامات عالية الجودة وتصاميم تواكب الموضة العالمية.",
      currency: "د.ج",
    });
  }

  // 2. Admin user
  const [adminCount] = await db.select({ value: count() }).from(adminUsers);
  if (adminCount.value === 0) {
    console.log("Seeding admin user...");
    await db.insert(adminUsers).values({
      username: "admin",
      email: "admin@5hift.dz",
      passwordHash: hashPassword("admin123"),
      name: "مدير المتجر",
      role: "admin",
    });
  }

  // 3. Wilayas
  const [wilayaCount] = await db.select({ value: count() }).from(wilayas);
  if (wilayaCount.value === 0) {
    console.log("Seeding 58 Algerian wilayas...");
    for (const w of ALGERIA_WILAYAS) {
      await db.insert(wilayas).values({
        code: w.code,
        nameAr: w.nameAr,
        nameEn: w.nameEn,
        homePrice: w.homePrice,
        officePrice: w.officePrice,
        isDeliveryActive: true,
        communes: JSON.stringify(w.communes),
      });
    }
  }

  // 4. Categories
  const [categoryCount] = await db.select({ value: count() }).from(categories);
  let hoodieCatId = 1;
  let tshirtCatId = 2;
  let pantsCatId = 3;
  let jeansCatId = 4;
  let jacketCatId = 5;
  let sweatCatId = 6;
  let womenCatId = 7;
  let accCatId = 8;

  if (categoryCount.value === 0) {
    console.log("Seeding categories...");
    const catData = [
      {
        nameAr: "هوديز",
        nameEn: "Hoodies",
        slug: "hoodies",
        description: "هوديز ثقيلة بقَصات أوفرسايز عصرية وخامات قطن 100% عالية الجودة.",
        image: "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 1,
      },
      {
        nameAr: "تيشرتات",
        nameEn: "T-Shirts",
        slug: "t-shirts",
        description: "تيشرتات أوفرسايز بتطريز وطباعة حريرية متينة تدوم طويلاً.",
        image: "https://images.pexels.com/photos/29811574/pexels-photo-29811574.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 2,
      },
      {
        nameAr: "سراويل",
        nameEn: "Pants",
        slug: "pants",
        description: "سراويل كارجو وستريتوير مريحة بجيوب متعددة وتصميم عملي.",
        image: "https://images.pexels.com/photos/18584221/pexels-photo-18584221.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 3,
      },
      {
        nameAr: "جينز",
        nameEn: "Jeans",
        slug: "jeans",
        description: "جينز عصري بقصات مستقيمة وواسعة مع تفاصيل متباينة مميزة.",
        image: "https://images.pexels.com/photos/19583558/pexels-photo-19583558.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 4,
      },
      {
        nameAr: "جاكيتات",
        nameEn: "Jackets",
        slug: "jackets",
        description: "جاكيتات بومبر وباك وبوفر بأقمشة مقاومة للرياح وتصميم فاخر.",
        image: "https://images.pexels.com/photos/31643773/pexels-photo-31643773.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 5,
      },
      {
        nameAr: "سويت شيرت",
        nameEn: "Sweatshirts",
        slug: "sweatshirts",
        description: "سويت شيرت بقبة دائرية مريحة للإطلالات اليومية والعملية.",
        image: "https://images.pexels.com/photos/15759604/pexels-photo-15759604.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 6,
      },
      {
        nameAr: "ملابس نسائية",
        nameEn: "Women's Clothing",
        slug: "womens-clothing",
        description: "تشكيلة نسائية أنيقة تمزج بين الستريتوير والراحة اليومية.",
        image: "https://images.pexels.com/photos/35150074/pexels-photo-35150074.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 7,
      },
      {
        nameAr: "إكسسوارات",
        nameEn: "Accessories",
        slug: "accessories",
        description: "قبعات كاب وحقائب كروس وسلاسل تكمل مظهرك العصري.",
        image: "https://images.pexels.com/photos/4662512/pexels-photo-4662512.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800",
        displayOrder: 8,
      },
    ];

    const insertedCats = await db.insert(categories).values(catData).returning();
    hoodieCatId = insertedCats[0].id;
    tshirtCatId = insertedCats[1].id;
    pantsCatId = insertedCats[2].id;
    jeansCatId = insertedCats[3].id;
    jacketCatId = insertedCats[4].id;
    sweatCatId = insertedCats[5].id;
    womenCatId = insertedCats[6].id;
    accCatId = insertedCats[7].id;
  } else {
    const cats = await db.select().from(categories);
    hoodieCatId = cats.find((c) => c.slug === "hoodies")?.id || cats[0].id;
    tshirtCatId = cats.find((c) => c.slug === "t-shirts")?.id || cats[0].id;
    pantsCatId = cats.find((c) => c.slug === "pants")?.id || cats[0].id;
    jeansCatId = cats.find((c) => c.slug === "jeans")?.id || cats[0].id;
    jacketCatId = cats.find((c) => c.slug === "jackets")?.id || cats[0].id;
    sweatCatId = cats.find((c) => c.slug === "sweatshirts")?.id || cats[0].id;
    womenCatId = cats.find((c) => c.slug === "womens-clothing")?.id || cats[0].id;
    accCatId = cats.find((c) => c.slug === "accessories")?.id || cats[0].id;
  }

  // 5. Products
  const [prodCount] = await db.select({ value: count() }).from(products);
  if (prodCount.value === 0) {
    console.log("Seeding products and variants...");

    const productsList = [
      {
        nameAr: "هودي 5HIFT هيفي ويت أسود",
        nameEn: "5HIFT Heavyweight Oversized Hoodie Black",
        slug: "5hift-heavyweight-oversized-hoodie-black",
        descriptionAr: "هودي ثقيل بوزن 460 غرام/م²، مصنوع من قطن 100% ناعم ومبطن بوبر دافئ. قَصة أوفرسايز مستوحاة من ثقافة الستريتوير المعاصرة مع درزات مدعمة وتطريز شعار 5HIFT الفاخر على الصدر. مناسب لجميع فصول البرد.",
        descriptionEn: "460 GSM heavyweight fleece hoodie crafted from 100% premium combed cotton. Signature dropped-shoulder oversized fit with clean 5HIFT tonal chest embroidery and reinforced ribbed hems.",
        price: 5200,
        discountPrice: 4600,
        categoryId: hoodieCatId,
        gender: "unisex",
        status: "active",
        isFeatured: true,
        isNewArrival: true,
        isBestSeller: true,
        images: [
          { url: "https://images.pexels.com/photos/19225018/pexels-photo-19225018.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "هودي أسود أوفرسايز", isPrimary: true },
          { url: "https://images.pexels.com/photos/19220631/pexels-photo-19220631.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "تفاصيل الهودي", isPrimary: false },
          { url: "https://images.pexels.com/photos/19259008/pexels-photo-19259008.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "إطلالة كاملة بالهودي", isPrimary: false },
        ],
        variants: [
          { colorNameAr: "أسود رمادي", colorNameEn: "Faded Black", colorHex: "#111111", size: "M", stock: 15 },
          { colorNameAr: "أسود رمادي", colorNameEn: "Faded Black", colorHex: "#111111", size: "L", stock: 20 },
          { colorNameAr: "أسود رمادي", colorNameEn: "Faded Black", colorHex: "#111111", size: "XL", stock: 12 },
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "M", stock: 8 },
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "L", stock: 10 },
          { colorNameAr: "أبيض عاجي", colorNameEn: "Off White", colorHex: "#F2F2F2", size: "L", stock: 7 },
        ],
      },
      {
        nameAr: "جاكيت بومبر 5HIFT إيربان تك",
        nameEn: "5HIFT Urban Tech Flight Bomber Jacket",
        slug: "5hift-urban-tech-flight-bomber-jacket",
        descriptionAr: "جاكيت بومبر بتصميم عسكري معاصر، قماش تقني عازل ومقاوم لرذاذ الماء مع بطانة برتقالية كلاسيكية وسحابات معدنية متينة YKK. جيوب أمامية متعددة وجيب مميز على الذراع.",
        descriptionEn: "Urban tech bomber jacket featuring water-repellent shell nylon, ribbed collar and cuffs, heavyweight double-slider zipper, and utilitarian arm pocket detailing.",
        price: 7900,
        discountPrice: 6900,
        categoryId: jacketCatId,
        gender: "men",
        status: "active",
        isFeatured: true,
        isNewArrival: true,
        isBestSeller: true,
        images: [
          { url: "https://images.pexels.com/photos/31643773/pexels-photo-31643773.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "جاكيت بومبر تك", isPrimary: true },
          { url: "https://images.pexels.com/photos/19928295/pexels-photo-19928295.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "جاكيت تفاصيل", isPrimary: false },
        ],
        variants: [
          { colorNameAr: "أزرق كحلي داكن", colorNameEn: "Deep Navy", colorHex: "#1b2838", size: "M", stock: 10 },
          { colorNameAr: "أزرق كحلي داكن", colorNameEn: "Deep Navy", colorHex: "#1b2838", size: "L", stock: 14 },
          { colorNameAr: "أزرق كحلي داكن", colorNameEn: "Deep Navy", colorHex: "#1b2838", size: "XL", stock: 8 },
          { colorNameAr: "أسود نايت", colorNameEn: "Midnight Black", colorHex: "#111111", size: "L", stock: 12 },
        ],
      },
      {
        nameAr: "تيشرت أوفرسايز ستوديو 5HIFT",
        nameEn: "5HIFT Studio Edition Oversized Tee",
        slug: "5hift-studio-edition-oversized-tee",
        descriptionAr: "تيشرت بقطن مصري 100% مريح للغاية بوزن 280 غرام/م². ياقة سميكة لا تتمدد بعد الغسيل، وقَصّة مريحة مناسبة للارتداء اليومي تحت الهودي أو بمفرده مع بنطال كارجو.",
        descriptionEn: "Premium 280 GSM heavyweight cotton tee with relaxed boxy fit, double-stitched 3cm ribbed collar, and minimal back typographic print.",
        price: 3200,
        discountPrice: 2800,
        categoryId: tshirtCatId,
        gender: "unisex",
        status: "active",
        isFeatured: true,
        isNewArrival: false,
        isBestSeller: true,
        images: [
          { url: "https://images.pexels.com/photos/29811574/pexels-photo-29811574.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "تيشرت أوفرسايز", isPrimary: true },
          { url: "https://images.pexels.com/photos/18860079/pexels-photo-18860079.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "تيشرت من زاوية أخرى", isPrimary: false },
        ],
        variants: [
          { colorNameAr: "أسود كربوني", colorNameEn: "Carbon Black", colorHex: "#111111", size: "S", stock: 12 },
          { colorNameAr: "أسود كربوني", colorNameEn: "Carbon Black", colorHex: "#111111", size: "M", stock: 25 },
          { colorNameAr: "أسود كربوني", colorNameEn: "Carbon Black", colorHex: "#111111", size: "L", stock: 30 },
          { colorNameAr: "أسود كربوني", colorNameEn: "Carbon Black", colorHex: "#111111", size: "XL", stock: 18 },
          { colorNameAr: "أبيض نقي", colorNameEn: "Pure White", colorHex: "#FFFFFF", size: "M", stock: 20 },
          { colorNameAr: "أبيض نقي", colorNameEn: "Pure White", colorHex: "#FFFFFF", size: "L", stock: 18 },
        ],
      },
      {
        nameAr: "بنطال كارجو تاكتيكال 5HIFT بجيوب 3D",
        nameEn: "5HIFT Tactical 3D-Pocket Cargo Pants",
        slug: "5hift-tactical-3d-pocket-cargo-pants",
        descriptionAr: "بنطال كارجو مصمم بقماش ريبستوب مقاوم للتمزق، مزود بـ 6 جيوب وظيفية ثلاثية الأبعاد وأربطة سفلية قابلة للتعديل عند الكاحل للتحكم في وسع البنطال.",
        descriptionEn: "Tear-resistant ripstop cargo trousers with six 3D flap pockets, elasticated waist with utility drawstring, and adjustable ankle toggles.",
        price: 4900,
        discountPrice: 4200,
        categoryId: pantsCatId,
        gender: "men",
        status: "active",
        isFeatured: false,
        isNewArrival: true,
        isBestSeller: true,
        images: [
          { url: "https://images.pexels.com/photos/18584221/pexels-photo-18584221.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "بنطال كارجو تاكتيكال", isPrimary: true },
          { url: "https://images.pexels.com/photos/28484979/pexels-photo-28484979.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "تفاصيل الكارجو", isPrimary: false },
        ],
        variants: [
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "M (30-32)", stock: 10 },
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "L (32-34)", stock: 15 },
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "XL (34-36)", stock: 8 },
          { colorNameAr: "أسود أسفلت", colorNameEn: "Asphalt Black", colorHex: "#111111", size: "M (30-32)", stock: 12 },
          { colorNameAr: "أسود أسفلت", colorNameEn: "Asphalt Black", colorHex: "#111111", size: "L (32-34)", stock: 14 },
        ],
      },
      {
        nameAr: "جاكيت ستريت ومان أوفرسايز وردي رمادي",
        nameEn: "5HIFT Women's Contrast Streetwear Jacket",
        slug: "5hift-womens-contrast-streetwear-jacket",
        descriptionAr: "جاكيت نسائي مميز بقَصة بويفريند فضفاضة تجمع بين خامات الدينيم والصوف الخفيف. تصميم يضفي إطلالة عصرية جريئة وأنيقة ومثالية للخرجات اليومية.",
        descriptionEn: "Contemporary boyfriend-fit cropped outerwear featuring pastel accents, contrast buttoning, and soft micro-lining for all-day comfort.",
        price: 6800,
        discountPrice: 5900,
        categoryId: womenCatId,
        gender: "women",
        status: "active",
        isFeatured: true,
        isNewArrival: true,
        isBestSeller: false,
        images: [
          { url: "https://images.pexels.com/photos/12151002/pexels-photo-12151002.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "جاكيت نسائي ستريت", isPrimary: true },
          { url: "https://images.pexels.com/photos/35150074/pexels-photo-35150074.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "إطلالة جاكيت نسائي", isPrimary: false },
        ],
        variants: [
          { colorNameAr: "وردي مغبر / أسود", colorNameEn: "Dusty Pink / Black", colorHex: "#c9828e", size: "S", stock: 8 },
          { colorNameAr: "وردي مغبر / أسود", colorNameEn: "Dusty Pink / Black", colorHex: "#c9828e", size: "M", stock: 12 },
          { colorNameAr: "وردي مغبر / أسود", colorNameEn: "Dusty Pink / Black", colorHex: "#c9828e", size: "L", stock: 6 },
        ],
      },
      {
        nameAr: "جينز ستريت وايد ليغ 5HIFT دينيم ياباني",
        nameEn: "5HIFT Wide Leg Vintage Wash Denim",
        slug: "5hift-wide-leg-vintage-wash-denim",
        descriptionAr: "جينز عالي الجودة بقَصة وايد ليغ مريحة، غسيل فينتاج كلاسيكي مع تدرجات لونية مدروسة. خياطة متينة ثلاثية مع لمسة مريحة تدوم لسنوات.",
        descriptionEn: "13.5 oz heavy ring-spun denim with washed vintage fade, loose straight leg profile, and classic five-pocket configuration.",
        price: 5400,
        discountPrice: null,
        categoryId: jeansCatId,
        gender: "unisex",
        status: "active",
        isFeatured: false,
        isNewArrival: true,
        isBestSeller: false,
        images: [
          { url: "https://images.pexels.com/photos/19583558/pexels-photo-19583558.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "جينز وايد ليغ", isPrimary: true },
        ],
        variants: [
          { colorNameAr: "أزرق فينتاج", colorNameEn: "Vintage Blue", colorHex: "#4a6984", size: "38", stock: 6 },
          { colorNameAr: "أزرق فينتاج", colorNameEn: "Vintage Blue", colorHex: "#4a6984", size: "40", stock: 10 },
          { colorNameAr: "أزرق فينتاج", colorNameEn: "Vintage Blue", colorHex: "#4a6984", size: "42", stock: 12 },
          { colorNameAr: "أزرق فينتاج", colorNameEn: "Vintage Blue", colorHex: "#4a6984", size: "44", stock: 8 },
        ],
      },
      {
        nameAr: "سويت شيرت مونوكروم هاف زيب 5HIFT",
        nameEn: "5HIFT Half-Zip Monochrome Sweatshirt",
        slug: "5hift-half-zip-monochrome-sweatshirt",
        descriptionAr: "سويت شيرت نصف سحاب عصري، ياقة عالية تحمي من الهواء البارد، قماش صوف ناعم يمنحك الدفء والأناقة في آن واحد. مثالي مع البناطيل القماشية أو الجينز.",
        descriptionEn: "Minimal half-zip mock-neck sweatshirt in rich cotton blend with dropped shoulders and subtle engraved metal zipper puller.",
        price: 4400,
        discountPrice: 3900,
        categoryId: sweatCatId,
        gender: "women",
        status: "active",
        isFeatured: true,
        isNewArrival: false,
        isBestSeller: true,
        images: [
          { url: "https://images.pexels.com/photos/15759604/pexels-photo-15759604.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "سويت شيرت هاف زيب", isPrimary: true },
        ],
        variants: [
          { colorNameAr: "رمادي مونوكروم", colorNameEn: "Monochrome Grey", colorHex: "#858585", size: "S", stock: 9 },
          { colorNameAr: "رمادي مونوكروم", colorNameEn: "Monochrome Grey", colorHex: "#858585", size: "M", stock: 14 },
          { colorNameAr: "رمادي مونوكروم", colorNameEn: "Monochrome Grey", colorHex: "#858585", size: "L", stock: 11 },
        ],
      },
      {
        nameAr: "كاب 5HIFT ستريتوير بيسبول مطرز",
        nameEn: "5HIFT Embroidered Street Baseball Cap",
        slug: "5hift-embroidered-street-baseball-cap",
        descriptionAr: "قبعة بيسبول كلاسيكية من قماش قطن تويل الثقيل، تطريز بارز لشعار 5HIFT، مشبك معدني خلفي منقوش قابل للضبط ليناسب مختلف المقاسات.",
        descriptionEn: "Unstructured 6-panel cotton twill dad hat with 3D 5HIFT tonal front embroidery and antique brass buckle strap closure.",
        price: 1800,
        discountPrice: 1500,
        categoryId: accCatId,
        gender: "unisex",
        status: "active",
        isFeatured: false,
        isNewArrival: true,
        isBestSeller: true,
        images: [
          { url: "https://images.pexels.com/photos/4662512/pexels-photo-4662512.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=1200&w=800", alt: "قبعة بيسبول 5HIFT", isPrimary: true },
        ],
        variants: [
          { colorNameAr: "أسود عميق", colorNameEn: "Jet Black", colorHex: "#111111", size: "مقاس موحد", stock: 35 },
          { colorNameAr: "رمادي خرساني", colorNameEn: "Concrete Grey", colorHex: "#858585", size: "مقاس موحد", stock: 20 },
        ],
      },
    ];

    for (const p of productsList) {
      const [insertedProduct] = await db
        .insert(products)
        .values({
          nameAr: p.nameAr,
          nameEn: p.nameEn,
          slug: p.slug,
          descriptionAr: p.descriptionAr,
          descriptionEn: p.descriptionEn,
          price: p.price,
          discountPrice: p.discountPrice,
          categoryId: p.categoryId,
          gender: p.gender,
          status: p.status,
          isFeatured: p.isFeatured,
          isNewArrival: p.isNewArrival,
          isBestSeller: p.isBestSeller,
        })
        .returning();

      for (let i = 0; i < p.images.length; i++) {
        await db.insert(productImages).values({
          productId: insertedProduct.id,
          imageUrl: p.images[i].url,
          altText: p.images[i].alt,
          displayOrder: i,
          isPrimary: p.images[i].isPrimary,
        });
      }

      for (const v of p.variants) {
        await db.insert(productVariants).values({
          productId: insertedProduct.id,
          colorNameAr: v.colorNameAr,
          colorNameEn: v.colorNameEn,
          colorHex: v.colorHex,
          size: v.size,
          stock: v.stock,
          sku: `5H-${insertedProduct.id}-${v.size}-${v.colorNameEn.substring(0, 3).toUpperCase()}`,
        });
      }
    }
  }

  // 6. Seed sample customers & orders for dashboard functionality
  const [orderCount] = await db.select({ value: count() }).from(orders);
  if (orderCount.value === 0) {
    console.log("Seeding sample orders...");

    const firstProduct = (await db.select().from(products).limit(1))[0];
    const firstVariant = firstProduct
      ? (await db.select().from(productVariants).where(eq(productVariants.productId, firstProduct.id)).limit(1))[0]
      : null;

    if (firstProduct && firstVariant) {
      // Order 1: Delivered
      const [order1] = await db
        .insert(orders)
        .values({
          orderNumber: "5HIFT-2501-8492",
          firstName: "يوسف",
          lastName: "بن محمد",
          phone: "0554129845",
          wilayaCode: 16,
          wilayaName: "الجزائر العاصمة",
          commune: "حيدرة",
          deliveryMethod: "home",
          address: "حي 500 مسكن عمارة د، شقة 14",
          notes: "يرجى الاتصال قبل الوصول بنصف ساعة",
          subtotal: 4600,
          deliveryPrice: 400,
          totalPrice: 5000,
          status: "delivered",
          stockDeducted: true,
          internalNotes: "تم التسليم بنجاح مع شركة ياليدين",
          createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        })
        .returning();

      await db.insert(orderItems).values({
        orderId: order1.id,
        productId: firstProduct.id,
        variantId: firstVariant.id,
        productNameAr: firstProduct.nameAr,
        productNameEn: firstProduct.nameEn,
        colorName: firstVariant.colorNameAr,
        colorHex: firstVariant.colorHex,
        size: firstVariant.size,
        price: 4600,
        quantity: 1,
        totalPrice: 4600,
      });

      await db.insert(customers).values({
        firstName: "يوسف",
        lastName: "بن محمد",
        phone: "0554129845",
        wilayaCode: 16,
        wilayaName: "الجزائر العاصمة",
        commune: "حيدرة",
        address: "حي 500 مسكن عمارة د، شقة 14",
        ordersCount: 1,
        totalSpent: 5000,
        lastOrderAt: new Date(),
      });

      // Order 2: Shipped
      const [order2] = await db
        .insert(orders)
        .values({
          orderNumber: "5HIFT-2502-3114",
          firstName: "أمينة",
          lastName: "بلمهدي",
          phone: "0661904321",
          wilayaCode: 31,
          wilayaName: "وهران",
          commune: "بئر الجير",
          deliveryMethod: "home",
          address: "شارع العقيد لطفي مقابل ثانوية النخيل",
          notes: "",
          subtotal: 4600,
          deliveryPrice: 600,
          totalPrice: 5200,
          status: "shipped",
          stockDeducted: true,
          internalNotes: "كود التتبع ياليدين: YAL-OR-908123",
          createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        })
        .returning();

      await db.insert(orderItems).values({
        orderId: order2.id,
        productId: firstProduct.id,
        variantId: firstVariant.id,
        productNameAr: firstProduct.nameAr,
        productNameEn: firstProduct.nameEn,
        colorName: firstVariant.colorNameAr,
        colorHex: firstVariant.colorHex,
        size: firstVariant.size,
        price: 4600,
        quantity: 1,
        totalPrice: 4600,
      });

      // Order 3: Pending (new checkout directly from site)
      const [order3] = await db
        .insert(orders)
        .values({
          orderNumber: "5HIFT-2503-7729",
          firstName: "سفيان",
          lastName: "بوخالفة",
          phone: "0770334455",
          wilayaCode: 25,
          wilayaName: "قسنطينة",
          commune: "علي منجلي",
          deliveryMethod: "office",
          address: "مكتب التوصيل بالمدينة الجديدة UV 5",
          notes: "تأكيد الطلب عبر الواتساب إذا أمكن",
          subtotal: 9200,
          deliveryPrice: 350,
          totalPrice: 9550,
          status: "pending",
          stockDeducted: false,
          internalNotes: "يرجى الاتصال بالزبون للتأكيد",
          createdAt: new Date(),
        })
        .returning();

      await db.insert(orderItems).values({
        orderId: order3.id,
        productId: firstProduct.id,
        variantId: firstVariant.id,
        productNameAr: firstProduct.nameAr,
        productNameEn: firstProduct.nameEn,
        colorName: firstVariant.colorNameAr,
        colorHex: firstVariant.colorHex,
        size: firstVariant.size,
        price: 4600,
        quantity: 2,
        totalPrice: 9200,
      });
    }
  }

  console.log("Seeding completed successfully!");
}
