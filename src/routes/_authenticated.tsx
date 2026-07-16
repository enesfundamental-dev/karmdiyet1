import { createFileRoute, Outlet, Navigate, Link, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { usePrefs } from "@/hooks/use-prefs";
import { Salad, Ruler, LogOut, Moon, Sun, Languages, ClipboardList } from "lucide-react";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

function AuthLayout() {
  const { loading, session, profile, signOut, isCoach } = useAuth();
  const { t, theme, toggleTheme, lang, setLang } = usePrefs();
  const path = useRouterState({ select: (s) => s.location.pathname });

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{t("loading")}</div>;
  }
  if (!session) return <Navigate to="/login" />;

  const isMeasurements = path.startsWith("/measurements");
  const isPlanner = path.startsWith("/planner");
  const isDiet = path.startsWith("/week");

  const navItems = [
    { to: "/" as const, active: isDiet, icon: Salad, label: t("nav_diet") },
    ...(isCoach ? [{ to: "/planner" as const, active: isPlanner, icon: ClipboardList, label: t("nav_planner") }] : []),
    { to: "/measurements" as const, active: isMeasurements, icon: Ruler, label: t("nav_measurements") },
  ];

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-primary/20 flex items-center justify-center text-lg shrink-0">🥗</div>
            <div className="min-w-0">
              <div className="text-sm font-semibold leading-tight truncate">{t("app_name")}</div>
              <div className="text-[11px] text-muted-foreground leading-tight truncate">
                {profile?.display_name}{" "}
                <span className={`ml-1 inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium ${isCoach ? "chip-coach" : "chip-trainee"}`}>
                  {isCoach ? t("coach") : t("trainee")}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setLang(lang === "tr" ? "en" : "tr")}
              className="rounded-full border border-input px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:bg-accent transition flex items-center gap-1"
              aria-label={t("language")}
            >
              <Languages className="h-3.5 w-3.5" />
              {lang.toUpperCase()}
            </button>
            <button
              onClick={toggleTheme}
              className="rounded-full border border-input p-2 text-muted-foreground hover:bg-accent transition"
              aria-label={t("theme")}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => signOut()}
              className="rounded-full border border-input p-2 text-muted-foreground hover:bg-accent transition"
              aria-label={t("signout")}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        <Outlet />
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-3xl grid" style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}>
          {navItems.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className={`flex flex-col items-center py-3 text-xs ${n.active ? "text-primary" : "text-muted-foreground"}`}
            >
              <n.icon className="h-5 w-5 mb-0.5" />
              {n.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
