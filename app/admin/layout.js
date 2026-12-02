import { RoleShell } from "@/components/shell/role-shell";

export default function AdminLayout({ children }) {
  return <RoleShell requiredRole="admin">{children}</RoleShell>;
}
