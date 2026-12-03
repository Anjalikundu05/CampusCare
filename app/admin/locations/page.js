import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminLocations } from "@/components/admin/admin-locations";
import Loading from "../loading";

async function AdminLocationsContent() {
  await connection();
  const supabase = await createClient();
  const { data: locations, error } = await supabase
    .from("campus_locations")
    .select("id, name, zone, latitude, longitude")
    .order("name");
  if (error) throw error;
  return <AdminLocations locations={locations ?? []} />;
}

export default function AdminLocationsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminLocationsContent />
    </Suspense>
  );
}
