import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePrefs, dayNames } from "@/hooks/use-prefs";
import { MEAL_ORDER, addDays, startOfWeek, ymd, type MealType } from "@/lib/dates";
import { Plus, Trash2, Check, Copy } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/planner")({
  component: PlannerPage,
});

interface DraftFood {
  id: string; // client-only
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

type Drafts = Record<MealType, DraftFood[]>;

function emptyDrafts(): Drafts {
  return MEAL_ORDER.reduce((acc, m) => { acc[m] = []; return acc; }, {} as Drafts);
}

function uid() { return Math.random().toString(36).slice(2, 10); }

function PlannerPage() {
  const { isCoach } = useAuth();
  const { t, lang } = usePrefs();

  if (!isCoach) return <Navigate to="/" />;

  const thisWeek = useMemo(() => startOfWeek(), []);
  const weekOptions = useMemo(
    () => Array.from({ length: 6 }, (_, i) => addDays(thisWeek, i * 7)),
    [thisWeek],
  );

  const [selectedWeeks, setSelectedWeeks] = useState<Set<string>>(new Set([ymd(thisWeek)]));
  const [selectedDays, setSelectedDays] = useState<Set<number>>(new Set([0, 1, 2, 3, 4, 5, 6]));
  const [mode, setMode] = useState<"replace" | "add">("add");
  const [drafts, setDrafts] = useState<Drafts>(emptyDrafts());
  const [busy, setBusy] = useState(false);

  const dNames = dayNames(lang);

  function toggleWeek(ws: string) {
    setSelectedWeeks((prev) => {
      const n = new Set(prev);
      n.has(ws) ? n.delete(ws) : n.add(ws);
      return n;
    });
  }
  function toggleDay(i: number) {
    setSelectedDays((prev) => {
      const n = new Set(prev);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });
  }

  function addFood(meal: MealType) {
    setDrafts((d) => ({
      ...d,
      [meal]: [...d[meal], { id: uid(), name: "", calories: 0, protein: 0, fat: 0, carbs: 0 }],
    }));
  }
  function updateFood(meal: MealType, id: string, patch: Partial<DraftFood>) {
    setDrafts((d) => ({
      ...d,
      [meal]: d[meal].map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }
  function removeFood(meal: MealType, id: string) {
    setDrafts((d) => ({ ...d, [meal]: d[meal].filter((f) => f.id !== id) }));
  }

  const totalDrafts = MEAL_ORDER.reduce((s, m) => s + drafts[m].length, 0);

  async function apply() {
    if (selectedWeeks.size === 0 || selectedDays.size === 0) {
      toast.error(t("no_target"));
      return;
    }
    if (totalDrafts === 0) {
      toast.error(t("no_foods"));
      return;
    }
    setBusy(true);
    try {
      const days = Array.from(selectedDays);
      let inserted = 0;
      for (const ws of selectedWeeks) {
        await supabase.rpc("ensure_week", { _week_start: ws });
        if (mode === "replace") {
          // Only delete the meals we're providing
          const mealsWithItems = MEAL_ORDER.filter((m) => drafts[m].length > 0);
          if (mealsWithItems.length > 0) {
            await supabase
              .from("week_foods")
              .delete()
              .eq("week_start", ws)
              .in("day_of_week", days)
              .in("meal_type", mealsWithItems);
          }
        }
        // Compute base positions per (day, meal) when adding
        const rows: Array<any> = [];
        for (const day of days) {
          for (const meal of MEAL_ORDER) {
            const items = drafts[meal].filter((f) => f.name.trim().length > 0);
            if (items.length === 0) continue;
            let base = 0;
            if (mode === "add") {
              const { count } = await supabase
                .from("week_foods")
                .select("id", { count: "exact", head: true })
                .eq("week_start", ws)
                .eq("day_of_week", day)
                .eq("meal_type", meal);
              base = count ?? 0;
            }
            items.forEach((f, i) => {
              rows.push({
                week_start: ws,
                day_of_week: day,
                meal_type: meal,
                position: base + i,
                name: f.name.trim(),
                calories: Number(f.calories) || 0,
                protein: Number(f.protein) || 0,
                fat: Number(f.fat) || 0,
                carbs: Number(f.carbs) || 0,
              });
            });
          }
        }
        if (rows.length > 0) {
          const { error } = await supabase.from("week_foods").insert(rows);
          if (error) throw error;
          inserted += rows.length;
        }
      }
      toast.success(`${inserted} ${t("applied_count")}`);
      setDrafts(emptyDrafts());
    } catch (e: any) {
      toast.error(e.message ?? "Error");
    } finally {
      setBusy(false);
    }
  }

  const mealLabel = (m: MealType): string => {
    if (m === "breakfast") return t("meal_breakfast");
    if (m === "lunch") return t("meal_lunch");
    if (m === "dinner") return t("meal_dinner");
    return t("meal_snack");
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{t("planner_title")}</h1>
        <p className="text-xs text-muted-foreground mt-0.5">{t("planner_desc")}</p>
      </div>

      {/* Weeks */}
      <section className="card-soft p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t("select_weeks")}</h3>
          <div className="flex gap-1">
            <button onClick={() => setSelectedWeeks(new Set(weekOptions.map(ymd)))} className="text-[11px] text-muted-foreground hover:text-foreground">{t("select_all")}</button>
            <span className="text-muted-foreground/40">·</span>
            <button onClick={() => setSelectedWeeks(new Set())} className="text-[11px] text-muted-foreground hover:text-foreground">{t("clear")}</button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {weekOptions.map((w, idx) => {
            const ws = ymd(w);
            const on = selectedWeeks.has(ws);
            const label = idx === 0 ? t("this_week") : `+${idx} ${t("weeks_ahead")}`;
            const sub = w.toLocaleDateString(lang === "tr" ? "tr-TR" : undefined, { month: "short", day: "numeric" });
            return (
              <button
                key={ws}
                onClick={() => toggleWeek(ws)}
                className={`rounded-xl px-3 py-2 text-left text-xs border transition flex items-center justify-between ${
                  on ? "bg-coach text-coach-foreground border-coach" : "bg-card border-border hover:border-coach/40"
                }`}
              >
                <div>
                  <div className="font-medium">{label}</div>
                  <div className={`text-[10px] ${on ? "opacity-80" : "text-muted-foreground"}`}>{sub}</div>
                </div>
                {on && <Check className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Days */}
      <section className="card-soft p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t("select_days")}</h3>
          <div className="flex gap-1">
            <button onClick={() => setSelectedDays(new Set([0,1,2,3,4,5,6]))} className="text-[11px] text-muted-foreground hover:text-foreground">{t("select_all")}</button>
            <span className="text-muted-foreground/40">·</span>
            <button onClick={() => setSelectedDays(new Set())} className="text-[11px] text-muted-foreground hover:text-foreground">{t("clear")}</button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {dNames.map((d, i) => {
            const on = selectedDays.has(i);
            return (
              <button
                key={i}
                onClick={() => toggleDay(i)}
                className={`rounded-xl py-2 text-xs font-medium border transition ${
                  on ? "bg-primary text-primary-foreground border-primary shadow-soft" : "bg-card border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {d}
              </button>
            );
          })}
        </div>
      </section>

      {/* Mode */}
      <section className="card-soft p-3 flex gap-1.5">
        {(["add", "replace"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex-1 rounded-xl px-3 py-2 text-xs font-medium transition ${
              mode === m ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent/40"
            }`}
          >
            {m === "add" ? t("add_to_existing") : t("replace_existing")}
          </button>
        ))}
      </section>

      {/* Foods */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold px-1">{t("foods_to_add")}</h3>
        {MEAL_ORDER.map((meal, idx) => (
          <div key={`${meal}-${idx}`} className="card-soft overflow-hidden">
            <header className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-secondary/40">
              <h4 className="text-sm font-semibold">{mealLabel(meal)}</h4>
              <button
                onClick={() => addFood(meal)}
                className="inline-flex items-center gap-1 rounded-full bg-coach-soft text-coach-foreground px-2.5 py-1 text-xs font-medium hover:opacity-80"
              >
                <Plus className="h-3 w-3" /> {t("add_food")}
              </button>
            </header>
            {drafts[meal].length === 0 ? (
              <div className="px-4 py-4 text-center text-xs text-muted-foreground">—</div>
            ) : (
              <ul className="divide-y divide-border">
                {drafts[meal].map((f) => (
                  <li key={f.id} className="px-3 py-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        value={f.name}
                        onChange={(e) => updateFood(meal, f.id, { name: e.target.value })}
                        placeholder={t("name")}
                        className="flex-1 rounded-lg border border-input bg-background px-2 py-1.5 text-sm"
                      />
                      <button
                        onClick={() => removeFood(meal, f.id)}
                        className="rounded-full p-1.5 text-destructive hover:bg-destructive/10"
                        aria-label={t("delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(["calories", "protein", "fat", "carbs"] as const).map((k) => (
                        <label key={k} className="block">
                          <div className="text-[10px] uppercase text-muted-foreground">
                            {k === "calories" ? t("cal") : k === "protein" ? "P" : k === "fat" ? "F" : "C"}
                          </div>
                          <input
                            type="number"
                            step="0.1"
                            value={String(f[k])}
                            onChange={(e) => updateFood(meal, f.id, { [k]: Number(e.target.value) || 0 } as any)}
                            className="w-full rounded-lg border border-input bg-background px-2 py-1 text-sm"
                          />
                        </label>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>

      {/* Sticky apply bar */}
      <div className="fixed bottom-16 inset-x-0 z-20 pointer-events-none">
        <div className="mx-auto max-w-3xl px-4">
          <div className="pointer-events-auto card-soft p-3 flex items-center gap-3 justify-between">
            <div className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{selectedWeeks.size}</span> × <span className="font-medium text-foreground">{selectedDays.size}</span> · <span className="font-medium text-foreground">{totalDrafts}</span>
            </div>
            <button
              onClick={apply}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full bg-coach text-coach-foreground px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Copy className="h-3.5 w-3.5" />
              {busy ? t("applying") : t("apply")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
