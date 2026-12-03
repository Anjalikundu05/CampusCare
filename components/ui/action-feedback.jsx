"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

export function ActionFeedback({ state, successMessage }) {
  const lastState = useRef(null);

  useEffect(() => {
    if (!state || state === lastState.current) return;
    lastState.current = state;

    if (state.error) {
      toast.error(state.error);
    } else if (state.success) {
      toast.success(successMessage ?? state.success);
    }
  }, [state, successMessage]);

  return null;
}
