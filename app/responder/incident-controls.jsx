"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Radio, Volume2, VolumeX } from "lucide-react";
import {
  formatCountdown,
  formatDuration,
  getAcknowledgementCountdown,
} from "@/lib/responder/timing";
import { createClient } from "@/lib/supabase/client";
import {
  setResponderDuty,
  updateResponderIncidentStatus,
} from "./actions";

const incidentStatusLabels = {
  reported: "Reported",
  escalated: "Escalated",
  acknowledged: "Acknowledged",
  en_route: "En route",
  on_scene: "On scene",
  resolved: "Resolved",
};

function playAssignmentAlert(context) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(880, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.46);
}

export function ResponderRealtime({ userId, children }) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundError, setSoundError] = useState(null);
  const audioContextRef = useRef(null);

  async function enableSound() {
    const AudioContextConstructor =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextConstructor) {
      setSoundError("This browser does not support alert sounds.");
      return;
    }

    try {
      const context = new AudioContextConstructor();
      if (context.state === "suspended") await context.resume();
      audioContextRef.current = context;
      setSoundEnabled(true);
      setSoundError(null);
    } catch (error) {
      console.error("[CampusCare responder] Alert sound could not be enabled", error);
      setSoundError("Alert sound could not be enabled. Check browser audio permissions.");
    }
  }

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    const channel = supabase
      .channel(`responder-incidents-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "incidents",
          filter: `assigned_to=eq.${userId}`,
        },
        () => {
          if (active) router.refresh();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (
            ["incident_reported", "incident_escalated"].includes(
              payload.new?.type,
            ) &&
            audioContextRef.current
          ) {
            playAssignmentAlert(audioContextRef.current);
          }
          if (active) router.refresh();
        },
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setConnected(true);
          router.refresh();
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
          setConnected(false);
        }
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, [router, userId]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#503434] bg-[#2f2929] px-3 text-xs font-semibold text-white" role="status">
          <Radio aria-hidden="true" className={connected ? "text-[#8ce0bb]" : "text-[#ffc16b]"} size={15} />
          {connected
            ? "Emergency alerts are live"
            : "Live alerts reconnecting; refresh for current status"}
        </p>
        <button
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#503434] bg-[#2f2929] px-4 text-sm font-bold text-white hover:bg-[#403838]"
          onClick={enableSound}
          type="button"
        >
          {soundEnabled ? (
            <Volume2 aria-hidden="true" size={17} />
          ) : (
            <VolumeX aria-hidden="true" size={17} />
          )}
          {soundEnabled ? "Alert sound enabled" : "Enable alert sound"}
        </button>
      </div>
      {soundError ? (
        <p className="mb-4 text-sm font-semibold text-danger" role="alert">
          {soundError}
        </p>
      ) : null}
      {children}
    </>
  );
}

export function IncidentLiveTiming({
  reportedAt,
  acknowledgementStartedAt,
  acknowledgementTimeoutSeconds,
  awaitingAcknowledgement,
  serverNow,
}) {
  const [now, setNow] = useState(() => new Date(serverNow).getTime());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now - new Date(reportedAt).getTime()) / 1000),
  );
  const countdown = awaitingAcknowledgement
    ? getAcknowledgementCountdown(
        acknowledgementStartedAt || reportedAt,
        acknowledgementTimeoutSeconds,
        now,
      )
    : null;

  return (
    <div className="mt-4 rounded-xl border border-[#6a5656] bg-[#3a3232] p-3">
      <p className="text-xs font-medium text-[#d5c9c9]">Time since report</p>
      <p className="mt-1 text-sm font-bold tabular-nums text-white" aria-live="off">
        {formatDuration(elapsedSeconds)}
      </p>
      {awaitingAcknowledgement ? (
        countdown ? (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#f4eaea]">
                {countdown.remainingSeconds > 0
                  ? "Acknowledgement deadline"
                  : "Acknowledgement overdue"}
              </span>
              <span className="font-bold tabular-nums text-[#ffd18d]">
                {countdown.remainingSeconds > 0
                  ? formatCountdown(countdown.remainingSeconds)
                  : `+${formatCountdown(countdown.overdueSeconds)}`}
              </span>
            </div>
            <div
              aria-label="Acknowledgement time remaining"
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={countdown.remainingPercent}
              className="mt-2 h-2 overflow-hidden rounded-full bg-[#6a5656]"
              role="progressbar"
            >
              <div
                className="h-full rounded-full bg-danger transition-[width] duration-1000"
                style={{ width: `${countdown.remainingPercent}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#d5c9c9]">
            No acknowledgement timer is configured for this incident.
          </p>
        )
      ) : null}
    </div>
  );
}

export function ResponderIncidentTabs({
  activeCount,
  activeContent,
  historyContent,
}) {
  const [selectedTab, setSelectedTab] = useState("active");

  return (
    <div>
      <div
        aria-label="Responder incident views"
        className="mb-5 flex rounded-xl border border-border bg-white p-1"
        role="tablist"
      >
        <button
          aria-controls="responder-active-panel"
          aria-selected={selectedTab === "active"}
          className={`min-h-12 flex-1 rounded-lg px-3 text-sm font-bold ${
            selectedTab === "active"
              ? "bg-[#2f2929] text-white"
              : "text-text hover:bg-surface"
          }`}
          id="responder-active-tab"
          onClick={() => setSelectedTab("active")}
          role="tab"
          type="button"
        >
          Active incidents ({activeCount})
        </button>
        <button
          aria-controls="responder-history-panel"
          aria-selected={selectedTab === "history"}
          className={`min-h-12 flex-1 rounded-lg px-3 text-sm font-bold ${
            selectedTab === "history"
              ? "bg-[#2f2929] text-white"
              : "text-text hover:bg-surface"
          }`}
          id="responder-history-tab"
          onClick={() => setSelectedTab("history")}
          role="tab"
          type="button"
        >
          Resolved history
        </button>
      </div>
      <section
        aria-labelledby="responder-active-tab"
        hidden={selectedTab !== "active"}
        id="responder-active-panel"
        role="tabpanel"
        tabIndex={0}
      >
        {activeContent}
      </section>
      <section
        aria-labelledby="responder-history-tab"
        hidden={selectedTab !== "history"}
        id="responder-history-panel"
        role="tabpanel"
        tabIndex={0}
      >
        {historyContent}
      </section>
    </div>
  );
}

export function ResponderDutyControl({
  isOnDuty,
  shiftEndAt,
  defaultShiftEnd,
  minimumShiftStart,
}) {
  const router = useRouter();
  const [state, setState] = useState(null);
  const [pending, startTransition] = useTransition();
  const [optimisticOnDuty, setOptimisticOnDuty] = useState(isOnDuty);

  function submitDutyChange(formData) {
    const previousDutyState = optimisticOnDuty;
    const nextDutyState = formData.get("onDuty") === "true";
    setOptimisticOnDuty(nextDutyState);
    setState(null);

    startTransition(async () => {
      const result = await setResponderDuty(null, formData);
      setState(result);
      if (result?.error) {
        setOptimisticOnDuty(previousDutyState);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="rounded-2xl border-2 border-[#503434] bg-[#2f2929] p-5 text-white shadow-card sm:p-6">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#c8bcbc]">
        Responder duty
      </p>
      <h2 className="mt-2 text-lg font-semibold">
        {optimisticOnDuty ? "You are on duty" : "You are off duty"}
      </h2>
      {optimisticOnDuty ? (
        <>
          {shiftEndAt ? (
            <p className="mt-1 text-xs text-[#d5c9c9]">
              Shift ends{" "}
              {new Intl.DateTimeFormat("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "numeric",
                minute: "2-digit",
              }).format(new Date(shiftEndAt))}
            </p>
          ) : pending ? (
            <p className="mt-1 text-xs text-[#d5c9c9]">Saving shift details...</p>
          ) : null}
          <form action={submitDutyChange} className="mt-4">
            <input name="onDuty" type="hidden" value="false" />
            <button
              className="min-h-12 w-full rounded-xl border border-[#a58b8b] px-4 text-sm font-bold text-white hover:bg-white/10"
              disabled={pending}
              type="submit"
            >
              {pending ? "Updating..." : "End duty shift"}
            </button>
          </form>
        </>
      ) : (
        <form action={submitDutyChange} className="mt-4 space-y-3">
          <label className="grid gap-1.5 text-xs font-medium text-[#e0d6d6]">
            Shift ends
            <input
              className="min-h-12 rounded-xl border border-[#776767] bg-[#403838] px-3 text-sm text-white"
              defaultValue={defaultShiftEnd}
              min={minimumShiftStart}
              name="shiftEndAt"
              required
              type="datetime-local"
            />
          </label>
          <input name="onDuty" type="hidden" value="true" />
          <button
            className="min-h-12 w-full rounded-xl bg-[#1f9d74] px-4 text-sm font-bold text-white hover:bg-[#187f5e] disabled:opacity-60"
            disabled={pending}
            type="submit"
          >
            {pending ? "Starting..." : "Start duty"}
          </button>
        </form>
      )}
      {state?.error ? (
        <p className="mt-3 text-xs text-[#ffc5c5]" role="alert">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="mt-3 text-xs text-[#a2e8c8]" role="status">{state.success}</p>
      ) : null}
    </div>
  );
}

export function IncidentStatusActions({ incident }) {
  const router = useRouter();
  const [state, setState] = useState(null);
  const [pending, startTransition] = useTransition();
  const [optimisticStatus, setOptimisticStatus] = useState(incident.status);
  const nextStatus =
    ["reported", "escalated"].includes(incident.status)
      ? "acknowledged"
      : incident.status === "acknowledged"
        ? "en_route"
        : incident.status === "en_route"
          ? "on_scene"
          : incident.status === "on_scene"
            ? "resolved"
            : null;

  if (!nextStatus) return null;

  function submitStatusChange(formData) {
    const previousStatus = optimisticStatus;
    setOptimisticStatus(nextStatus);
    setState(null);

    startTransition(async () => {
      const result = await updateResponderIncidentStatus(null, formData);
      setState(result);
      if (result?.error) {
        setOptimisticStatus(previousStatus);
        return;
      }
      router.refresh();
    });
  }

  return (
    <form action={submitStatusChange} className="mt-4 grid gap-3 border-t border-[#6a5656] pt-4 sm:grid-cols-2">
      <input name="incidentId" type="hidden" value={incident.incident_id} />
      <input name="targetStatus" type="hidden" value={nextStatus} />
      {nextStatus === "resolved" ? (
        <>
          <label className="grid gap-1.5 text-xs font-semibold text-[#f4eaea]">
            Coordination outcome
            <select
              className="min-h-12 rounded-xl border border-[#776767] bg-[#403838] px-3 text-sm text-white"
              name="resolutionCategory"
              required
            >
              <option value="">Select an outcome</option>
              <option value="handled_on_site">Handled on campus</option>
              <option value="referred_to_opd">Referred to OPD</option>
              <option value="referred_to_hospital">Referred to hospital</option>
              <option value="false_alarm">False alarm</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#f4eaea]">
            Short coordination note
            <input
              className="min-h-12 rounded-xl border border-[#776767] bg-[#403838] px-3 text-sm text-white placeholder:text-[#b6a8a8]"
              maxLength={200}
              name="resolutionNote"
              placeholder="Optional, non-clinical"
            />
          </label>
        </>
      ) : (
        <>
          <input name="resolutionCategory" type="hidden" value="" />
          <input name="resolutionNote" type="hidden" value="" />
        </>
      )}
      <button
        className="min-h-12 rounded-xl bg-[#1f9d74] px-4 text-sm font-bold text-white hover:bg-[#187f5e] disabled:opacity-60 sm:col-span-2"
        disabled={pending}
        type="submit"
      >
        {pending
          ? `Saving ${incidentStatusLabels[optimisticStatus]}...`
          : nextStatus === "acknowledged"
            ? "Acknowledge alert"
            : nextStatus === "en_route"
              ? "Accept and go en route"
              : nextStatus === "on_scene"
                ? "Mark on scene"
                : "Resolve response"}
      </button>
      {optimisticStatus !== incident.status && !pending ? (
        <p className="text-xs font-semibold text-[#a2e8c8] sm:col-span-2" role="status">
          {incidentStatusLabels[optimisticStatus]} saved. Updating the incident list...
        </p>
      ) : null}
      {state?.error ? (
        <p className="text-xs text-[#ffc5c5] sm:col-span-2" role="alert">{state.error}</p>
      ) : null}
      {state?.success ? (
        <p className="text-xs text-[#a2e8c8] sm:col-span-2" role="status">{state.success}</p>
      ) : null}
    </form>
  );
}
