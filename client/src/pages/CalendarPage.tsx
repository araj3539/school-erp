import { Link } from "react-router-dom";
import { CalendarDays, Settings } from "lucide-react";
import { useAuth } from "../hooks";
import { Button } from "../components/ui/Button";
import { AcademicCalendarPanel } from "../components/settings/AcademicCalendarPanel";

export default function CalendarPage() {
  const { hasPermission } = useAuth();
  const canOpenSettings = hasPermission("settings:read");

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-primary-950 px-5 py-6 text-white sm:px-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
              <CalendarDays className="h-3.5 w-3.5" />
              Academic schedule
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">School Calendar</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Plan holidays, exam windows, special working days, and class-specific schedules for every academic year.
            </p>
          </div>
          {canOpenSettings && (
            <Link to="/settings">
              <Button variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20">
                <Settings className="mr-2 h-4 w-4" />
                Manage academic years
              </Button>
            </Link>
          )}
        </div>
      </section>

      <AcademicCalendarPanel />
    </div>
  );
}
