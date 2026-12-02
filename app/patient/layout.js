import { RoleShell } from "@/components/shell/role-shell";

export default function PatientLayout({ children }) {
  return <RoleShell requiredRole="patient">{children}</RoleShell>;
}
