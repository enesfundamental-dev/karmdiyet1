import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { startOfWeek, ymd, currentDayIndex } from "@/lib/dates";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { loading, session } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!session) return <Navigate to="/login" />;
  const week = ymd(startOfWeek());
  return <Navigate to="/week/$weekStart/$day" params={{ weekStart: week, day: String(currentDayIndex()) }} />;
}
