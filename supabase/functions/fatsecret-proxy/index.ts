// Follow this setup guide to integrate the Deno language server with your editor:
// https://deno.land/manual/getting_started/setup_your_environment

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const FATSECRET_CLIENT_ID = "65f929828e554a18a297f4b9351d493c";
const FATSECRET_CLIENT_SECRET = "3943b92f54ae4644aa7989370c9fc44f";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Token cache
let cachedToken: { token: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.token;
  }

  const basic = btoa(`${FATSECRET_CLIENT_ID}:${FATSECRET_CLIENT_SECRET}`);

  const res = await fetch("https://oauth.fatsecret.com/connect/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Authorization": `Basic ${basic}`,
    },
    body: "grant_type=client_credentials",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`FatSecret token failed: ${res.status} ${text}`);
  }

  const data = await res.json();
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return data.access_token;
}

async function fatsecretCall(params: Record<string, string>): Promise<unknown> {
  const token = await getToken();
  const url = new URL("https://platform.fatsecret.com/rest/server.api");
  const callParams = { ...params, region: "TR", language: "tr", format: "json" };
  for (const [k, v] of Object.entries(callParams)) {
    url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`FatSecret API failed: ${res.status} ${text}`);
  }
  return res.json();
}

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { action, q, id } = await req.json();

    if (action === "search") {
      const res = (await fatsecretCall({
        method: "foods.search",
        search_expression: q,
        max_results: "12",
        region: "tr",
        language: "tr",
      })) as any;
      const raw = res?.foods_search?.results?.food ?? [];
      const list = Array.isArray(raw) ? raw : [raw];
      const foods = list.map((f: any) => ({
        food_id: String(f.food_id),
        food_name: String(f.food_name ?? ""),
        brand_name: f.brand_name ? String(f.brand_name) : null,
        food_description: f.food_description ? String(f.food_description) : null,
      }));
      return new Response(JSON.stringify(foods), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "get") {
      const res = (await fatsecretCall({
        method: "food.get.v2",
        food_id: id,
      })) as any;
      const food = res?.food;
      if (!food) throw new Error("Food not found");
      const rawServings = food?.servings?.serving ?? [];
      const sList = Array.isArray(rawServings) ? rawServings : [rawServings];
      const servings = sList.map((s: any) => ({
        serving_id: String(s.serving_id),
        serving_description: String(s.serving_description ?? "Porsiyon"),
        metric_serving_amount: s.metric_serving_amount ? Number(s.metric_serving_amount) : undefined,
        metric_serving_unit: s.metric_serving_unit ? String(s.metric_serving_unit) : undefined,
        calories: Number(s.calories ?? 0),
        carbohydrate: Number(s.carbohydrate ?? 0),
        protein: Number(s.protein ?? 0),
        fat: Number(s.fat ?? 0),
      }));
      return new Response(
        JSON.stringify({
          food_id: String(food.food_id),
          food_name: String(food.food_name ?? ""),
          brand_name: food.brand_name ? String(food.brand_name) : null,
          servings,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Edge Function Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
