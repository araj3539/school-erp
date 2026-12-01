import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { PageLoader } from "../components/ui/Spinner";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

export function AuthLayout() {
  useDocumentTitle();
  return <main className="entry-layout">
    <section className="entry-brand" aria-label="School ERP">
      <div className="entry-wordmark"><GraduationCap aria-hidden="true" />School ERP</div>
      <div className="entry-heading"><h1>Your school<br />workspace.</h1>
        <p>Access your classes, schedules and school records.</p></div>
      <div className="entry-rules" aria-hidden="true" />
    </section>
    <section className="entry-form"><div className="w-full max-w-md">
      <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
    </div></section>
  </main>;
}
