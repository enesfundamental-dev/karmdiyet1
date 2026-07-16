import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Search, X, Loader2, ChevronLeft } from "lucide-react";
import {
  searchFoods,
  getFood,
  type DkFood,
  type DkServing,
  type DkSearchResult,
} from "@/lib/diyetkolik.functions";
import { usePrefs } from "@/hooks/use-prefs";
import { toast } from "sonner";

export interface SelectedFood {
  name: string;
  amount: number;
  unit: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSave: (food: SelectedFood) => Promise<void> | void;
}

export function FoodSearchModal({ open, onClose, onSave }: Props) {
  const { t } = usePrefs();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DkSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedFood, setSelectedFood] = useState<DkFood | null>(null);
  const [loadingFood, setLoadingFood] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const searchFn = useServerFn(searchFoods);
  const getFn = useServerFn(getFood);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      setQuery("");
      setResults([]);
      setSelectedFood(null);
    }
  }, [open]);

  // Debounced live search
  useEffect(() => {
    if (!open || selectedFood) return;
    const q = query.trim();
    if (q.length === 0) { setResults([]); return; }
    setSearching(true);
    const handle = setTimeout(async () => {
      try {
        const data = await searchFn({ data: { q } });
        if (Array.isArray(data)) setResults(data as any);
        else { setResults([]); toast.error((data as any)?.error ?? "Arama hatası"); }
      } catch (e: any) {
        console.error("FoodSearch error:", e);
        toast.error(`Arama hatası: ${e?.message ?? String(e)}`);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [query, open, selectedFood, searchFn]);

  async function pickFood(id: string) {
    setLoadingFood(true);
    try {
      const food = await getFn({ data: { id } });
      setSelectedFood(food);
    } catch (e: any) {
      toast.error(e?.message ?? "Hata");
    } finally {
      setLoadingFood(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm animate-in fade-in" onClick={onClose}>
      <div
        className="relative w-full sm:max-w-md max-h-[92vh] sm:max-h-[88vh] bg-card rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {!selectedFood ? (
          <SearchView
            query={query}
            setQuery={setQuery}
            results={results}
            searching={searching}
            onPick={pickFood}
            onClose={onClose}
            inputRef={inputRef}
            loadingFood={loadingFood}
            t={t}
          />
        ) : (
          <DetailView
            food={selectedFood}
            onBack={() => setSelectedFood(null)}
            onClose={onClose}
            onSave={onSave}
            t={t}
          />
        )}
      </div>
    </div>
  );
}

function SearchView({
  query, setQuery, results, searching, onPick, onClose, inputRef, loadingFood, t,
}: {
  query: string;
  setQuery: (q: string) => void;
  results: DkSearchResult[];
  searching: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  loadingFood: boolean;
  t: any;
}) {
  return (
    <>
      <div className="flex items-center gap-2 p-4 border-b border-border">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Besin ara…"
            className="w-full rounded-full bg-secondary pl-10 pr-10 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        <button onClick={onClose} className="rounded-full p-2 hover:bg-accent" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loadingFood && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        {!loadingFood && results.length === 0 && query.trim().length > 0 && !searching && (
          <div className="text-center text-xs text-muted-foreground py-10">Sonuç bulunamadı</div>
        )}
        {!loadingFood && query.trim().length === 0 && (
          <div className="text-center text-xs text-muted-foreground py-10">Diyetkolik'te ara…</div>
        )}
        <ul className="divide-y divide-border">
          {results.map((r) => (
            <li key={r.food_id}>
              <button
                onClick={() => onPick(r.food_id)}
                className="w-full text-left px-4 py-3 hover:bg-accent/50 transition"
              >
                <div className="text-sm font-medium">{r.food_name}</div>
                {r.food_description && (
                  <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                    {r.food_description}
                  </div>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function DetailView({
  food, onBack, onClose, onSave, t,
}: { food: DkFood; onBack: () => void; onClose: () => void; onSave: (f: SelectedFood) => any; t: any }) {
  const [servingId, setServingId] = useState<string>(food.servings[0]?.serving_id ?? "");
  const [amount, setAmount] = useState<number>(1);
  const [saving, setSaving] = useState(false);

  const serving = useMemo<DkServing | undefined>(
    () => food.servings.find((s) => s.serving_id === servingId) ?? food.servings[0],
    [food, servingId]
  );

  const macros = useMemo(() => {
    if (!serving) return { c: 0, p: 0, f: 0, ca: 0 };
    // Diyetkolik değerleri serving başına (current_amount gram için) geliyor.
    // amount = kaç serving kullandığı
    return {
      c: serving.calories * amount,
      p: serving.protein * amount,
      f: serving.fat * amount,
      ca: serving.carbohydrate * amount,
    };
  }, [serving, amount]);

  // % of calories
  const totalMacroKcal = macros.p * 4 + macros.ca * 4 + macros.f * 9;
  const pct = (kcal: number) => (totalMacroKcal > 0 ? Math.round((kcal / totalMacroKcal) * 100) : 0);
  const pPct = pct(macros.p * 4);
  const cPct = pct(macros.ca * 4);
  const fPct = pct(macros.f * 9);

  async function handleSave() {
    if (!serving) return;
    setSaving(true);
    try {
      await onSave({
        name: food.food_name,
        amount,
        unit: serving.serving_description,
        calories: round(macros.c),
        protein: round(macros.p),
        fat: round(macros.f),
        carbs: round(macros.ca),
      });
      onClose();
    } catch (e: any) {
      toast.error(e?.message ?? "Hata");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="flex items-center gap-2 p-3 border-b border-border">
        <button onClick={onBack} className="rounded-full p-2 hover:bg-accent"><ChevronLeft className="h-4 w-4" /></button>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold truncate">{food.food_name}</div>
          <div className="text-[11px] text-muted-foreground truncate">
            {amount} × {serving?.serving_description}
          </div>
        </div>
        <button onClick={onClose} className="rounded-full p-2 hover:bg-accent"><X className="h-4 w-4" /></button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Calorie ring */}
        <div className="flex items-center gap-5">
          <CalorieRing calories={macros.c} cPct={cPct} pPct={pPct} fPct={fPct} />
          <div className="flex-1 space-y-2.5">
            <MacroBar label="Karbonhidrat" grams={macros.ca} pct={cPct} color="bg-sky-400" />
            <MacroBar label="Protein" grams={macros.p} pct={pPct} color="bg-pink-400" />
            <MacroBar label="Yağ" grams={macros.f} pct={fPct} color="bg-amber-400" />
          </div>
        </div>

        {/* Amount + Unit */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5">Miktar</div>
            <input
              type="number"
              min="0"
              step="0.1"
              value={amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full rounded-xl border-2 border-input bg-background px-3 py-3 text-lg font-semibold text-center outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5">Birim</div>
            <div className="rounded-xl border-2 border-input bg-background overflow-hidden">
              <div className="max-h-[120px] overflow-y-auto">
                {food.servings.map((s) => (
                  <button
                    key={s.serving_id}
                    onClick={() => setServingId(s.serving_id)}
                    className={`w-full text-left px-3 py-2 text-sm transition ${s.serving_id === servingId ? "bg-primary text-primary-foreground font-medium" : "hover:bg-accent"}`}
                  >
                    {s.serving_description}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 border-t border-border">
        <button
          onClick={handleSave}
          disabled={saving || !serving}
          className="w-full rounded-full bg-coach text-coach-foreground py-3 text-sm font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          KAYDET
        </button>
      </div>
    </>
  );
}

function CalorieRing({ calories, cPct, pPct, fPct }: { calories: number; cPct: number; pPct: number; fPct: number }) {
  const r = 42;
  const C = 2 * Math.PI * r;
  // Stroke segments: carbs, protein, fat
  const cLen = (cPct / 100) * C;
  const pLen = (pPct / 100) * C;
  const fLen = (fPct / 100) * C;
  return (
    <div className="relative shrink-0">
      <svg width="110" height="110" viewBox="0 0 110 110" className="-rotate-90">
        <circle cx="55" cy="55" r={r} fill="none" stroke="hsl(var(--muted) / 0.4)" strokeWidth="10" />
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgb(56,189,248)" strokeWidth="10"
          strokeDasharray={`${cLen} ${C}`} strokeDashoffset={0} />
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgb(244,114,182)" strokeWidth="10"
          strokeDasharray={`${pLen} ${C}`} strokeDashoffset={-cLen} />
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgb(251,191,36)" strokeWidth="10"
          strokeDasharray={`${fLen} ${C}`} strokeDashoffset={-(cLen + pLen)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-xl font-bold leading-none">{Math.round(calories)}</div>
        <div className="text-[10px] text-muted-foreground mt-0.5">kcal</div>
      </div>
    </div>
  );
}

function MacroBar({ label, grams, pct, color }: { label: string; grams: number; pct: number; color: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-[11px] mb-1">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium">{round(grams)}g · {pct}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-muted/50 overflow-hidden">
        <div className={`h-full ${color} transition-all`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

function round(n: number) { return Math.round(n * 10) / 10; }
