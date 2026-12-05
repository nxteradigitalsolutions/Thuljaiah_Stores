export type CategoryKey = 'puja-items' | 'kirana-items' | 'ayurvedic-general-items';

export interface StoreCategory {
  id: string;
  slug: CategoryKey;
  name: string;
  shortLabel: string;
  description: string;
  imageUrl: string;
  accentKey: 'puja' | 'kirana' | 'ayurvedic';
  subcategories: { slug: string; name: string }[];
}

export interface ProductVariantOption {
  id: string;
  sku: string;
  title: string;
  mrpPaise: number;
  pricePaise: number;
  weightGrams: number;
  availableQty: number;
  isDefault: boolean;
}

export interface ProductGalleryImage {
  id: string;
  url: string;
  alt: string;
  isPrimary: boolean;
}

export interface StoreProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  categorySlug: CategoryKey;
  subcategorySlug: string;
  categoryName: string;
  shortDescription: string;
  description: string;
  hsnCode: string;
  gstRateBps: number;
  isFeatured: boolean;
  createdAt?: string;
  attributes: { label: string; value: string }[];
  images: ProductGalleryImage[];
  variants: ProductVariantOption[];
}

export const STORE_SETTINGS_PREVIEW = {
  flatShippingPaise: 4900,
  freeShippingThresholdPaise: 49900,
  codMaxOrderPaise: 500000,
  reservationTtlMinutes: 15,
} as const;

export const STORE_CATEGORIES: StoreCategory[] = [
  {
    id: 'cat-puja',
    slug: 'puja-items',
    name: 'Puja Items',
    shortLabel: 'Puja',
    description:
      'Pure Bhimseni camphor, temple-grade incense, hand-cast brass lamps, and daily samagri essentials.',
    imageUrl: '/images/categories/puja-items.svg',
    accentKey: 'puja',
    subcategories: [
      { slug: 'camphor-and-incense', name: 'Camphor & Incense' },
      { slug: 'brassware-and-diya', name: 'Brassware & Diya' },
    ],
  },
  {
    id: 'cat-kirana',
    slug: 'kirana-items',
    name: 'Kirana Items',
    shortLabel: 'Kirana',
    description:
      'Unpolished farm pulses, wood-pressed culinary oils, single-origin spices, and wholesome kitchen staples.',
    imageUrl: '/images/categories/kirana-items.svg',
    accentKey: 'kirana',
    subcategories: [
      { slug: 'pulses-and-staples', name: 'Pulses & Staples' },
      { slug: 'cold-pressed-oils', name: 'Cold-Pressed Oils' },
      { slug: 'spices-and-masalas', name: 'Spices & Masalas' },
    ],
  },
  {
    id: 'cat-ayurvedic',
    slug: 'ayurvedic-general-items',
    name: 'Ayurvedic General Items',
    shortLabel: 'Ayurvedic',
    description:
      'Classical herbal churnas, traditional tailams, and natural everyday formulations prepared with care.',
    imageUrl: '/images/categories/ayurvedic-items.svg',
    accentKey: 'ayurvedic',
    subcategories: [
      { slug: 'herbal-churnas', name: 'Herbal Churnas' },
      { slug: 'ayurvedic-oils', name: 'Ayurvedic Oils' },
    ],
  },
];

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    id: 'prod-camphor',
    slug: 'pure-bhimseni-camphor',
    name: 'Pure Bhimseni Camphor',
    brand: 'Thuljaiah Essentials',
    categorySlug: 'puja-items',
    subcategorySlug: 'camphor-and-incense',
    categoryName: 'Puja Items',
    shortDescription:
      '100% pure crystalline Bhimseni kapoor that burns cleanly with zero soot or ash residue.',
    description:
      'Derived naturally from pine resin, our Bhimseni Camphor crystals deliver a crisp, soothing temple aroma during daily aarti, homam, and festive rituals. Packed in airtight food-grade jars to preserve potency.',
    hsnCode: '2914',
    gstRateBps: 1800,
    isFeatured: true,
    attributes: [
      { label: 'Form', value: 'Natural Crystalline Flakes' },
      { label: 'Burn Quality', value: 'Zero chemical soot or residue' },
      { label: 'Storage', value: 'Keep lid tightly sealed in cool dry place' },
    ],
    images: [
      {
        id: 'img-cam-1',
        url: '/images/products/bhimseni-camphor.svg',
        alt: 'Pure Bhimseni Camphor airtight jar',
        isPrimary: true,
      },
      {
        id: 'img-cam-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Purity tested packaging seal for Pure Bhimseni Camphor',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-cam-100',
        sku: 'PUJA-CAM-100G',
        title: '100g Jar',
        mrpPaise: 19900,
        pricePaise: 16500,
        weightGrams: 130,
        availableQty: 42,
        isDefault: true,
      },
      {
        id: 'var-cam-250',
        sku: 'PUJA-CAM-250G',
        title: '250g Jar',
        mrpPaise: 44900,
        pricePaise: 37500,
        weightGrams: 290,
        availableQty: 18,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-agarbatti',
    slug: 'mysore-sandalwood-agarbatti',
    name: 'Mysore Sandalwood Agarbatti',
    brand: 'Thuljaiah Essentials',
    categorySlug: 'puja-items',
    subcategorySlug: 'camphor-and-incense',
    categoryName: 'Puja Items',
    shortDescription:
      'Hand-rolled charcoal-free sandalwood incense sticks with long-lasting woody fragrance.',
    description:
      'Crafted using traditional masala-batti rolling methods with natural sandalwood powder, honey, and aromatic resins. Free from synthetic phthalates and harsh charcoal smoke.',
    hsnCode: '3307',
    gstRateBps: 500,
    isFeatured: true,
    attributes: [
      { label: 'Burn Time', value: '45–50 minutes per stick' },
      { label: 'Composition', value: 'Charcoal-free natural masala blend' },
      { label: 'Origin', value: 'Karnataka, India' },
    ],
    images: [
      {
        id: 'img-aga-1',
        url: '/images/products/sandalwood-agarbatti.svg',
        alt: 'Mysore Sandalwood Agarbatti pack',
        isPrimary: true,
      },
      {
        id: 'img-aga-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Natural masala incense quality assurance',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-aga-100',
        sku: 'PUJA-AGA-100S',
        title: '100 Sticks Box',
        mrpPaise: 14500,
        pricePaise: 12000,
        weightGrams: 160,
        availableQty: 35,
        isDefault: true,
      },
      {
        id: 'var-aga-250',
        sku: 'PUJA-AGA-250S',
        title: '250 Sticks Value Pack',
        mrpPaise: 27500,
        pricePaise: 22500,
        weightGrams: 360,
        availableQty: 14,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-vilakku',
    slug: 'traditional-brass-kuthu-vilakku',
    name: 'Traditional Brass Kuthu Vilakku',
    brand: 'Thuljaiah Heritage',
    categorySlug: 'puja-items',
    subcategorySlug: 'brassware-and-diya',
    categoryName: 'Puja Items',
    shortDescription:
      'Heavy-gauge solid brass five-wick standing lamp finished by traditional South Indian artisans.',
    description:
      'Cast from virgin solid brass with a balanced base and deep oil cup for steady illumination during morning and evening prayers, festivals, and housewarmings.',
    hsnCode: '8306',
    gstRateBps: 1200,
    isFeatured: false,
    attributes: [
      { label: 'Material', value: '100% Solid Virgin Brass' },
      { label: 'Finish', value: 'Mirror Antique Polish' },
      { label: 'Care', value: 'Clean with tamarind or mild brass polish' },
    ],
    images: [
      {
        id: 'img-vil-1',
        url: '/images/products/brass-vilakku.svg',
        alt: 'Traditional Brass Kuthu Vilakku standing oil lamp',
        isPrimary: true,
      },
      {
        id: 'img-vil-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Handcrafted solid brass inspection seal',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-vil-5in',
        sku: 'PUJA-VIL-5IN',
        title: 'Small (5-inch)',
        mrpPaise: 79900,
        pricePaise: 69900,
        weightGrams: 320,
        availableQty: 11,
        isDefault: true,
      },
      {
        id: 'var-vil-7in',
        sku: 'PUJA-VIL-7IN',
        title: 'Medium (7-inch)',
        mrpPaise: 139900,
        pricePaise: 124900,
        weightGrams: 540,
        availableQty: 4,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-toor-dal',
    slug: 'unpolished-toor-dal',
    name: 'Unpolished Toor Dal',
    brand: 'Thuljaiah Harvest',
    categorySlug: 'kirana-items',
    subcategorySlug: 'pulses-and-staples',
    categoryName: 'Kirana Items',
    shortDescription:
      'Farm-sourced unpolished red gram dal free from artificial oil, water, or marble polish.',
    description:
      'Sortex-cleaned whole crop Toor Dal that cooks quickly into rich, aromatic sambar and everyday dal while retaining natural fiber and protein.',
    hsnCode: '0713',
    gstRateBps: 0,
    isFeatured: true,
    attributes: [
      { label: 'Processing', value: 'Unpolished & Sortex Cleaned' },
      { label: 'Shelf Life', value: '9 months' },
      { label: 'Dietary', value: 'High protein, zero preservatives' },
    ],
    images: [
      {
        id: 'img-toor-1',
        url: '/images/products/toor-dal.svg',
        alt: 'Unpolished Toor Dal pantry pack',
        isPrimary: true,
      },
      {
        id: 'img-toor-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Farm fresh unpolished grain assurance',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-toor-1kg',
        sku: 'KIR-TOOR-1KG',
        title: '1 kg Pack',
        mrpPaise: 19500,
        pricePaise: 17200,
        weightGrams: 1020,
        availableQty: 64,
        isDefault: true,
      },
      {
        id: 'var-toor-5kg',
        sku: 'KIR-TOOR-5KG',
        title: '5 kg Family Pack',
        mrpPaise: 94000,
        pricePaise: 84000,
        weightGrams: 5050,
        availableQty: 15,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-sesame-oil',
    slug: 'wood-pressed-sesame-oil',
    name: 'Wood-Pressed Sesame Oil',
    brand: 'Thuljaiah Harvest',
    categorySlug: 'kirana-items',
    subcategorySlug: 'cold-pressed-oils',
    categoryName: 'Kirana Items',
    shortDescription:
      'Traditional Mara Chekku cold-pressed gingelly oil extracted at low temperature.',
    description:
      'Pressed in slow-turning wooden ghani mills from sun-dried sesame seeds with natural palm jaggery, retaining antioxidants, nutty aroma, and authentic culinary richness.',
    hsnCode: '1515',
    gstRateBps: 500,
    isFeatured: true,
    attributes: [
      { label: 'Extraction', value: 'Wood-Pressed (Mara Chekku)' },
      { label: 'Refining', value: 'Unrefined, single-filtered' },
      { label: 'Shelf Life', value: '12 months' },
    ],
    images: [
      {
        id: 'img-oil-1',
        url: '/images/products/sesame-oil.svg',
        alt: 'Wood-Pressed Sesame Oil bottle',
        isPrimary: true,
      },
      {
        id: 'img-oil-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Cold-pressed unrefined oil purity seal',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-oil-500',
        sku: 'KIR-SES-500ML',
        title: '500 ml Bottle',
        mrpPaise: 32500,
        pricePaise: 29500,
        weightGrams: 540,
        availableQty: 27,
        isDefault: true,
      },
      {
        id: 'var-oil-1l',
        sku: 'KIR-SES-1L',
        title: '1 Litre Bottle',
        mrpPaise: 62000,
        pricePaise: 56000,
        weightGrams: 1060,
        availableQty: 19,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-turmeric',
    slug: 'guntur-sannam-turmeric-powder',
    name: 'Salem High-Curcumin Turmeric Powder',
    brand: 'Thuljaiah Harvest',
    categorySlug: 'kirana-items',
    subcategorySlug: 'spices-and-masalas',
    categoryName: 'Kirana Items',
    shortDescription:
      'Single-origin Salem haldi stone-ground in small batches for vibrant colour and aroma.',
    description:
      'Grown in nutrient-rich soils of Salem, Tamil Nadu, our whole turmeric rhizomes are sun-cured and cool-milled to preserve natural curcuminoids and essential oils.',
    hsnCode: '0910',
    gstRateBps: 500,
    isFeatured: false,
    attributes: [
      { label: 'Curcumin Content', value: '3.5%+ natural curcumin' },
      { label: 'Milling', value: 'Cold stone-ground' },
      { label: 'Additives', value: 'Zero artificial colour or starch' },
    ],
    images: [
      {
        id: 'img-tur-1',
        url: '/images/products/turmeric-powder.svg',
        alt: 'Salem High-Curcumin Turmeric Powder pack',
        isPrimary: true,
      },
      {
        id: 'img-tur-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Single-origin spice purity seal',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-tur-200',
        sku: 'KIR-TUR-200G',
        title: '200g Pouch',
        mrpPaise: 11000,
        pricePaise: 9500,
        weightGrams: 220,
        availableQty: 48,
        isDefault: true,
      },
      {
        id: 'var-tur-500',
        sku: 'KIR-TUR-500G',
        title: '500g Pouch',
        mrpPaise: 26000,
        pricePaise: 22500,
        weightGrams: 530,
        availableQty: 20,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-ashwagandha',
    slug: 'organic-ashwagandha-churna',
    name: 'Organic Ashwagandha Churna',
    brand: 'Thuljaiah Ayurveda',
    categorySlug: 'ayurvedic-general-items',
    subcategorySlug: 'herbal-churnas',
    categoryName: 'Ayurvedic General Items',
    shortDescription:
      'Shade-dried Nagori Withania somnifera root powder for daily vitality and restful balance.',
    description:
      'Prepared exclusively from mature Nagori Ashwagandha roots without stem fillers, finely sieved into an easy-to-mix traditional churna.',
    hsnCode: '3004',
    gstRateBps: 1200,
    isFeatured: true,
    attributes: [
      { label: 'Botanical Source', value: 'Withania somnifera (Root only)' },
      { label: 'Suggested Use', value: '1/2 tsp with warm milk or water' },
      { label: 'Shelf Life', value: '24 months' },
    ],
    images: [
      {
        id: 'img-ash-1',
        url: '/images/products/ashwagandha-churna.svg',
        alt: 'Organic Ashwagandha Churna jar',
        isPrimary: true,
      },
      {
        id: 'img-ash-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Ayurvedic root churna quality assurance',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-ash-100',
        sku: 'AYU-ASHW-100G',
        title: '100g Jar',
        mrpPaise: 22000,
        pricePaise: 18900,
        weightGrams: 140,
        availableQty: 31,
        isDefault: true,
      },
      {
        id: 'var-ash-250',
        sku: 'AYU-ASHW-250G',
        title: '250g Jar',
        mrpPaise: 41000,
        pricePaise: 34900,
        weightGrams: 300,
        availableQty: 12,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-triphala',
    slug: 'triphala-churna-classical',
    name: 'Classical Triphala Churna',
    brand: 'Thuljaiah Ayurveda',
    categorySlug: 'ayurvedic-general-items',
    subcategorySlug: 'herbal-churnas',
    categoryName: 'Ayurvedic General Items',
    shortDescription:
      'Traditional 1:2:4 blend of Amalaki, Bibhitaki, and Haritaki for gentle digestive support.',
    description:
      'Desi seedless fruits of Amla, Baheda, and Harad dried in shade and blended in classical Ayurvedic proportions.',
    hsnCode: '3004',
    gstRateBps: 1200,
    isFeatured: false,
    attributes: [
      { label: 'Ingredients', value: 'Amalaki, Bibhitaki, Haritaki' },
      { label: 'Ratio', value: 'Classical Ayurvedic Formulation' },
      { label: 'Shelf Life', value: '24 months' },
    ],
    images: [
      {
        id: 'img-tri-1',
        url: '/images/products/triphala-churna.svg',
        alt: 'Classical Triphala Churna jar',
        isPrimary: true,
      },
      {
        id: 'img-tri-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Classical Ayurvedic formulation seal',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-tri-100',
        sku: 'AYU-TRIP-100G',
        title: '100g Jar',
        mrpPaise: 17000,
        pricePaise: 14500,
        weightGrams: 140,
        availableQty: 29,
        isDefault: true,
      },
      {
        id: 'var-tri-250',
        sku: 'AYU-TRIP-250G',
        title: '250g Jar',
        mrpPaise: 32000,
        pricePaise: 27000,
        weightGrams: 300,
        availableQty: 0,
        isDefault: false,
      },
    ],
  },
  {
    id: 'prod-bhringraj',
    slug: 'bhringraj-kesha-tailam',
    name: 'Bhringraj Kesha Tailam',
    brand: 'Thuljaiah Ayurveda',
    categorySlug: 'ayurvedic-general-items',
    subcategorySlug: 'ayurvedic-oils',
    categoryName: 'Ayurvedic General Items',
    shortDescription:
      'Slow-infused herbal hair oil in pure sesame base with Bhringraj, Brahmi, and Amla.',
    description:
      'Prepared following classical Taila Paka Vidhi by simmering fresh Bhringraj decoction with sesame oil for deep scalp nourishment.',
    hsnCode: '3004',
    gstRateBps: 1200,
    isFeatured: true,
    attributes: [
      { label: 'Base Oil', value: 'Cold-pressed Black Sesame Oil' },
      { label: 'Key Herbs', value: 'Bhringraj, Brahmi, Amla, Hibiscus' },
      { label: 'Mineral Oil', value: '0% Paraffin or Silicones' },
    ],
    images: [
      {
        id: 'img-bhr-1',
        url: '/images/products/bhringraj-tailam.svg',
        alt: 'Bhringraj Kesha Tailam herbal oil bottle',
        isPrimary: true,
      },
      {
        id: 'img-bhr-2',
        url: '/images/products/quality-seal.svg',
        alt: 'Taila Paka Vidhi herbal oil seal',
        isPrimary: false,
      },
    ],
    variants: [
      {
        id: 'var-bhr-100',
        sku: 'AYU-BHR-100ML',
        title: '100 ml Bottle',
        mrpPaise: 27500,
        pricePaise: 24000,
        weightGrams: 135,
        availableQty: 22,
        isDefault: true,
      },
      {
        id: 'var-bhr-200',
        sku: 'AYU-BHR-200ML',
        title: '200 ml Bottle',
        mrpPaise: 51000,
        pricePaise: 45000,
        weightGrams: 250,
        availableQty: 9,
        isDefault: false,
      },
    ],
  },
];

export function getDefaultVariant(product: StoreProduct): ProductVariantOption {
  const found =
    product.variants.find((variant) => variant.isDefault) ?? product.variants[0];
  if (!found) {
    throw new Error(`Product ${product.slug} has no variants.`);
  }
  return found;
}

export function getPrimaryImage(product: StoreProduct): ProductGalleryImage {
  const found =
    product.images.find((image) => image.isPrimary) ?? product.images[0];
  if (!found) {
    return {
      id: `${product.id}-fallback`,
      url: '/images/products/quality-seal.svg',
      alt: product.name,
      isPrimary: true,
    };
  }
  return found;
}

export function getProductBySlug(slug: string): StoreProduct | undefined {
  return STORE_PRODUCTS.find((product) => product.slug === slug);
}

export function getCategoryBySlug(slug: string): StoreCategory | undefined {
  return STORE_CATEGORIES.find((category) => category.slug === slug);
}

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'name-asc';

export interface CatalogQueryParams {
  q?: string;
  category?: string;
  subcategory?: string;
  maxPricePaise?: number;
  inStockOnly?: boolean;
  sort?: SortOption;
  page?: number;
  pageSize?: number;
}

export function queryCatalogProducts(params: CatalogQueryParams) {
  const q = params.q?.trim().toLowerCase() ?? '';
  const pageSize = params.pageSize ?? 6;
  const requestedPage = Math.max(1, params.page ?? 1);

  let filtered = STORE_PRODUCTS.filter((product) => {
    if (params.category && product.categorySlug !== params.category) {
      return false;
    }
    if (params.subcategory && product.subcategorySlug !== params.subcategory) {
      return false;
    }
    if (q) {
      const haystack = `${product.name} ${product.brand} ${product.shortDescription} ${product.categoryName}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    const defaultVariant = getDefaultVariant(product);
    if (
      typeof params.maxPricePaise === 'number' &&
      defaultVariant.pricePaise > params.maxPricePaise
    ) {
      return false;
    }
    if (params.inStockOnly) {
      const hasStock = product.variants.some((variant) => variant.availableQty > 0);
      if (!hasStock) {
        return false;
      }
    }
    return true;
  });

  const sort = params.sort ?? 'featured';
  filtered = [...filtered].sort((a, b) => {
    if (sort === 'price-asc') {
      return getDefaultVariant(a).pricePaise - getDefaultVariant(b).pricePaise;
    }
    if (sort === 'price-desc') {
      return getDefaultVariant(b).pricePaise - getDefaultVariant(a).pricePaise;
    }
    if (sort === 'name-asc') {
      return a.name.localeCompare(b.name);
    }
    if (a.isFeatured !== b.isFeatured) {
      return a.isFeatured ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const start = (currentPage - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return {
    items,
    totalCount,
    totalPages,
    currentPage,
    pageSize,
  };
}
