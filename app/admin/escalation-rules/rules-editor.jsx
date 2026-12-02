"use client";

import { useActionState, useState } from "react";
import { Clock3, Plus, Save, Trash2 } from "lucide-react";
import { saveEscalationRules } from "./actions";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const initialActionState = { status: "idle", message: "" };

function createRule(level) {
  return {
    level,
    ack_timeout_seconds: "60",
    escalate_to_role: "responder",
  };
}

export function RulesEditor({ group, initialRules }) {
  const [rules, setRules] = useState(
    initialRules.map((rule) => ({
      level: rule.level,
      ack_timeout_seconds: String(rule.ack_timeout_seconds),
      escalate_to_role: rule.escalate_to_role,
    })),
  );
  const [state, formAction, pending] = useActionState(
    saveEscalationRules,
    initialActionState,
  );

  function updateRule(level, field, value) {
    setRules((currentRules) =>
      currentRules.map((rule) =>
        rule.level === level ? { ...rule, [field]: value } : rule,
      ),
    );
  }

  function removeLastRule() {
    setRules((currentRules) => currentRules.slice(0, -1));
  }

  function addRule() {
    setRules((currentRules) => [
      ...currentRules,
      createRule(currentRules.length + 1),
    ]);
  }

  return (
    <Card className="rounded-2xl border border-border shadow-card">
      <CardHeader className="border-b border-border">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle>{group.label}</CardTitle>
            <CardDescription className="mt-1">{group.description}</CardDescription>
          </div>
          <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
            {rules.length} {rules.length === 1 ? "level" : "levels"}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {rules.length === 0 ? (
          <p className="rounded-xl bg-[#f7faf8] px-4 py-3 text-sm leading-6 text-muted-text">
            No escalation levels are configured for this group yet.
          </p>
        ) : null}

        <form action={formAction} className="space-y-4">
          <input
            name="incident_type"
            type="hidden"
            value={group.incidentType ?? "all"}
          />
          <input
            name="rules_json"
            type="hidden"
            value={JSON.stringify(rules)}
          />

          <ol className="space-y-3">
            {rules.map((rule) => (
              <li
                className="rounded-xl border border-border bg-white p-3 sm:p-4"
                key={rule.level}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-text">
                    Level {rule.level}
                  </p>
                  {rule.level === rules.length && rules.length > 1 ? (
                    <button
                      aria-label={`Remove level ${rule.level}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted-text transition-colors hover:bg-[#f7faf8] hover:text-text disabled:opacity-50"
                      disabled={pending}
                      onClick={removeLastRule}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={14} />
                      Remove
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-text">
                      Acknowledgement timeout
                    </span>
                    <span className="relative block">
                      <Clock3
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-text"
                        size={16}
                      />
                      <input
                        className="min-h-11 w-full rounded-lg border border-border bg-white py-2 pl-9 pr-3 text-sm text-text outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                        max="900"
                        min="30"
                        onChange={(event) =>
                          updateRule(
                            rule.level,
                            "ack_timeout_seconds",
                            event.target.value,
                          )
                        }
                        required
                        step="1"
                        type="number"
                        value={rule.ack_timeout_seconds}
                      />
                    </span>
                    <span className="block text-xs text-muted-text">
                      30–900 seconds
                    </span>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-text">
                      Escalation target
                    </span>
                    <select
                      className="min-h-11 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-text outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                      onChange={(event) =>
                        updateRule(
                          rule.level,
                          "escalate_to_role",
                          event.target.value,
                        )
                      }
                      value={rule.escalate_to_role}
                    >
                      <option value="responder">On-duty responder</option>
                      <option value="admin">Campus administrator</option>
                    </select>
                  </label>
                </div>
              </li>
            ))}
          </ol>

          <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-text transition-colors hover:bg-[#f7faf8] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={pending}
              onClick={addRule}
              type="button"
            >
              <Plus aria-hidden="true" size={16} />
              Add next level
            </button>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-[#18815f] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={pending || rules.length === 0}
              type="submit"
            >
              <Save aria-hidden="true" size={16} />
              {pending ? "Saving..." : "Save rules"}
            </button>
          </div>
        </form>

        {state.message ? (
          <p
            aria-live="polite"
            className={`rounded-xl px-3 py-2 text-sm ${
              state.status === "success"
                ? "bg-primary-soft text-[#176b50]"
                : "bg-[#fff1f0] text-[#a82e2e]"
            }`}
            role={state.status === "error" ? "alert" : "status"}
          >
            {state.message}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
