import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Bus, Package, Users } from "lucide-react";


import { useAuth } from "../hooks";

const modules = [
  { name: "Staff & HR", description: "People, roles and employment foundation", path: "/staff", icon: Users },
  { name: "Library", description: "Catalog, copies and circulation", path: "/library", icon: BookOpen },
  { name: "Transport", description: "Routes, vehicles and allocations", path: "/transport", icon: Bus },
  { name: "Inventory", description: "Stock, movements and reorder levels", path: "/inventory", icon: Package },
];

export default function OperationsPage() {
  const { hasPermission } = useAuth();
  const availableModules = modules.filter(module => hasPermission(module.path.slice(1) + ":read"));
  return (
    <div className="space-y-6">
      <header><h1>School operations</h1></header>
      <nav aria-label="School operations" className="operation-directory">
        {availableModules.map(({ name, description, path, icon: Icon }) => <Link key={path} to={path}>
          <Icon size={21} strokeWidth={1.65} aria-hidden="true" />
          <div><h2>{name}</h2><p>{description}</p></div>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>)}
      </nav>
    </div>
  );
}
