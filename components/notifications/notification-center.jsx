"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Bell, Check, CircleAlert } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/app/notifications/actions";
import { subscribeToUnreadCount } from "@/lib/notifications/realtime";
import { createClient } from "@/lib/supabase/client";

function formatNotificationDate(value) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function NotificationRows({ notifications, onMarkRead, compact = false }) {
  if (!notifications.length) {
    return (
      <p className="px-4 py-8 text-center text-sm text-muted-text">
        You&apos;re all caught up.
      </p>
    );
  }

  return (
    <ul className={compact ? "divide-y divide-border" : "space-y-3"}>
      {notifications.map((notification) => (
        <li
          className={`min-w-0 ${compact ? "px-3 py-3" : "rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5"} ${
            notification.read_at ? "bg-[#fafcfb]" : ""
          }`}
          key={notification.id}
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${
                notification.read_at
                  ? "bg-[#f0f3f1] text-muted-text"
                  : "bg-primary-soft text-primary"
              }`}
            >
              <Bell aria-hidden="true" size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                {notification.link ? (
                  <Link
                    className="break-words text-sm font-semibold leading-5 text-text hover:text-primary"
                    href={notification.link}
                  >
                    {notification.title}
                  </Link>
                ) : (
                  <p className="break-words text-sm font-semibold leading-5 text-text">
                    {notification.title}
                  </p>
                )}
                {!notification.read_at ? (
                  <span
                    aria-label="Unread"
                    className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                  />
                ) : (
                  <span className="shrink-0 rounded-full bg-[#f0f3f1] px-2 py-1 text-[10px] font-medium text-muted-text">
                    Read
                  </span>
                )}
              </div>
              <p className="mt-1 break-words text-xs leading-5 text-muted-text">
                {notification.body}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <time
                  className="text-[10px] text-muted-text"
                  dateTime={notification.created_at}
                >
                  {formatNotificationDate(notification.created_at)}
                </time>
                {!notification.read_at ? (
                  <button
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold text-primary hover:bg-primary-soft"
                    onClick={() => onMarkRead(notification.id)}
                    type="button"
                  >
                    <Check aria-hidden="true" size={14} />
                    Mark as read
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function LiveNotificationBell({
  initialCount,
  initialError,
  initialNotifications,
  initialNotificationsError,
  userId,
}) {
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(initialCount);
  const [hasCountError, setHasCountError] = useState(initialError);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [hasListError, setHasListError] = useState(
    initialNotificationsError,
  );
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    const refreshNotifications = async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, type, title, body, link, read_at, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) {
        setHasListError(true);
        return;
      }
      setHasListError(false);
      setNotifications(data ?? []);
    };

    return subscribeToUnreadCount({
      supabase,
      userId,
      onCount: setUnreadCount,
      onChange: refreshNotifications,
      onError: (error) => setHasCountError(Boolean(error)),
    });
  }, [userId]);

  const markRead = async (id) => {
    const result = await markNotificationRead(id);
    if (result.error) {
      setActionError(result.error);
      return;
    }
    setActionError("");
    setNotifications((items) =>
      items.map((item) =>
        item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
      ),
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    router.refresh();
  };

  const markAllRead = async () => {
    const result = await markAllNotificationsRead();
    if (result.error) {
      setActionError(result.error);
      return;
    }
    const readAt = new Date().toISOString();
    setNotifications((items) =>
      items.map((item) => ({ ...item, read_at: item.read_at ?? readAt })),
    );
    setUnreadCount(0);
    setActionError("");
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={
          hasCountError
            ? "Unread notifications count unavailable"
            : `${unreadCount} unread notifications`
        }
        className="relative grid size-10 shrink-0 place-items-center rounded-xl text-[#65756f] transition-colors hover:bg-[#f4f8f6] hover:text-text"
        title={
          hasCountError
            ? "Notification count unavailable"
            : `${unreadCount} unread notifications`
        }
      >
        <Bell aria-hidden="true" size={19} strokeWidth={1.8} />
        {hasCountError ? (
          <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-danger text-[9px] font-bold text-white">
            !
          </span>
        ) : unreadCount > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[min(92vw,24rem)] overflow-hidden rounded-2xl border border-border bg-white p-0 shadow-float"
        sideOffset={8}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-text">Notifications</p>
            <p className="mt-0.5 text-[11px] text-muted-text">
              {hasCountError
                ? "Unread count unavailable"
                : `${unreadCount} unread`}
            </p>
          </div>
          {unreadCount > 0 ? (
            <button
              className="min-h-9 rounded-lg px-2 text-[11px] font-semibold text-primary hover:bg-primary-soft"
              onClick={markAllRead}
              type="button"
            >
              Mark all read
            </button>
          ) : null}
        </div>
        {actionError ? (
          <p className="flex items-start gap-2 px-4 py-2 text-xs text-danger" role="alert">
            <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={14} />
            {actionError}
          </p>
        ) : null}
        {hasListError ? (
          <p className="px-4 py-8 text-center text-sm text-danger" role="alert">
            Notifications could not be loaded. Please try again.
          </p>
        ) : (
          <NotificationRows
            compact
            notifications={notifications}
            onMarkRead={markRead}
          />
        )}
        <div className="border-t border-border px-4 py-3">
          <Link
            className="flex min-h-10 items-center justify-center rounded-xl bg-primary-soft px-3 text-xs font-semibold text-primary hover:bg-[#d9f0e7]"
            href="/notifications"
          >
            View all notifications
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const notificationFilters = ["all", "unread", "read"];

export function NotificationsPageClient({ initialNotifications, userId }) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [filter, setFilter] = useState("all");
  const [actionError, setActionError] = useState("");
  const [pending, setPending] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    return subscribeToUnreadCount({
      supabase,
      userId,
      onCount: () => {},
      onChange: async () => {
        const { data, error } = await supabase
          .from("notifications")
          .select("id, type, title, body, link, read_at, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(100);
        if (error) {
          setHasLoadError(true);
          return;
        }
        setHasLoadError(false);
        setNotifications(data ?? []);
      },
      onError: (error) => {
        if (error) setHasLoadError(true);
      },
    });
  }, [userId]);

  const counts = useMemo(
    () => ({
      all: notifications.length,
      unread: notifications.filter((item) => !item.read_at).length,
      read: notifications.filter((item) => item.read_at).length,
    }),
    [notifications],
  );

  const visibleNotifications = notifications.filter((item) => {
    if (filter === "unread") return !item.read_at;
    if (filter === "read") return Boolean(item.read_at);
    return true;
  });

  const markRead = async (id) => {
    const result = await markNotificationRead(id);
    if (result.error) {
      setActionError(result.error);
      return;
    }
    setActionError("");
    setNotifications((items) =>
      items.map((item) =>
        item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
      ),
    );
    router.refresh();
  };

  const markAllRead = async () => {
    setPending(true);
    const result = await markAllNotificationsRead();
    setPending(false);
    if (result.error) {
      setActionError(result.error);
      return;
    }
    const readAt = new Date().toISOString();
    setNotifications((items) =>
      items.map((item) => ({ ...item, read_at: item.read_at ?? readAt })),
    );
    setActionError("");
    router.refresh();
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
              Updates
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-text">
              Notifications
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted-text">
              Appointment, queue and campus response coordination updates.
            </p>
          </div>
          {counts.unread > 0 ? (
            <button
              className="min-h-11 rounded-xl border border-border px-4 text-xs font-semibold text-primary hover:bg-primary-soft disabled:cursor-wait disabled:opacity-60"
              disabled={pending}
              onClick={markAllRead}
              type="button"
            >
              {pending ? "Marking..." : "Mark all as read"}
            </button>
          ) : null}
        </div>
      </section>

      {actionError ? (
        <p
          className="flex items-start gap-2 rounded-xl border border-[#f0d7d7] bg-[#fffafa] p-4 text-sm text-danger"
          role="alert"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={17} />
          {actionError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2" aria-label="Notification filters">
        {notificationFilters.map((value) => (
          <button
            aria-pressed={filter === value}
            className={`min-h-10 rounded-xl px-4 text-xs font-semibold capitalize transition-colors ${
              filter === value
                ? "bg-primary text-white"
                : "border border-border bg-white text-[#65756f] hover:bg-[#f4f8f6]"
            }`}
            key={value}
            onClick={() => setFilter(value)}
            type="button"
          >
            {value} <span className="ml-1 opacity-80">{counts[value]}</span>
          </button>
        ))}
      </div>

      {hasLoadError ? (
        <p
          className="rounded-2xl border border-[#f0d7d7] bg-white p-5 text-sm text-danger"
          role="alert"
        >
          Notifications could not be refreshed. Please try again.
        </p>
      ) : visibleNotifications.length ? (
        <NotificationRows
          notifications={visibleNotifications}
          onMarkRead={markRead}
        />
      ) : (
        <div className="rounded-2xl border border-border bg-white px-5 py-12 text-center shadow-card">
          <span className="mx-auto grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
            <Bell aria-hidden="true" size={19} />
          </span>
          <h3 className="mt-3 text-sm font-semibold text-text">
            {filter === "all"
              ? "You’re all caught up"
              : filter === "unread"
                ? "No unread notifications"
                : "No read notifications yet"}
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-text">
            New campus service updates will appear here.
          </p>
        </div>
      )}
    </div>
  );
}
