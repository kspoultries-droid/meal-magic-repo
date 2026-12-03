import bbq from "@/assets/category-bbq.webp.asset.json";
import biryani from "@/assets/category-biryani.webp.asset.json";
import broast from "@/assets/category-broast.webp.asset.json";
import burgers from "@/assets/category-burgers.webp.asset.json";
import chinese from "@/assets/category-chinese.webp.asset.json";
import coffee from "@/assets/category-coffee.webp.asset.json";
import desserts from "@/assets/category-desserts.webp.asset.json";
import healthy from "@/assets/category-healthy.webp.asset.json";
import juice from "@/assets/category-juice.webp.asset.json";
import karahi from "@/assets/category-karahi.webp.asset.json";
import pizza from "@/assets/category-pizza.webp.asset.json";
import shawarma from "@/assets/category-shawarma.webp.asset.json";
import studioBbq from "@/assets/food-studio-bbq.webp.asset.json";
import studioBiryani from "@/assets/food-studio-biryani.webp.asset.json";
import studioKarahi from "@/assets/food-studio-karahi.webp.asset.json";

export type DishPhoto = { id: string; url: string; en: string; ur: string; keywords: string[] };

export const DISH_PHOTOS: DishPhoto[] = [
  { id: "biryani", url: biryani.url, en: "Biryani", ur: "بریانی", keywords: ["biryani", "pulao", "rice", "بریانی", "پلاؤ", "چاول"] },
  { id: "biryani-2", url: studioBiryani.url, en: "Biryani (platter)", ur: "بریانی (پلیٹر)", keywords: ["biryani", "بریانی"] },
  { id: "karahi", url: karahi.url, en: "Karahi", ur: "کڑاہی", keywords: ["karahi", "kadai", "handi", "qorma", "korma", "salan", "کڑاہی", "ہانڈی", "قورمہ", "سالن"] },
  { id: "karahi-2", url: studioKarahi.url, en: "Karahi (studio)", ur: "کڑاہی (اسٹوڈیو)", keywords: ["karahi", "کڑاہی"] },
  { id: "bbq", url: bbq.url, en: "BBQ / Tikka", ur: "بار بی کیو / تکہ", keywords: ["bbq", "tikka", "kabab", "kebab", "seekh", "boti", "تکہ", "کباب", "سیخ", "بوٹی", "بار بی کیو"] },
  { id: "bbq-2", url: studioBbq.url, en: "BBQ platter", ur: "بار بی کیو پلیٹر", keywords: ["bbq", "platter", "بار بی کیو"] },
  { id: "burger", url: burgers.url, en: "Burger", ur: "برگر", keywords: ["burger", "zinger", "برگر", "زنگر"] },
  { id: "pizza", url: pizza.url, en: "Pizza", ur: "پیزا", keywords: ["pizza", "پیزا"] },
  { id: "broast", url: broast.url, en: "Broast / Fried chicken", ur: "بروسٹ / فرائیڈ چکن", keywords: ["broast", "fried", "wings", "nuggets", "fries", "بروسٹ", "فرائیڈ", "ونگز"] },
  { id: "shawarma", url: shawarma.url, en: "Shawarma / Roll", ur: "شوارما / رول", keywords: ["shawarma", "roll", "wrap", "paratha roll", "شوارما", "رول"] },
  { id: "chinese", url: chinese.url, en: "Chinese", ur: "چائنیز", keywords: ["chinese", "chowmein", "noodles", "manchurian", "soup", "fried rice", "چائنیز", "چاؤمین", "سوپ"] },
  { id: "desserts", url: desserts.url, en: "Dessert / Bakery", ur: "میٹھا / بیکری", keywords: ["dessert", "cake", "kheer", "halwa", "ice cream", "pastry", "sweet", "میٹھا", "کیک", "کھیر", "حلوہ", "پیسٹری"] },
  { id: "coffee", url: coffee.url, en: "Tea / Coffee", ur: "چائے / کافی", keywords: ["tea", "chai", "coffee", "چائے", "کافی"] },
  { id: "juice", url: juice.url, en: "Juice / Shake", ur: "جوس / شیک", keywords: ["juice", "shake", "lassi", "drink", "jus", "جوس", "شیک", "لسی"] },
  { id: "healthy", url: healthy.url, en: "Salad / Healthy", ur: "سلاد / صحت بخش", keywords: ["salad", "healthy", "raita", "سلاد", "رائتہ"] },
];

/** Library photos whose keywords appear in the dish name come first; nothing is reordered when no name matches. */
export function suggestDishPhotos(dishName: string, photos: DishPhoto[] = DISH_PHOTOS): DishPhoto[] {
  const name = (dishName || "").toLowerCase().trim();
  if (!name) return photos;
  const score = (p: DishPhoto) => (p.keywords.some((k) => name.includes(k.toLowerCase())) ? 1 : 0);
  return [...photos].sort((a, b) => score(b) - score(a));
}

export function isLibraryDishPhoto(url: string | null | undefined): boolean {
  return !!url && DISH_PHOTOS.some((p) => p.url === url);
}
