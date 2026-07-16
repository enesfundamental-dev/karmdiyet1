import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "tr" | "en";
export type Theme = "light" | "dark";

const TRANSLATIONS: Record<string, { tr: string; en: string }> = {
  app_name: { tr: "Beslenme Takibi", en: "Diet Tracker" },
  app_tagline: { tr: "Birlikte koçluk, anlık senkron.", en: "Shared coaching, in realtime." },
  coach: { tr: "Koç", en: "Coach" },
  trainee: { tr: "Sporcu", en: "Trainee" },
  signin: { tr: "Giriş yap", en: "Sign in" },
  signup: { tr: "Hesap oluştur", en: "Create account" },
  email: { tr: "E-posta", en: "Email" },
  password: { tr: "Şifre", en: "Password" },
  first_time: { tr: "İlk kez mi? ", en: "First time? " },
  already_have: { tr: "Hesabın var mı? ", en: "Already have an account? " },
  welcome_back: { tr: "Tekrar hoş geldin", en: "Welcome back" },
  account_created: { tr: "Hesap oluşturuldu", en: "Account created" },
  auth_failed: { tr: "Giriş başarısız", en: "Authentication failed" },
  invited_only: { tr: "Yalnızca davetli e-postalar kayıt olabilir. Roller otomatik atanır.", en: "Only invited emails can register. Roles are assigned automatically." },
  signout: { tr: "Çıkış", en: "Sign out" },
  loading: { tr: "Yükleniyor…", en: "Loading…" },

  nav_diet: { tr: "Beslenme", en: "Diet" },
  nav_planner: { tr: "Planlayıcı", en: "Planner" },
  nav_measurements: { tr: "Ölçümler", en: "Measurements" },

  week_of: { tr: "Hafta", en: "Week of" },
  prev_week: { tr: "Önceki hafta", en: "Previous week" },
  next_week: { tr: "Sonraki hafta", en: "Next week" },
  save_as_template: { tr: "Haftayı şablon olarak kaydet", en: "Save week as template" },
  saved: { tr: "Kaydedildi", en: "Saved" },
  saved_as_template: { tr: "Şablon olarak kaydedildi", en: "Saved as template" },

  meal_breakfast: { tr: "Kahvaltı", en: "Breakfast" },
  meal_snack: { tr: "Ara öğün", en: "Snack" },
  meal_lunch: { tr: "Öğle", en: "Lunch" },
  meal_dinner: { tr: "Akşam", en: "Dinner" },

  add: { tr: "Ekle", en: "Add" },
  no_items: { tr: "Öğe yok", en: "No items" },
  new_food: { tr: "Yeni besin", en: "New food" },
  save: { tr: "Kaydet", en: "Save" },
  cancel: { tr: "İptal", en: "Cancel" },
  edit: { tr: "Düzenle", en: "Edit" },
  delete: { tr: "Sil", en: "Delete" },
  delete_confirm: { tr: "Bu besin silinsin mi?", en: "Delete this food?" },

  cal: { tr: "Kal", en: "Cal" },
  protein: { tr: "Protein", en: "Protein" },
  fat: { tr: "Yağ", en: "Fat" },
  carbs: { tr: "Karb", en: "Carbs" },

  notes: { tr: "not", en: "note" },
  notes_plural: { tr: "not", en: "notes" },
  add_note: { tr: "Not ekle", en: "Add note" },
  add_comment: { tr: "Yorum ekle…", en: "Add a comment…" },
  daily_notes: { tr: "Günün notları", en: "Daily notes" },
  your_notes: { tr: "Senin notların", en: "Your notes" },
  how_was_today: { tr: "Bugün nasıl geçti?", en: "How did today go?" },
  autosave_blur: { tr: "Odaktan çıkınca kaydedilir", en: "Auto-saves on blur" },

  body_measurements: { tr: "Vücut Ölçümleri", en: "Body Measurements" },
  weekly_realtime: { tr: "Haftalık takip · anlık senkron", en: "Weekly tracking · realtime sync" },
  add_today: { tr: "Bugünü ekle", en: "Add today" },
  no_measurements: { tr: "Henüz ölçüm yok. \"Bugünü ekle\"ye bas.", en: "No measurements yet. Tap \"Add today\"." },
  weight: { tr: "Kilo", en: "Weight" },
  waist: { tr: "Bel", en: "Waist" },
  hip: { tr: "Kalça", en: "Hip" },
  neck: { tr: "Boyun", en: "Neck" },
  by: { tr: "ekleyen", en: "by" },
  delete_entry: { tr: "Bu kaydı sil?", en: "Delete this entry?" },

  // Planner
  planner_title: { tr: "Beslenme Planlayıcı", en: "Meal Planner" },
  planner_desc: { tr: "Aşağıdaki besinleri seçili hafta ve günlere uygula.", en: "Apply the foods below to the selected weeks and days." },
  select_weeks: { tr: "Haftaları seç", en: "Select weeks" },
  select_days: { tr: "Günleri seç", en: "Select days" },
  select_all: { tr: "Hepsi", en: "All" },
  clear: { tr: "Temizle", en: "Clear" },
  this_week: { tr: "Bu hafta", en: "This week" },
  weeks_ahead: { tr: "hafta ileri", en: "weeks ahead" },
  foods_to_add: { tr: "Eklenecek besinler", en: "Foods to add" },
  apply: { tr: "Uygula", en: "Apply" },
  applying: { tr: "Uygulanıyor…", en: "Applying…" },
  applied_count: { tr: "öğe eklendi", en: "items added" },
  add_food: { tr: "Besin ekle", en: "Add food" },
  replace_existing: { tr: "Mevcut listeyi sil ve değiştir", en: "Replace existing items" },
  add_to_existing: { tr: "Mevcut listenin üzerine ekle", en: "Add to existing items" },
  name: { tr: "Ad", en: "Name" },
  no_target: { tr: "En az bir hafta ve bir gün seçin.", en: "Select at least one week and one day." },
  no_foods: { tr: "En az bir besin ekleyin.", en: "Add at least one food." },

  language: { tr: "Dil", en: "Language" },
  theme: { tr: "Tema", en: "Theme" },
};

export type TKey = keyof typeof TRANSLATIONS;

interface PrefsState {
  lang: Lang;
  setLang: (l: Lang) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  t: (k: TKey) => string;
}

const Ctx = createContext<PrefsState | undefined>(undefined);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("tr");
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    try {
      const l = localStorage.getItem("lang") as Lang | null;
      const th = localStorage.getItem("theme") as Theme | null;
      if (l === "tr" || l === "en") setLangState(l);
      if (th === "light" || th === "dark") setThemeState(th);
      else if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) setThemeState("dark");
    } catch {}
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    try { localStorage.setItem("theme", theme); } catch {}
  }, [theme]);

  useEffect(() => {
    try { localStorage.setItem("lang", lang); } catch {}
    document.documentElement.lang = lang;
  }, [lang]);

  const value: PrefsState = {
    lang,
    setLang: setLangState,
    theme,
    setTheme: setThemeState,
    toggleTheme: () => setThemeState((t) => (t === "dark" ? "light" : "dark")),
    t: (k) => TRANSLATIONS[k]?.[lang] ?? String(k),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs(): PrefsState {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePrefs must be used within PrefsProvider");
  return c;
}

export function dayNames(lang: Lang, long = false): string[] {
  if (lang === "tr") {
    return long
      ? ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
      : ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
  }
  return long
    ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
}

export function formatDateLongLocalized(d: Date, lang: Lang): string {
  return d.toLocaleDateString(lang === "tr" ? "tr-TR" : undefined, { weekday: "long", month: "short", day: "numeric" });
}
