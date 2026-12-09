import { Link } from "react-router-dom";
import { ArrowRight, CalendarCheck, Receipt, UserPlus } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { formatCurrency } from "../utils/index.js";
import api from "../lib/api";
import { useAuth } from "../hooks";

export default function DashboardPage() {
  const { hasPermission } = useAuth();
  const { data, isLoading, isError: hasError } = useQuery({
    queryKey: ["dashboard", "stats"],
    queryFn: async () => (await api.get<{
      stats: { totalStudents: number; totalTeachers: number; totalClasses: number; todayCollection: number; attendanceRate: number; pendingFees: number };
      recentAdmissions: { _id: string; firstName: string; lastName: string; admissionNo: string }[];
    }>("/dashboard/stats")).data,
  });
  const stats = data?.stats;
  const recentAdmissions = data?.recentAdmissions ?? [];

  const metrics = [
    ["Students", stats?.totalStudents],
    ["Teachers", stats?.totalTeachers],
    ["Classes", stats?.totalClasses],
    ["Collected today", stats && formatCurrency(stats.todayCollection)],
    ["Attendance", stats && `${stats.attendanceRate}%`],
    ["Pending fees", stats?.pendingFees],
  ];
  const actions = [
    { label: "Admit a student", path: "/students", state: { openAdmission: true }, permission: "students:write", icon: UserPlus },
    { label: "Mark attendance", path: "/attendance", permission: "attendance:write", icon: CalendarCheck },
    { label: "Manage fees", path: "/fees", permission: "fees:read", icon: Receipt },
  ].filter(action => hasPermission(action.permission));

  return <div className="school-overview">
    <header><h1>School dashboard</h1></header>
    {hasError && <p role="alert" className="my-4 text-sm text-red-700">School figures are currently unavailable.</p>}
    <dl className="overview-metrics" aria-busy={isLoading}>
      {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{isLoading ? "…" : value ?? "—"}</dd></div>)}
    </dl>
    <div className="overview-columns">
      <section><div className="overview-section-title"><h2>Recent admissions</h2>
        {hasPermission("students:read") && <Link to="/students">Student directory <ArrowRight size={14} /></Link>}
      </div>
      {isLoading ? <p role="status">Loading admissions…</p> : hasError ? <p>Admissions are unavailable.</p> : recentAdmissions.length === 0 ? <p>No admissions yet.</p> :
        <ul className="admission-register">{recentAdmissions.map(student => <li key={student._id}>
          <span className="register-initials" aria-hidden="true">{student.firstName?.[0]}{student.lastName?.[0]}</span>
          <span>{student.firstName} {student.lastName}</span><span>{student.admissionNo}</span>
        </li>)}</ul>}
      </section>
      {actions.length > 0 && <section><div className="overview-section-title"><h2>Daily tasks</h2></div>
        {actions.map(({ path, state, label, icon: Icon }) => <Link className="overview-task" to={path} state={state} key={path}>
          <Icon size={18} /><span>{label}</span><ArrowRight size={15} />
        </Link>)}
      </section>}
    </div>
  </div>;
}
