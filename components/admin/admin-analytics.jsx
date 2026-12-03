"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const tooltipStyle = {
  border: "1px solid #dfe8e4",
  borderRadius: "12px",
  boxShadow: "0 8px 22px rgba(31, 64, 52, 0.08)",
  fontSize: "12px",
};

function ChartCard({ title, description, children }) {
  return (
    <article className="min-w-0 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
      <h3 className="text-base font-semibold text-text">{title}</h3>
      {description ? <p className="mt-1 text-xs text-muted-text">{description}</p> : null}
      <div className="mt-5 h-72">{children}</div>
    </article>
  );
}

export function AdminAnalytics({ analytics, latestIncidents = [] }) {
  const incidentsPerDay = (analytics.incidents_per_day ?? []).map((row) => ({
    day: row.day,
    count: row.count,
  }));
  const locationData = analytics.incidents_by_location ?? [];
  const hourData = analytics.incidents_by_hour ?? [];
  const incidentTypes = analytics.incident_types ?? [];
  const waitByDay = (analytics.average_opd_wait_by_day ?? []).map((row) => ({
    day: row.day,
    minutes: row.minutes,
  }));

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Median time to acknowledge", analytics.median_acknowledge_minutes, "minutes"],
          ["Median time to arrive", analytics.median_arrive_minutes, "minutes"],
          ["Median time to resolve", analytics.median_resolve_minutes, "minutes"],
          ["Escalation rate", analytics.escalation_rate, "%"],
          ["Appointments today", analytics.appointments_today, ""],
          ["Average OPD wait", analytics.average_opd_wait_minutes, "minutes"],
          ["No-show rate", analytics.no_show_rate, "%"],
        ].map(([label, value, suffix]) => (
          <article className="rounded-2xl border border-border bg-white p-4 shadow-card" key={label}>
            <p className="text-xs text-muted-text">{label}</p>
            <p className="mt-2 text-xl font-semibold text-text">
              {value == null ? "Not available" : `${value}${suffix ? ` ${suffix}` : ""}`}
            </p>
          </article>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Incidents per day" description="Reports created in the selected range">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={incidentsPerDay}>
              <CartesianGrid stroke="#edf2ef" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: "#718078", fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fill: "#718078", fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area type="monotone" dataKey="count" stroke="#1F9D74" fill="#dff3eb" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Incidents by location" description="Campus locations with the most reports">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={locationData} layout="vertical">
              <CartesianGrid stroke="#edf2ef" horizontal={false} />
              <XAxis type="number" allowDecimals={false} tick={{ fill: "#718078", fontSize: 10 }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fill: "#718078", fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" fill="#1F9D74" radius={[0, 8, 8, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Incidents by hour" description="Campus time in Asia/Kolkata">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourData}>
              <CartesianGrid stroke="#edf2ef" vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: "#718078", fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fill: "#718078", fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" fill="#1F9D74" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Incident types" description="Distribution of reported incident categories">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={incidentTypes} dataKey="count" nameKey="name" innerRadius={58} outerRadius={96} fill="#1F9D74" />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Average OPD wait" description="Minutes from check-in to called" >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={waitByDay}>
              <CartesianGrid stroke="#edf2ef" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: "#718078", fontSize: 10 }} />
              <YAxis tick={{ fill: "#718078", fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="minutes" stroke="#1F9D74" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <article className="min-w-0 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
          <h3 className="text-base font-semibold text-text">Latest incidents</h3>
          <p className="mt-1 text-xs text-muted-text">
            Response-time summary for recent reports. Simulations are labelled and included in aggregate incident metrics.
          </p>
          {latestIncidents.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-border text-muted-text">
                  <tr>
                    <th className="py-2 pr-3">Reported</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Acknowledge</th>
                    <th className="py-2 pr-3">Resolve</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {latestIncidents.map((incident) => (
                    <tr key={incident.id}>
                      <td className="py-3 pr-3 text-muted-text">{new Date(incident.reported_at).toLocaleString("en-IN")}</td>
                      <td className="py-3 pr-3 font-medium text-text">
                        <a className="underline decoration-primary/30 underline-offset-4" href={`/emergency/${incident.id}`}>
                          {incident.type}
                          {incident.is_simulated ? (
                            <span className="ml-2 inline-flex rounded-full bg-primary-soft px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-primary">
                              Simulated
                            </span>
                          ) : null}
                        </a>
                      </td>
                      <td className="py-3 pr-3 text-text">{incident.status}</td>
                      <td className="py-3 pr-3 text-text">{incident.acknowledge_minutes == null ? "—" : `${incident.acknowledge_minutes} min`}</td>
                      <td className="py-3 pr-3 text-text">{incident.resolve_minutes == null ? "—" : `${incident.resolve_minutes} min`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-5 rounded-xl bg-[#f7faf8] px-4 py-8 text-center text-xs text-muted-text">
              No incidents were reported in this range.
            </p>
          )}
        </article>
      </section>
    </div>
  );
}
