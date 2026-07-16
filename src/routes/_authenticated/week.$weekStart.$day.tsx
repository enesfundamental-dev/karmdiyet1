import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePrefs, dayNames, formatDateLongLocalized } from "@/hooks/use-prefs";
import { MEAL_ORDER, addDays, parseYmd, startOfWeek, ymd, type MealType } from "@/lib/dates";
import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus, Trash2, Save, MessageCircle, Send, Pencil, X, Check } from "lucide-react";
import { toast } from "sonner";
import { FoodSearchModal, type SelectedFood } from "@/components/food-search-modal";

export const Route = createFileRoute("/_authenticated/week/$weekStart/$day")({
  component: DayPage,
});

interface WeekFood {
  id: string;
  week_start: string;
  day_of_week: number;
  meal_type: MealType;
  position: number;
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  amount: number;
  unit: string;
}
interface Completion { week_food_id: string; completed: boolean }
interface Comment { id: string; week_food_id: string; author_id: string; author_role: "coach" | "trainee"; body: string; created_at: string }
interface DayNote { id: string; author_id: string; author_role: "coach" | "trainee"; body: string }

function DayPage() {
  const { weekStart, day } = Route.useParams();
  const dayIdx = Number(day);
  const navigate = useNavigate();
  const { user, isCoach, role } = useAuth();
  const { t, lang } = usePrefs();
  const DAY_NAMES = dayNames(lang);
  const DAY_NAMES_LONG = dayNames(lang, true);
  const MEAL_LABELS_LOCAL: Record<MealType, string> = {
    breakfast: t("meal_breakfast"),
    snack1: t("meal_snack"),
    lunch: t("meal_lunch"),
    snack2: t("meal_snack"),
    dinner: t("meal_dinner"),
  };

  const [foods, setFoods] = useState<WeekFood[]>([]);
  const [completions, setCompletions] = useState<Record<string, boolean>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [notes, setNotes] = useState<DayNote[]>([]);
  const [loading, setLoading] = useState(true);

  const weekDate = useMemo(() => parseYmd(weekStart), [weekStart]);
  const currentDate = useMemo(() => addDays(weekDate, dayIdx), [weekDate, dayIdx]);

  // Ensure week + load data
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await supabase.rpc("ensure_week", { _week_start: weekStart });
      const [{ data: wf }, { data: comps }, { data: cmts }, { data: ns }] = await Promise.all([
        supabase.from("week_foods").select("*").eq("week_start", weekStart).order("day_of_week").order("meal_type").order("position"),
        supabase.from("food_completions").select("week_food_id, completed"),
        supabase.from("food_comments").select("*").order("created_at"),
        supabase.from("day_notes").select("*").eq("week_start", weekStart).eq("day_of_week", dayIdx),
      ]);
      if (cancelled) return;
      setFoods((wf as WeekFood[]) ?? []);
      const cmap: Record<string, boolean> = {};
      (comps ?? []).forEach((c: any) => { cmap[c.week_food_id] = c.completed; });
      setCompletions(cmap);
      const grouped: Record<string, Comment[]> = {};
      (cmts as Comment[] ?? []).forEach((c) => { (grouped[c.week_food_id] ||= []).push(c); });
      setComments(grouped);
      setNotes((ns as DayNote[]) ?? []);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [weekStart, dayIdx]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel(`day-${weekStart}-${dayIdx}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "week_foods", filter: `week_start=eq.${weekStart}` }, (p) => {
        setFoods((prev) => applyChange(prev, p));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "food_completions" }, (p) => {
        setCompletions((prev) => {
          const next = { ...prev };
          const row: any = p.new ?? p.old;
          if (p.eventType === "DELETE") delete next[row.week_food_id];
          else next[row.week_food_id] = row.completed;
          return next;
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "food_comments" }, (p) => {
        setComments((prev) => {
          const next: Record<string, Comment[]> = { ...prev };
          const row: any = p.new ?? p.old;
          const fid = row.week_food_id;
          const list = [...(next[fid] ?? [])];
          if (p.eventType === "INSERT") list.push(row);
          else if (p.eventType === "UPDATE") {
            const i = list.findIndex((c) => c.id === row.id);
            if (i >= 0) list[i] = row; else list.push(row);
          } else if (p.eventType === "DELETE") {
            const i = list.findIndex((c) => c.id === row.id);
            if (i >= 0) list.splice(i, 1);
          }
          next[fid] = list.sort((a, b) => a.created_at.localeCompare(b.created_at));
          return next;
        });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "day_notes", filter: `week_start=eq.${weekStart}` }, (p) => {
        const row: any = p.new ?? p.old;
        if (row.day_of_week !== dayIdx) return;
        setNotes((prev) => {
          if (p.eventType === "DELETE") return prev.filter((n) => n.id !== row.id);
          const i = prev.findIndex((n) => n.id === row.id);
          if (i >= 0) { const copy = [...prev]; copy[i] = row; return copy; }
          return [...prev, row];
        });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [weekStart, dayIdx]);

  function applyChange<T extends { id: string }>(prev: T[], p: any): T[] {
    const row: any = p.new ?? p.old;
    if (p.eventType === "INSERT") return [...prev, row];
    if (p.eventType === "DELETE") return prev.filter((x) => x.id !== row.id);
    const i = prev.findIndex((x) => x.id === row.id);
    if (i < 0) return [...prev, row];
    const copy = [...prev]; copy[i] = row; return copy;
  }

  const dayFoods = useMemo(() => foods.filter((f) => f.day_of_week === dayIdx), [foods, dayIdx]);
  const totals = useMemo(() => {
    const all = dayFoods.reduce((a, f) => ({ c: a.c + Number(f.calories), p: a.p + Number(f.protein), fa: a.fa + Number(f.fat), ca: a.ca + Number(f.carbs) }), { c: 0, p: 0, fa: 0, ca: 0 });
    const done = dayFoods.filter((f) => completions[f.id]).reduce((a, f) => ({ c: a.c + Number(f.calories), p: a.p + Number(f.protein), fa: a.fa + Number(f.fat), ca: a.ca + Number(f.carbs) }), { c: 0, p: 0, fa: 0, ca: 0 });
    return { all, done };
  }, [dayFoods, completions]);

  function goDay(i: number) {
    navigate({ to: "/week/$weekStart/$day", params: { weekStart, day: String(i) } });
  }
  function goWeek(deltaWeeks: number) {
    const newWeek = ymd(addDays(weekDate, deltaWeeks * 7));
    navigate({ to: "/week/$weekStart/$day", params: { weekStart: newWeek, day: String(dayIdx) } });
  }
  function goThisWeek() {
    navigate({ to: "/week/$weekStart/$day", params: { weekStart: ymd(startOfWeek()), day: String(dayIdx) } });
  }

  async function saveAsTemplate() {
    const { error } = await supabase.rpc("save_week_as_template", { _week_start: weekStart });
    if (error) toast.error(error.message); else toast.success(t("saved_as_template"));
  }

  return (
    <div className="space-y-5">
      {/* Week nav */}
      <div className="card-soft p-3 flex items-center justify-between gap-2">
        <button onClick={() => goWeek(-1)} className="rounded-full p-2 hover:bg-accent" aria-label={t("prev_week")}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button onClick={goThisWeek} className="text-sm font-medium hover:underline">
          {t("week_of")} {weekDate.toLocaleDateString(lang === "tr" ? "tr-TR" : undefined, { month: "short", day: "numeric" })}
        </button>
        <button onClick={() => goWeek(1)} className="rounded-full p-2 hover:bg-accent" aria-label={t("next_week")}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Day tabs */}
      <div className="grid grid-cols-7 gap-1.5">
        {DAY_NAMES.map((d, i) => (
          <button
            key={d}
            onClick={() => goDay(i)}
            className={`rounded-xl py-2 text-xs font-medium transition ${i === dayIdx ? "bg-primary text-primary-foreground shadow-soft" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
          >
            {d}
          </button>
        ))}
      </div>

      <div className="text-sm text-muted-foreground">{formatDateLongLocalized(currentDate, lang)}</div>

      {/* Totals */}
      <div className="card-soft p-4 grid grid-cols-4 gap-3 text-center">
        {[
          { label: t("cal"), v: totals.done.c, tt: totals.all.c },
          { label: t("protein"), v: totals.done.p, tt: totals.all.p },
          { label: t("fat"), v: totals.done.fa, tt: totals.all.fa },
          { label: t("carbs"), v: totals.done.ca, tt: totals.all.ca },
        ].map((m) => (
          <div key={m.label}>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{m.label}</div>
            <div className="text-base font-semibold mt-0.5"><span className="text-primary">{round(m.v)}</span><span className="text-muted-foreground"> / {round(m.tt)}</span></div>
          </div>
        ))}
      </div>

      {isCoach && (
        <div className="flex justify-end">
          <button onClick={saveAsTemplate} className="inline-flex items-center gap-1.5 rounded-full bg-coach text-coach-foreground px-3 py-1.5 text-xs font-medium hover:opacity-90">
            <Save className="h-3.5 w-3.5" /> {t("save_as_template")}
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-center text-muted-foreground py-10 text-sm">{t("loading")}</div>
      ) : (
        <div className="space-y-4">
          {MEAL_ORDER.map((mt, idx) => (
            <MealSection
              key={`${mt}-${idx}`}
              mealType={mt}
              sectionKey={`${mt}-${idx}`}
              foods={dayFoods.filter((f) => f.meal_type === mt)}
              completions={completions}
              comments={comments}
              weekStart={weekStart}
              dayIdx={dayIdx}
              isCoach={isCoach}
              userId={user!.id}
              role={role!}
            />
          ))}
        </div>
      )}

      {/* Daily notes */}
      <DailyNotesPanel weekStart={weekStart} dayIdx={dayIdx} notes={notes} userId={user!.id} role={role!} />

      {/* Bottom day nav */}
      <div className="grid grid-cols-7 gap-1.5 pt-2">
        {DAY_NAMES_LONG.map((d, i) => (
          <button
            key={d}
            onClick={() => goDay(i)}
            className={`rounded-xl py-2 text-[11px] font-medium transition ${i === dayIdx ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
          >
            {d.slice(0, 3)}
          </button>
        ))}
      </div>
    </div>
  );
}

function round(n: number) { return Math.round(n * 10) / 10; }

function MealSection({
  mealType, sectionKey, foods, completions, comments, weekStart, dayIdx, isCoach, userId, role,
}: {
  mealType: MealType; sectionKey: string; foods: WeekFood[]; completions: Record<string, boolean>;
  comments: Record<string, Comment[]>; weekStart: string; dayIdx: number; isCoach: boolean; userId: string; role: "coach" | "trainee";
}) {
  const { t } = usePrefs();
  const [searchOpen, setSearchOpen] = useState(false);
  const label = mealType === "breakfast" ? t("meal_breakfast")
    : mealType === "lunch" ? t("meal_lunch")
    : mealType === "dinner" ? t("meal_dinner")
    : t("meal_snack");

  async function addFromSearch(sel: SelectedFood) {
    const nextPos = foods.length;
    const { error } = await supabase.from("week_foods").insert({
      week_start: weekStart, day_of_week: dayIdx, meal_type: mealType, position: nextPos,
      name: sel.name, calories: sel.calories, protein: sel.protein, fat: sel.fat, carbs: sel.carbs,
      amount: sel.amount, unit: sel.unit,
    });
    if (error) { toast.error(error.message); throw error; }
    toast.success(t("saved"));
  }

  return (
    <section className="card-soft overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b border-border bg-secondary/40">
        <h3 className="text-sm font-semibold">{label}</h3>
        {isCoach && (
          <button onClick={() => setSearchOpen(true)} className="inline-flex items-center gap-1 rounded-full bg-coach-soft text-coach-foreground px-2.5 py-1 text-xs font-medium hover:opacity-80">
            <Plus className="h-3 w-3" /> {t("add")}
          </button>
        )}
      </header>

      <FoodSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} onSave={addFromSearch} />


      {foods.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-muted-foreground">{t("no_items")}</div>
      ) : (
        <ul className="divide-y divide-border">
          {foods.map((f) => (
            <FoodRow
              key={f.id}
              food={f}
              completed={!!completions[f.id]}
              comments={comments[f.id] ?? []}
              isCoach={isCoach}
              userId={userId}
              role={role}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function FoodRow({ food, completed, comments, isCoach, userId, role }: {
  food: WeekFood; completed: boolean; comments: Comment[]; isCoach: boolean; userId: string; role: "coach" | "trainee";
}) {
  const { t } = usePrefs();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(food);
  const [open, setOpen] = useState(false);
  const [newComment, setNewComment] = useState("");

  async function toggle() {
    if (role !== "trainee") return;
    const { error } = await supabase.from("food_completions").upsert(
      { week_food_id: food.id, completed: !completed, completed_by: userId },
      { onConflict: "week_food_id" }
    );
    if (error) toast.error(error.message);
  }

  async function saveEdit() {
    const { error } = await supabase.from("week_foods").update({
      name: draft.name, calories: Number(draft.calories), protein: Number(draft.protein),
      fat: Number(draft.fat), carbs: Number(draft.carbs),
      amount: Number(draft.amount), unit: draft.unit,
    }).eq("id", food.id);
    if (error) toast.error(error.message);
    else { setEditing(false); toast.success(t("saved")); }
  }

  async function del() {
    if (!confirm(t("delete_confirm"))) return;
    const { error } = await supabase.from("week_foods").delete().eq("id", food.id);
    if (error) toast.error(error.message);
  }

  async function postComment() {
    const body = newComment.trim();
    if (!body) return;
    const { error } = await supabase.from("food_comments").insert({
      week_food_id: food.id, author_id: userId, author_role: role, body,
    });
    if (error) toast.error(error.message);
    else setNewComment("");
  }

  async function deleteComment(id: string) {
    await supabase.from("food_comments").delete().eq("id", id);
  }

  return (
    <li className="px-4 py-3">
      <div className="flex items-start gap-3">
        <button
          onClick={toggle}
          disabled={role !== "trainee"}
          className={`mt-0.5 h-6 w-6 shrink-0 rounded-lg border-2 transition flex items-center justify-center ${
            completed ? "bg-trainee border-trainee text-trainee-foreground" : "border-border bg-background hover:border-trainee/50"
          } ${role !== "trainee" ? "cursor-not-allowed opacity-70" : ""}`}
          aria-label="Toggle completed"
        >
          {completed && <Check className="h-4 w-4" strokeWidth={3} />}
        </button>

        <div className="flex-1 min-w-0">
          {editing ? (
            <div className="space-y-2">
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm" />
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Miktar</div>
                  <input type="number" step="0.1" value={String(draft.amount)}
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value as any })}
                    className="w-full rounded-lg border border-input bg-background px-2 py-1 text-sm" />
                </div>
                <div>
                  <div className="text-[10px] uppercase text-muted-foreground">Birim</div>
                  <input value={draft.unit}
                    onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                    className="w-full rounded-lg border border-input bg-background px-2 py-1 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(["calories", "protein", "fat", "carbs"] as const).map((k) => (
                  <div key={k}>
                    <div className="text-[10px] uppercase text-muted-foreground">{k.slice(0,3)}</div>
                    <input type="number" step="0.1" value={String(draft[k])}
                      onChange={(e) => setDraft({ ...draft, [k]: e.target.value as any })}
                      className="w-full rounded-lg border border-input bg-background px-2 py-1 text-sm" />
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={saveEdit} className="rounded-full bg-coach text-coach-foreground px-3 py-1 text-xs font-medium">{t("save")}</button>
                <button onClick={() => { setDraft(food); setEditing(false); }} className="rounded-full border border-input px-3 py-1 text-xs">{t("cancel")}</button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className={`text-sm font-medium truncate ${completed ? "line-through text-muted-foreground" : ""}`}>{food.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span>P {round(food.protein)}g</span>
                    <span>·</span>
                    <span>Y {round(food.fat)}g</span>
                    <span>·</span>
                    <span>K {round(food.carbs)}g</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="inline-flex items-baseline gap-1 rounded-full bg-secondary px-2.5 py-1">
                    <span className="text-sm font-semibold text-foreground">{round(food.amount)}</span>
                    <span className="text-[11px] text-muted-foreground">{food.unit}</span>
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-primary">{round(food.calories)} kcal</div>
                </div>
              </div>
            </>
          )}

          <div className="mt-2 flex items-center gap-1.5">
            <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
              <MessageCircle className="h-3 w-3" />
              {comments.length > 0 ? `${comments.length} ${comments.length > 1 ? t("notes_plural") : t("notes")}` : t("add_note")}
            </button>
            {isCoach && !editing && (
              <>
                <button onClick={() => setEditing(true)} className="ml-auto rounded-full p-1.5 hover:bg-accent" aria-label="Edit"><Pencil className="h-3 w-3" /></button>
                <button onClick={del} className="rounded-full p-1.5 hover:bg-destructive/10 text-destructive" aria-label="Delete"><Trash2 className="h-3 w-3" /></button>
              </>
            )}
          </div>

          {open && (
            <div className="mt-2 space-y-1.5 animate-in fade-in slide-in-from-top-1">
              {comments.map((c) => (
                <div key={c.id} className={`rounded-xl px-3 py-1.5 text-xs flex items-start gap-2 ${c.author_role === "coach" ? "chip-coach" : "chip-trainee"}`}>
                  <span className="flex-1 break-words">{c.body}</span>
                  {c.author_id === userId && (
                    <button onClick={() => deleteComment(c.id)} className="opacity-60 hover:opacity-100"><X className="h-3 w-3" /></button>
                  )}
                </div>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); postComment(); }} className="flex gap-1.5">
                <input
                  value={newComment} onChange={(e) => setNewComment(e.target.value)}
                  placeholder={t("add_comment")}
                  className="flex-1 rounded-full border border-input bg-background px-3 py-1.5 text-xs"
                />
                <button type="submit" className={`rounded-full px-3 py-1.5 text-xs font-medium text-white ${role === "coach" ? "bg-coach" : "bg-trainee"}`}>
                  <Send className="h-3 w-3" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function DailyNotesPanel({ weekStart, dayIdx, notes, userId, role }: {
  weekStart: string; dayIdx: number; notes: DayNote[]; userId: string; role: "coach" | "trainee";
}) {
  const { t } = usePrefs();
  const mine = notes.find((n) => n.author_id === userId);
  const other = notes.find((n) => n.author_id !== userId);
  const [draft, setDraft] = useState(mine?.body ?? "");
  const [savedAt, setSavedAt] = useState<number>(0);

  useEffect(() => { setDraft(mine?.body ?? ""); }, [mine?.id, mine?.body]);

  async function save() {
    const payload = { week_start: weekStart, day_of_week: dayIdx, author_id: userId, author_role: role, body: draft };
    const { error } = await supabase.from("day_notes").upsert(payload, { onConflict: "week_start,day_of_week,author_id" });
    if (error) toast.error(error.message); else setSavedAt(Date.now());
  }

  return (
    <section className="card-soft p-4 space-y-3">
      <h3 className="text-sm font-semibold">{t("daily_notes")}</h3>

      {other && (
        <div className={`rounded-xl p-3 text-sm ${other.author_role === "coach" ? "chip-coach" : "chip-trainee"}`}>
          <div className="text-[10px] uppercase tracking-wide mb-1 opacity-70">
            {other.author_role === "coach" ? t("coach") : t("trainee")}
          </div>
          <div className="whitespace-pre-wrap">{other.body || <span className="opacity-60">—</span>}</div>
        </div>
      )}

      <div>
        <div className="text-[10px] uppercase tracking-wide mb-1 text-muted-foreground">{t("your_notes")}</div>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          rows={5}
          placeholder={t("how_was_today")}
          className={`w-full rounded-xl border-2 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring resize-none ${role === "coach" ? "border-coach/40 bg-coach-soft/40" : "border-trainee/40 bg-trainee-soft/40"}`}
        />
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground">{savedAt ? t("saved") : t("autosave_blur")}</span>
          <button onClick={save} className={`rounded-full px-3 py-1 text-xs font-medium text-white ${role === "coach" ? "bg-coach" : "bg-trainee"}`}>{t("save")}</button>
        </div>
      </div>
    </section>
  );
}
