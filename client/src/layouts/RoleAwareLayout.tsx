import { lazy, Suspense } from "react";
import { useAuth } from "../hooks";
import { PageLoader } from "../components/ui/Spinner";

const Admin = lazy(() => import("./AdminLayout").then(module => ({ default: module.AdminLayout })));
const Portal = lazy(() => import("./PortalLayout").then(module => ({ default: module.PortalLayout })));
const portalRoles = new Set(["teacher", "student", "parent"]);

export function RoleAwareLayout() {
  const { user } = useAuth();
  return <Suspense fallback={<PageLoader fullScreen />}>{portalRoles.has(user?.role ?? "") ? <Portal /> : <Admin />}</Suspense>;
}
