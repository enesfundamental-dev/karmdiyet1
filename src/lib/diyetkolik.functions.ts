import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface DkServing {
  serving_id: string;         // slug + index, örn: "haslanmis-yumurta-0"
  serving_description: string; // "Adet (Orta)", "Gram", "Porsiyon" vb.
  calories: number;
  protein: number;
  fat: number;
  carbohydrate: number;
  // Genişletilmiş besin değerleri (diyetkolik'ten geliyorsa)
  fiber?: number;
  sugar?: number;
  sodium?: number;
  cholesterol?: number;
}

export interface DkFood {
  food_id: string;   // slug, örn: "haslanmis-yumurta"
  food_name: string;
  servings: DkServing[];
}

export interface DkSearchResult {
  food_id: string;    // slug
  food_name: string;
  food_description: string | null; // "1 Adet (Orta) • 78 kcal"
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const BASE = "https://www.diyetkolik.com";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
};

/** Kısa gecikme — sunucuya çok hızlı istek atmamak için */
function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** slug'u URL'den çıkar: ".../kac-kalori/haslanmis-yumurta" → "haslanmis-yumurta" */
function slugFromUrl(url: string): string {
  const parts = url.split("/");
  return parts[parts.length - 1] ?? "";
}

// ─── Arama Sayfası Parser ────────────────────────────────────────────────────

/**
 * /kac-kalori/arama/<query> sayfasını çeker ve bağlantıları parse eder.
 * Sonuçlar şu formattadır (markdown'dan):
 *   [Haşlanmış Yumurta1 Adet (Orta) • 78 kcal](https://www.diyetkolik.com/kac-kalori/haslanmis-yumurta)
 */
function parseSearchResults(html: string): DkSearchResult[] {
  const results: DkSearchResult[] = [];

  // Markdown'a dönüştürülmüş içerik yerine ham HTML'de link + metin pattern'ini yakala
  // Pattern: /kac-kalori/<slug> içeren anchor tag'leri
  // Hem HTML hem markdown-dönüşüm durumunu kapsamak için iki regex:

  // 1) Ham HTML: <a href="/kac-kalori/slug" ...>Food Name<small>desc</small></a>
  const htmlLinkRe =
    /href="\/kac-kalori\/([^"/]+)"[^>]*>([\s\S]*?)<\/a>/gi;

  let m: RegExpExecArray | null;
  const seen = new Set<string>();

  while ((m = htmlLinkRe.exec(html)) !== null) {
    const slug = m[1];
    if (!slug || slug === "arama" || slug.startsWith("arama/") || seen.has(slug)) continue;

    // İçerik kısmından tüm HTML tag'leri temizle
    const innerText = m[2]
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (!innerText) continue;

    // Besin adı: kcal bilgisinden önceki kısım
    // Örnek: "Yumurta Akı (Yumurta Beyazı)1 Porsiyon (Orta) • 16 kcal"
    //        "Haşlanmış Yumurta1 Adet (Orta) • 78 kcal"
    const kcalMatch = innerText.match(/^(.+?)(\d+\s+(?:Adet|Porsiyon|Gram|g|ml|Tatlı|Yemek|Çay|Fincan|Dilim|Bardak|Küçük|Orta|Büyük).+?•.+?kcal)/i);

    let foodName = innerText;
    let description: string | null = null;

    if (kcalMatch) {
      foodName = kcalMatch[1].trim();
      description = kcalMatch[2].trim();
    } else {
      // Daha basit bir fallback: sayı ile başlayan kısmı desc say
      const splitIdx = innerText.search(/\d/);
      if (splitIdx > 2) {
        foodName = innerText.slice(0, splitIdx).trim();
        description = innerText.slice(splitIdx).trim() || null;
      }
    }

    if (foodName.length < 2) continue;

    seen.add(slug);
    results.push({
      food_id: slug,
      food_name: foodName,
      food_description: description,
    });
  }

  return results;
}

// ─── Besin Detay Parser (Next.js RSC Flight payload) ─────────────────────────

/**
 * Mevcut scraper projesindeki FlightParser + FoodExtractor mantığını
 * burada server fonksiyon içinde tekrar uyguluyor.
 * Diyetkolik Next.js kullandığı için veri self.__next_f.push(...) blokları içinde.
 */
function parseFlightPayload(html: string): Record<string, unknown> {
  const chunkRe = /self\.__next_f\.push\((.*?)\)<\/script>/gs;
  let stream = "";

  for (const match of html.matchAll(chunkRe)) {
    const chunk = match[1];
    const lineMatch = chunk.match(/\[1,"(.*)"\]$/s);
    if (!lineMatch) continue;

    let text = lineMatch[1]
      .replace(/\\n/g, "\n")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\")
      .replace(/\\u003c/g, "<")
      .replace(/\\u003e/g, ">")
      .replace(/\\u0026/g, "&");

    stream += text;
  }

  const objects: Record<string, unknown> = {};

  for (const line of stream.split("\n")) {
    if (!line.includes(":")) continue;
    const colonIdx = line.indexOf(":");
    const key = line.slice(0, colonIdx);
    if (!/^[0-9a-f]+$/.test(key)) continue;
    const value = line.slice(colonIdx + 1).trim();
    if (!value) continue;
    if (value.startsWith("{") || value.startsWith("[")) {
      try {
        objects[key] = JSON.parse(value);
      } catch {
        // parse hatası — atla
      }
    }
  }

  return objects;
}

function extractFoodData(objects: Record<string, unknown>): DkFood | null {
  // "list" anahtarını içeren objeyi bul
  const allJson = JSON.stringify(objects);
  const listStart = allJson.indexOf('"list":');
  if (listStart === -1) return null;

  // "list" içindeki objeyi çıkar
  const braceStart = allJson.indexOf("{", listStart);
  let depth = 0;
  let i = braceStart;
  for (; i < allJson.length; i++) {
    if (allJson[i] === "{") depth++;
    else if (allJson[i] === "}") {
      depth--;
      if (depth === 0) break;
    }
  }

  let listObj: Record<string, unknown>;
  try {
    listObj = JSON.parse(allJson.slice(braceStart, i + 1));
  } catch {
    return null;
  }

  const nutritionalValues = listObj["nutritional_values"] as Array<{
    name: string;
    current_amount: number;
    calorie: number;
    ingredient: Array<{ title: string; unit_gr: number; unit: string }>;
  }>;

  if (!Array.isArray(nutritionalValues) || nutritionalValues.length === 0) {
    return null;
  }

  const descTop = (listObj["description_top"] as string) ?? "";
  const foodName = descTop.split(" kaç")[0].trim() || descTop;

  // Slug'u image URL'den ya da description'dan bulmak zor, üst context'ten geliyor
  const imageUrl = (listObj["image"] as string) ?? "";

  const servings: DkServing[] = nutritionalValues.map((s, idx) => {
    const nutrients: Record<string, number> = {};
    for (const ing of s.ingredient ?? []) {
      nutrients[ing.title.toLowerCase()] = ing.unit_gr ?? 0;
    }

    return {
      serving_id: `serving-${idx}`,
      serving_description: s.name,
      calories: s.calorie ?? 0,
      protein: nutrients["protein"] ?? 0,
      fat: nutrients["yağ"] ?? 0,
      carbohydrate: nutrients["karbonhidrat"] ?? 0,
      fiber: nutrients["lif"] ?? nutrients["diyet lifi"] ?? undefined,
      sugar: nutrients["şeker"] ?? undefined,
      sodium: nutrients["sodyum"] ?? undefined,
      cholesterol: nutrients["kolesterol"] ?? undefined,
    };
  });

  return {
    food_id: imageUrl, // geçici — çağıran taraf slug'u biliyor
    food_name: foodName,
    servings,
  };
}

// ─── Server Functions ─────────────────────────────────────────────────────────

/**
 * Diyetkolik arama sayfasını çek ve sonuçları döndür.
 * Rate limit: ~500ms gecikme (kişisel kullanım için yeterli)
 */
export const searchFoods = createServerFn({ method: "POST" })
  .inputValidator((d: { q: string }) => z.object({ q: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<DkSearchResult[] | { error: string }> => {
    try {
      await delay(300); // kısa bekleme

      const url = `${BASE}/kac-kalori/arama/${encodeURIComponent(data.q)}`;
      const res = await fetch(url, { headers: HEADERS });

      if (!res.ok) {
        if (res.status === 429) {
          return { error: "Çok fazla istek. Lütfen birkaç saniye bekleyip tekrar deneyin." };
        }
        return { error: `Arama başarısız: HTTP ${res.status}` };
      }

      const html = await res.text();
      const results = parseSearchResults(html);

      return results;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { error: `Arama hatası: ${msg}` };
    }
  });

/**
 * Besin detayını çek — slug ile.
 * Diyetkolik'teki Next.js RSC payload'ından nutritional_values parse edilir.
 */
export const getFood = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => z.object({ id: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<DkFood | null> => {
    try {
      await delay(500); // detay sayfası için biraz daha uzun bekle

      const slug = data.id; // food_id = slug
      const url = `${BASE}/kac-kalori/${encodeURIComponent(slug)}`;
      const res = await fetch(url, { headers: HEADERS });

      if (!res.ok) return null;

      const html = await res.text();
      const objects = parseFlightPayload(html);
      const food = extractFoodData(objects);

      if (!food) return null;

      // Slug'u düzelt
      food.food_id = slug;

      return food;
    } catch {
      return null;
    }
  });
