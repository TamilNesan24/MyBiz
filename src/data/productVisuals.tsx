import React, { useEffect, useState } from 'react';
import { Product } from '../types/pos';
import posChickenCurryCutImg from '../assets/images/pos_chicken_curry_cut_1797066849032.jpg';
import posChickenBonelessImg from '../assets/images/pos_chicken_boneless_1797066847001.jpg';
import posCountryChickenImg from '../assets/images/pos_country_chicken_1797067314265.jpg';
import posMuttonCurryCutImg from '../assets/images/pos_mutton_curry_cut_1797066847104.jpg';
import posMuttonKheemaImg from '../assets/images/pos_mutton_kheema_1797066847173.jpg';
import posMuttonChopsImg from '../assets/images/pos_mutton_chops_1797067312086.jpg';
import posQuailCleanedImg from '../assets/images/pos_quail_cleaned_1797067314106.jpg';
import posChickenLiverImg from '../assets/images/pos_chicken_liver_1797067314088.jpg';
import posCountryEggsImg from '../assets/images/pos_country_eggs_1797066847683.jpg';
import posSeafoodSurmaiImg from '../assets/images/pos_seafood_surmai_1797067314528.jpg';
import posFreshRedApplesImg from '../assets/images/pos_fresh_red_apples_1797067314979.jpg';
import posHyderabadiBiryaniImg from '../assets/images/pos_hyderabadi_biryani_1797066849663.jpg';
import posFreshTomatoesImg from '../assets/images/pos_fresh_tomatoes_1797667328033.jpg';
import posFreshBananasImg from '../assets/images/pos_fresh_bananas_1797667327878.jpg';
import posSmallOnionsImg from '../assets/images/pos_small_onions_1797667329589.jpg';
import posFreshOrangesImg from '../assets/images/pos_fresh_oranges_1797667329173.jpg';
import posCauliflowerCabbageImg from '../assets/images/pos_cauliflower_cabbage_1797667327693.jpg';
import posFreshGrapesImg from '../assets/images/pos_fresh_grapes_1797667330765.jpg';

export const PRODUCT_PHOTO_BY_ID: Record<string, string> = {
  // Hanifa Bhai — Fresh Fruits & Vegetables (Primary Shop)
  prd_hb_f01: posFreshRedApplesImg,
  prd_hb_f02: posFreshBananasImg,
  prd_hb_f03: posFreshOrangesImg,
  prd_hb_f04: posFreshGrapesImg,
  prd_hb_f06: posFreshTomatoesImg,
  prd_hb_f07: posSmallOnionsImg,
  prd_hb_f08: posCauliflowerCabbageImg,

  // Hanifa Bhai — Meat Shop
  prd_hb_m01: posChickenCurryCutImg,
  prd_hb_m02: posChickenBonelessImg,
  prd_hb_m03: posCountryChickenImg,
  prd_hb_m04: posMuttonCurryCutImg,
  prd_hb_m05: posMuttonKheemaImg,
  prd_hb_m06: posMuttonChopsImg,
  prd_hb_m07: posQuailCleanedImg,
  prd_hb_m08: posChickenLiverImg,
  prd_hb_m09: posCountryEggsImg,

  // FreshHarvest — Butcher Shop
  prd_btc_01: posChickenCurryCutImg,
  prd_btc_02: posChickenBonelessImg,
  prd_btc_03: posChickenLiverImg,
  prd_btc_04: posMuttonCurryCutImg,
  prd_btc_05: posMuttonKheemaImg,
  prd_btc_06: posSeafoodSurmaiImg,
  prd_btc_07: posSeafoodSurmaiImg,
  prd_btc_08: posCountryEggsImg,

  // FreshHarvest — Fruit Shop
  prd_frt_04: posFreshRedApplesImg,

  // Dining featured item
  prd_sr_04: posHyderabadiBiryaniImg,
};

export interface PresetProductPhoto {
  id: string;
  label: string;
  group: 'produce' | 'meat' | 'other';
  url: string;
}

export const PRESET_PRODUCT_PHOTOS: PresetProductPhoto[] = [
  { id: 'tomato', label: 'Tomatoes', group: 'produce', url: posFreshTomatoesImg },
  { id: 'onion', label: 'Small Onions', group: 'produce', url: posSmallOnionsImg },
  { id: 'cauliflower', label: 'Cauliflower / Cabbage', group: 'produce', url: posCauliflowerCabbageImg },
  { id: 'apple', label: 'Apples', group: 'produce', url: posFreshRedApplesImg },
  { id: 'banana', label: 'Bananas', group: 'produce', url: posFreshBananasImg },
  { id: 'orange', label: 'Oranges', group: 'produce', url: posFreshOrangesImg },
  { id: 'grapes', label: 'Grapes', group: 'produce', url: posFreshGrapesImg },
  { id: 'chicken', label: 'Chicken Cut', group: 'meat', url: posChickenCurryCutImg },
  { id: 'boneless', label: 'Boneless', group: 'meat', url: posChickenBonelessImg },
  { id: 'mutton', label: 'Mutton Cut', group: 'meat', url: posMuttonCurryCutImg },
  { id: 'eggs', label: 'Eggs', group: 'other', url: posCountryEggsImg },
  { id: 'fish', label: 'Fish', group: 'meat', url: posSeafoodSurmaiImg },
  { id: 'quail', label: 'Quail', group: 'meat', url: posQuailCleanedImg },
  { id: 'country_chicken', label: 'Country Chicken', group: 'meat', url: posCountryChickenImg },
  { id: 'kheema', label: 'Mutton Kheema', group: 'meat', url: posMuttonKheemaImg },
  { id: 'chops', label: 'Mutton Chops', group: 'meat', url: posMuttonChopsImg },
  { id: 'liver', label: 'Chicken Liver', group: 'meat', url: posChickenLiverImg },
  { id: 'biryani', label: 'Biryani', group: 'other', url: posHyderabadiBiryaniImg },
];

export function getProductImageUrl(product: Product): string | undefined {
  // Explicit empty string means the shop owner intentionally removed the photo
  if (product.image_url === '') return undefined;
  return product.image_url ?? PRODUCT_PHOTO_BY_ID[product.product_id];
}

function getTypographicMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'IT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

const FALLBACK_TINTS = [
  'bg-emerald-50 text-emerald-800',
  'bg-amber-50 text-amber-800',
  'bg-lime-50 text-lime-800',
  'bg-orange-50 text-orange-800',
  'bg-teal-50 text-teal-800',
  'bg-rose-50 text-rose-800',
];

function getTintClass(idOrName: string): string {
  let sum = 0;
  for (let i = 0; i < idOrName.length; i += 1) {
    sum += idOrName.charCodeAt(i);
  }
  return FALLBACK_TINTS[sum % FALLBACK_TINTS.length];
}

interface ProductThumbnailProps {
  product: Product;
  className?: string;
  fallbackMode?: 'none' | 'typographic_box';
}

export const ProductThumbnail: React.FC<ProductThumbnailProps> = ({
  product,
  className = 'w-full h-24',
  fallbackMode = 'typographic_box',
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const photoUrl = getProductImageUrl(product);

  useEffect(() => {
    setImageFailed(false);
  }, [photoUrl]);

  if (photoUrl && !imageFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={photoUrl}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (fallbackMode === 'typographic_box') {
    const tint = getTintClass(product.product_id || product.name);
    return (
      <div
        className={`relative overflow-hidden font-bold tracking-tight flex items-center justify-center select-none ${tint} ${className}`}
        aria-hidden="true"
      >
        <span className="text-lg sm:text-xl opacity-85">
          {getTypographicMonogram(product.name)}
        </span>
      </div>
    );
  }

  return null;
};
