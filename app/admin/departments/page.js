import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminDepartments } from "@/components/admin/admin-departments";
import Loading from "../loading";

async function AdminDepartmentsContent() {
  await connection();
  const supabase = await createClient();
  const { data: departments, error } = await supabase
    .from("departments")
    .select("id, name, active")
    .order("name");
  if (error) throw error;
  return <AdminDepartments departments={departments ?? []} />;
}

export default function AdminDepartmentsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminDepartmentsContent />
    </Suspense>
  );
}
