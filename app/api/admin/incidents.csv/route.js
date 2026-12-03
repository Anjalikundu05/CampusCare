import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

function escapeCsv(value) {
  if (value == null) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export async function GET(request) {
  const { profile, role } = await getCurrentUser();
  if (!profile || role !== "admin") {
    return new Response("Administrator access required", { status: 403 });
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const start = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = to ? new Date(to) : new Date();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return new Response("Invalid date range", { status: 400 });
  }

  const supabase = await createClient();
  const [{ data: incidents, error }, analyticsResult] = await Promise.all([
    supabase
      .from("incidents")
      .select("id, type, status, is_simulated, reported_at, acknowledged_at, arrived_at, resolved_at, escalation_level, campus_locations(name)")
      .gte("reported_at", start.toISOString())
      .lte("reported_at", end.toISOString())
      .order("reported_at", { ascending: false }),
    supabase.rpc("get_admin_analytics", {
      p_from: start.toISOString(),
      p_to: end.toISOString(),
    }),
  ]);
  if (error) return new Response("Incident metrics could not be loaded", { status: 500 });
  if (analyticsResult.error) return new Response("Incident analytics could not be loaded", { status: 500 });

  const rows = [
    [
      "incident_id",
      "reported_at",
      "type",
      "location",
      "status",
      "is_simulated",
      "acknowledge_minutes",
      "arrive_minutes",
      "resolve_minutes",
      "escalation_level",
    ],
  ];
  for (const incident of incidents ?? []) {
    const elapsed = (finish) =>
      finish
        ? Math.round((new Date(finish).getTime() - new Date(incident.reported_at).getTime()) / 60000)
        : "";
    rows.push([
      incident.id,
      incident.reported_at,
      incident.type,
      incident.campus_locations?.name ?? "",
      incident.status,
      incident.is_simulated,
      elapsed(incident.acknowledged_at),
      elapsed(incident.arrived_at),
      elapsed(incident.resolved_at),
      incident.escalation_level,
    ]);
  }

  const analytics = analyticsResult.data ?? {};
  rows.push([]);
  rows.push(["metric", "value"]);
  rows.push(["median_acknowledge_minutes", analytics.median_acknowledge_minutes ?? ""]);
  rows.push(["median_arrive_minutes", analytics.median_arrive_minutes ?? ""]);
  rows.push(["median_resolve_minutes", analytics.median_resolve_minutes ?? ""]);
  rows.push(["escalation_rate_percent", analytics.escalation_rate ?? ""]);
  rows.push(["appointments_today", analytics.appointments_today ?? ""]);
  rows.push(["average_opd_wait_minutes", analytics.average_opd_wait_minutes ?? ""]);
  rows.push(["no_show_rate_percent", analytics.no_show_rate ?? ""]);

  const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campuscare-incidents-${start.toISOString().slice(0, 10)}-${end.toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
