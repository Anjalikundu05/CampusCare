"use client";

import { useActionState, useState } from "react";
import { Ambulance, MapPin } from "lucide-react";
import { reportIncidentAction } from "./actions";
import { ActionFeedback } from "@/components/ui/action-feedback";

const incidentTypes = [
  ["medical", "Medical"],
  ["injury", "Injury"],
  ["fire_related", "Fire-related incident"],
  ["other", "Other"],
];

export function EmergencyReportForm({ locations, submissionKey }) {
  const [state, formAction, pending] = useActionState(reportIncidentAction, null);
  const [coordinates, setCoordinates] = useState({ latitude: "", longitude: "" });
  const [gpsState, setGpsState] = useState({ pending: false, error: null });
  const locationsByZone = locations.reduce((zones, location) => {
    const group = zones.get(location.zone) ?? [];
    group.push(location);
    zones.set(location.zone, group);
    return zones;
  }, new Map());

  function captureLocation() {
    if (!navigator.geolocation) {
      setGpsState({
        pending: false,
        error: "GPS is not available in this browser. Choose a campus location or enter a landmark.",
      });
      return;
    }

    setGpsState({ pending: true, error: null });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoordinates({
          latitude: String(coords.latitude),
          longitude: String(coords.longitude),
        });
        setGpsState({ pending: false, error: null });
      },
      () => {
        setGpsState({
          pending: false,
          error: "GPS could not be captured. Choose a campus location or enter a landmark instead.",
        });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      <ActionFeedback state={state} />
      <input name="submissionKey" type="hidden" value={submissionKey} />
      <input name="latitude" type="hidden" value={coordinates.latitude} />
      <input name="longitude" type="hidden" value={coordinates.longitude} />
      {state?.error ? (
        <p className="rounded-xl border border-[#d64545] bg-[#fff1f1] px-4 py-3 text-sm font-semibold text-[#681d1d]" role="alert">
          {state.error}
        </p>
      ) : null}

      <fieldset className="grid gap-2">
        <legend className="text-sm font-bold text-[#211d1d]">
          What kind of response is needed?
        </legend>
        <div className="grid grid-cols-2 gap-3">
          {incidentTypes.map(([value, label]) => (
            <label
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-[#a99d9d] bg-white px-4 text-sm font-semibold text-[#211d1d] has-[:checked]:border-[#d64545] has-[:checked]:bg-[#fff1f1] has-[:checked]:ring-2 has-[:checked]:ring-[#d64545] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#211d1d]"
              key={value}
            >
              <input
                className="size-5 accent-[#d64545]"
                name="incidentType"
                required
                type="radio"
                value={value}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3">
        <label className="grid gap-2 text-sm font-bold text-[#211d1d]" htmlFor="locationId">
          Campus location
          <select
            className="min-h-14 rounded-xl border border-[#8f8484] bg-white px-3 text-sm font-medium text-[#211d1d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d]"
            id="locationId"
            name="locationId"
            required
          >
            <option value="">Choose the nearest campus location</option>
            {[...locationsByZone.entries()].map(([zone, zoneLocations]) => (
              <optgroup key={zone} label={zone}>
                {zoneLocations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <button
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#7b2525] bg-white px-4 text-sm font-bold text-[#7b2525] hover:bg-[#fff1f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d] disabled:cursor-wait disabled:opacity-60"
          disabled={gpsState.pending || pending}
          onClick={captureLocation}
          type="button"
        >
          <MapPin aria-hidden="true" size={18} />
          {gpsState.pending
            ? "Getting your location..."
            : coordinates.latitude
              ? "Update my GPS location"
              : "Use my GPS"}
        </button>
        {gpsState.error ? (
          <p className="text-sm font-medium text-[#7b2525]" role="alert">
            {gpsState.error}
          </p>
        ) : coordinates.latitude ? (
          <p className="text-sm font-medium text-[#245c48]" role="status">
            GPS location captured for the responder.
          </p>
        ) : null}

        <label className="grid gap-2 text-sm font-bold text-[#211d1d]" htmlFor="locationNote">
          Landmark or directions <span className="font-normal">(optional)</span>
          <input
            className="min-h-14 rounded-xl border border-[#8f8484] bg-white px-3 text-sm font-medium text-[#211d1d] placeholder:text-[#756b6b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d]"
            id="locationNote"
            maxLength={200}
            name="locationNote"
            placeholder="For example, near the north entrance"
          />
        </label>
      </div>

      <label className="grid gap-2 text-sm font-bold text-[#211d1d]" htmlFor="shortNote">
        Optional short note
        <textarea
          className="min-h-24 rounded-xl border border-[#8f8484] bg-white px-3 py-3 text-sm font-medium text-[#211d1d] placeholder:text-[#756b6b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d]"
          id="shortNote"
          maxLength={200}
          name="shortNote"
          placeholder="Share a brief coordination detail"
          rows={3}
        />
        <span className="text-xs font-normal leading-5 text-[#4c4444]">
          Maximum 200 characters. Keep this note non-clinical.
        </span>
      </label>

      <button
        className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-xl bg-[#d64545] px-5 text-base font-bold text-white transition-colors hover:bg-[#b93232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#211d1d] disabled:cursor-wait disabled:opacity-60"
        disabled={pending || !locations.length}
        type="submit"
      >
        <Ambulance aria-hidden="true" size={20} />
        {pending ? "Sending emergency alert..." : "Send Emergency Alert"}
      </button>
    </form>
  );
}
