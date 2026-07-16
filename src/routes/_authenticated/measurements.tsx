import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePrefs } from "@/hooks/use-prefs";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ymd } from "@/lib/dates";

export const Route = createFileRoute("/_authenticated/measurements")({
  component: MeasurementsPage,
});

interface Measurement {
  id: string;
  date: string;
  weight: number | null;
  waist: number | null;
  hip: number | null;
  neck: number | null;
  updated_role: "coach" | "trainee" | null;
}

function MeasurementsPage() {
  const { user, role } = useAuth();
  const { t } = usePrefs();
  const [rows, setRows] = useState<Measurement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const { data } = await supabase.from("body_measurements").select("*").order("date", { ascending: false });
      if (cancel) return;
      setRows((data as Measurement[]) ?? []);
      setLoading(false);
    })();
    const channel = supabase
      .channel("bm")
      .on("postgres_changes", { event: "*", schema: "public", table: "body_measurements" }, (p) => {
        const row: any = p.new ?? p.old;
        setRows((prev) => {
          if (p.eventType === "DELETE") return prev.filter((r) => r.id !== row.id);
          const i = prev.findIndex((r) => r.id === row.id);
          if (i >= 0) { const copy = [...prev]; copy[i] = row; return copy; }
          return [row, ...prev].sort((a, b) => b.date.localeCompare(a.date));
        });
      })
      .subscribe();
    return () => { cancel = true; supabase.removeChannel(channel); };
  }, []);

  async function addRow() {
    const today = ymd(new Date());
    const { error } = await supabase.from("body_measurements").insert({
      date: today, updated_by: user!.id, updated_role: role,
    });
    if (error && !error.message.includes("duplicate")) toast.error(error.message);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("body_measurements")}</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{t("weekly_realtime")}</p>
        </div>
        <button onClick={addRow} className="inline-flex items-center gap-1 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-xs font-medium hover:opacity-90">
          <Plus className="h-3.5 w-3.5" /> {t("add_today")}
        </button>
      </div>

      {loading ? (
        <div className="text-center py-10 text-sm text-muted-foreground">{t("loading")}</div>
      ) : rows.length === 0 ? (
        <div className="card-soft p-10 text-center text-sm text-muted-foreground">
          {t("no_measurements")}
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => <MeasurementCard key={r.id} row={r} userId={user!.id} role={role!} />)}
        </div>
      )}
    </div>
  );
}

function MeasurementCard({ row, userId, role }: { row: Measurement; userId: string; role: "coach" | "trainee" }) {
  const { t } = usePrefs();
  const [draft, setDraft] = useState(row);
  useEffect(() => setDraft(row), [row.id, row.weight, row.waist, row.hip, row.neck, row.date]);

  async function save(patch: Partial<Measurement>) {
    const { error } = await supabase
      .from("body_measurements")
      .update({ ...patch, updated_by: userId, updated_role: role })
      .eq("id", row.id);
    if (error) toast.error(error.message);
  }
  async function del() {
    if (!confirm(t("delete_entry"))) return;
    await supabase.from("body_measurements").delete().eq("id", row.id);
  }

  const fields: Array<{ k: "weight" | "waist" | "hip" | "neck"; label: string; unit: string }> = [
    { k: "weight", label: t("weight"), unit: "kg" },
    { k: "waist", label: t("waist"), unit: "cm" },
    { k: "hip", label: t("hip"), unit: "cm" },
    { k: "neck", label: t("neck"), unit: "cm" },
  ];

  return (
    <div className="card-soft p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            onBlur={(e) => save({ date: e.target.value })}
            className="rounded-lg border border-input bg-background px-2 py-1 text-sm font-medium"
          />
          {row.updated_role && (
            <span className={`text-[10px] rounded-full px-2 py-0.5 ${row.updated_role === "coach" ? "chip-coach" : "chip-trainee"}`}>
              {t("by")} {row.updated_role === "coach" ? t("coach") : t("trainee")}
            </span>
          )}
        </div>
        <button onClick={del} className="rounded-full p-1.5 text-destructive hover:bg-destructive/10"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {fields.map((f) => (
          <label key={f.k} className="block">
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{f.label}</div>
            <div className="relative">
              <input
                type="number" step="0.1"
                value={draft[f.k] ?? ""}
                onChange={(e) => setDraft({ ...draft, [f.k]: e.target.value === "" ? null : Number(e.target.value) })}
                onBlur={() => save({ [f.k]: draft[f.k] } as any)}
                className="mt-0.5 w-full rounded-lg border border-input bg-background px-2 py-1.5 pr-7 text-sm"
                placeholder="—"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">{f.unit}</span>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}
