import { RoleShell } from "@/components/shell/role-shell";

export default function OfficerLayout({ children }) {
  return <RoleShell requiredRole="medical_officer">{children}</RoleShell>;
}
