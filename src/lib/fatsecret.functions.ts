import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// FatSecret credentials are read at call time from Lovable Cloud secrets
function getCreds() {
  const id = process.env.FATSECRET_CLIENT_ID;
  const secret = process.env.FATSECRET_CLIENT_SECRET;
  if (!id || !secret) throw new Error("FatSecret kimlik bilgileri ayarlanmamış");
  return { id, secret };
}

type FatsecretPayload = {
  error?: { code?: number; message?: string };
  suggestions?: { suggestion?: unknown };
  foods_search?: { results?: { food?: unknown } };
  foods?: { food?: unknown };
  food?: {
    food_id?: unknown;
    food_name?: unknown;
    brand_name?: unknown;
    servings?: { serving?: unknown };
  };
};

let cachedToken: { token: string; expiresAt: number } | null = null;

function encodeOauth(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function base64FromBytes(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

async function hmacSha1Base64(value: string, key: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(value));
  return base64FromBytes(new Uint8Array(signature));
}

async function signedFatsecretCall(params: Record<string, string>): Promise<FatsecretPayload> {
  const { id, secret } = getCreds();
  const baseUrl = "https://platform.fatsecret.com/rest/server.api";
  const oauthParams: Record<string, string> = {
    ...params,
    format: "json",
    oauth_consumer_key: id,
    oauth_nonce: `${Date.now()}${Math.random().toString(36).slice(2)}`,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_version: "1.0",
    region: "TR",
    language: "tr",
  };
  const normalized = Object.entries(oauthParams)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeOauth(key)}=${encodeOauth(value)}`)
    .join("&");
  const signatureBase = `GET&${encodeOauth(baseUrl)}&${encodeOauth(normalized)}`;
  oauthParams.oauth_signature = await hmacSha1Base64(signatureBase, `${encodeOauth(secret)}&`);
  const url = new URL(baseUrl);
  Object.entries(oauthParams).forEach(([key, value]) => url.searchParams.set(key, value));
  const res = await fetch(url.toString());
  return res.json() as Promise<FatsecretPayload>;
}

async function getToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.token;
  }

  const { id, secret } = getCreds();
  const auth = btoa(`${id}:${secret}`);
  const res = await fetch("https://oauth.fatsecret.com/connect/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!res.ok) {
    const text = await res.text();
    if (text.includes("invalid_client")) {
      throw new Error("FATSECRET_OAUTH2_INVALID_CLIENT");
    }
    throw new Error(`Token Hatası: ${text}`);
  }

  const data = await res.json();
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return data.access_token;
}

async function fatsecretCall(params: Record<string, string>): Promise<FatsecretPayload> {
  try {
    const token = await getToken();
    const url = new URL("https://platform.fatsecret.com/rest/server.api");
    const callParams = { ...params, region: "TR", language: "tr", format: "json" };
    Object.entries(callParams).forEach(([k, v]) => url.searchParams.set(k, v));

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });

    const data = (await res.json()) as FatsecretPayload;
    if (data.error) {
      if (data.error.code === 21) {
        console.warn("FatSecret IP kısıtlaması algılandı.");
      }
      return data;
    }
    return data;
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "FATSECRET_OAUTH2_INVALID_CLIENT") {
      return signedFatsecretCall(params);
    }
    throw error;
  }
}

// 1. ÖNERİLER (Autocomplete) — premium gerektirir, fallback olarak search kullanılır
export const getSuggestions = createServerFn({ method: "POST" })
  .inputValidator((d: { q: string }) => z.object({ q: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const res = await fatsecretCall({
      method: "foods.search",
      search_expression: data.q,
      max_results: "5",
      region: "tr",
      language: "tr",
    });
    if (res?.error) return { error: res.error.message };
    const raw = res?.foods_search?.results?.food || res?.foods?.food || [];
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr
      .map((f) => {
        const food = f as Record<string, unknown>;
        return food.food_name ? String(food.food_name) : null;
      })
      .filter((x): x is string => Boolean(x));
  });

// 2. ARAMA (Search) Fonksiyonu
export const searchFoods = createServerFn({ method: "POST" })
  .inputValidator((d: { q: string }) => z.object({ q: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const res = await fatsecretCall({
      method: "foods.search",
      search_expression: data.q,
      max_results: "15",
      region: "tr",
      language: "tr",
    });

    if (res?.error) return { error: res.error.message };

    const raw = res?.foods_search?.results?.food || res?.foods?.food || [];
    return Array.isArray(raw) ? raw : [raw];
  });

// Types consumed by the search modal
export interface FsServing {
  serving_id: string;
  serving_description: string;
  calories: number;
  protein: number;
  fat: number;
  carbohydrate: number;
}

export interface FsFood {
  food_id: string;
  food_name: string;
  brand_name?: string | null;
  servings: FsServing[];
}

function toNum(v: unknown): number {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "0"));
  return Number.isFinite(n) ? n : 0;
}

// 3. DETAY (Get) Fonksiyonu
export const getFoodDetail = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => z.object({ id: z.string() }).parse(d))
  .handler(async ({ data }): Promise<FsFood | null> => {
    const res = await fatsecretCall({
      method: "food.get.v2",
      food_id: data.id,
    });
    const food = res?.food;
    if (!food) return null;
    const rawServings = food.servings?.serving ?? [];
    const servingsArr = Array.isArray(rawServings) ? rawServings : [rawServings];
    return {
      food_id: String(food.food_id),
      food_name: String(food.food_name ?? ""),
      brand_name: food.brand_name == null ? null : String(food.brand_name),
      servings: servingsArr.map((s) => {
        const serving = s as Record<string, unknown>;
        return {
          serving_id: String(serving.serving_id),
          serving_description: String(serving.serving_description ?? ""),
          calories: toNum(serving.calories),
          protein: toNum(serving.protein),
          fat: toNum(serving.fat),
          carbohydrate: toNum(serving.carbohydrate),
        };
      }),
    };
  });

// Alias expected by the FoodSearchModal component
export const getFood = getFoodDetail;
