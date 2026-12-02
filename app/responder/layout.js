import { RoleShell } from "@/components/shell/role-shell";

export default function ResponderLayout({ children }) {
  return <RoleShell requiredRole="responder">{children}</RoleShell>;
}
