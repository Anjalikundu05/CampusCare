import { RoleShell } from "@/components/shell/role-shell";

export default function DeskLayout({ children }) {
  return <RoleShell requiredRole="opd_desk">{children}</RoleShell>;
}
