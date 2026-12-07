import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Button from "../../../components/ui/Button";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import axiosClient from "../../../lib/axiosClient";
import cx from "../../../lib/cx";

function formatTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function SupportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialThreadId = searchParams.get("threadId") || "";

  const [threads, setThreads] = useState([]);
  const [selectedId, setSelectedId] = useState(initialThreadId);
  const [activeThread, setActiveThread] = useState(null);
  const [contact, setContact] = useState(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingChat, setLoadingChat] = useState(false);

  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const messagesEndRef = useRef(null);

  const loadThreads = useCallback(async () => {
    try {
      const { data } = await axiosClient.get("/api/v1/super-admin/support/threads", {
        params: {
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter !== "all" ? { status: statusFilter } : {}),
        },
      });
      const list = Array.isArray(data?.threads) ? data.threads : [];
      setThreads(list);
      setSelectedId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        if (initialThreadId && list.some((t) => t.id === initialThreadId)) return initialThreadId;
        return list[0]?.id || "";
      });
    } catch (err) {
      setError(err?.response?.data?.message || "Couldn't load support conversations.");
    } finally {
      setLoadingList(false);
    }
  }, [search, statusFilter, initialThreadId]);

  const loadThread = useCallback(async (id) => {
    if (!id) {
      setActiveThread(null);
      return;
    }
    setLoadingChat(true);
    try {
      const { data } = await axiosClient.get(`/api/v1/super-admin/support/threads/${id}`);
      setActiveThread(data?.thread || null);
      setThreads((prev) =>
        prev.map((t) => (t.id === id ? { ...t, unreadBySuperAdmin: 0 } : t)),
      );
    } catch (err) {
      setError(err?.response?.data?.message || "Couldn't load conversation.");
    } finally {
      setLoadingChat(false);
    }
  }, []);

  useEffect(() => {
    axiosClient
      .get("/api/v1/super-admin/support/contact")
      .then(({ data }) => setContact(data?.contact || null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (selectedId) {
      loadThread(selectedId);
    } else {
      setActiveThread(null);
    }
  }, [selectedId, loadThread]);

  // Live poll every 4s for incoming admin messages & read receipts
  useEffect(() => {
    const timer = setInterval(() => {
      loadThreads();
      if (selectedId) {
        axiosClient
          .get(`/api/v1/super-admin/support/threads/${selectedId}`)
          .then(({ data }) => {
            if (data?.thread) setActiveThread(data.thread);
          })
          .catch(() => {});
      }
    }, 4000);
    const onSupportEvent = () => {
      loadThreads();
      if (selectedId) loadThread(selectedId);
    };
    window.addEventListener("super:support-updated", onSupportEvent);
    return () => {
      clearInterval(timer);
      window.removeEventListener("super:support-updated", onSupportEvent);
    };
  }, [loadThreads, loadThread, selectedId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages?.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!selectedId || !reply.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const { data } = await axiosClient.post(
        `/api/v1/super-admin/support/threads/${selectedId}/messages`,
        { text: reply.trim() },
      );
      setActiveThread(data?.thread || null);
      setReply("");
      loadThreads();
    } catch (err) {
      setError(err?.response?.data?.message || "Couldn't send reply.");
    } finally {
      setSending(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!activeThread) return;
    const nextStatus = activeThread.status === "resolved" ? "open" : "resolved";
    try {
      const { data } = await axiosClient.patch(
        `/api/v1/super-admin/support/threads/${activeThread.id}/status`,
        { status: nextStatus },
      );
      setActiveThread(data?.thread || null);
      loadThreads();
    } catch (err) {
      setError(err?.response?.data?.message || "Couldn't update status.");
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customer Support"
        description="WhatsApp-style inbox for restaurant admins. Configure your contact email, phone, WhatsApp, and AI auto-reply in Settings."
        actions={
          <Link to="/settings">
            <Button variant="secondary" size="sm">
              Edit Contact &amp; AI Settings
            </Button>
          </Link>
        }
      />

      {contact && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-subtle bg-card px-4 py-3 text-xs">
          <span
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold",
              contact.supportAvailable
                ? "bg-success/15 text-success"
                : "bg-warning/15 text-warning",
            )}
          >
            <span className="size-2 rounded-full bg-current" />
            {contact.supportAvailable ? "Super Admin Online" : "Away (AI Auto-Reply Active)"}
          </span>
          {contact.supportEmail && (
            <span className="text-secondary">
              Email: <strong className="text-primary">{contact.supportEmail}</strong>
            </span>
          )}
          {contact.supportPhone && (
            <span className="text-secondary">
              Phone: <strong className="text-primary">{contact.supportPhone}</strong>
            </span>
          )}
          {contact.supportWhatsapp && (
            <span className="text-secondary">
              WhatsApp: <strong className="text-primary">{contact.supportWhatsapp}</strong>
            </span>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-xs text-error">
          {error}
        </p>
      )}

      <div className="grid min-h-[560px] overflow-hidden rounded-2xl border border-subtle bg-card lg:grid-cols-[320px_1fr]">
        {/* Left: Conversation List */}
        <div className="flex flex-col border-b border-subtle lg:border-b-0 lg:border-r">
          <div className="space-y-2 border-b border-subtle p-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search restaurant or admin…"
              className="h-9 w-full rounded-xl border border-subtle bg-card-2 px-3 text-xs text-primary outline-none focus:border-accent"
            />
            <div className="flex gap-1.5">
              {["all", "open", "resolved"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cx(
                    "flex-1 rounded-lg py-1.5 text-[11px] font-semibold capitalize transition-colors",
                    statusFilter === st
                      ? "bg-accent text-white"
                      : "bg-card-2 text-secondary hover:text-primary",
                  )}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[460px] flex-1 divide-y divide-subtle overflow-y-auto">
            {loadingList ? (
              <div className="flex justify-center py-10">
                <Spinner />
              </div>
            ) : threads.length === 0 ? (
              <p className="px-4 py-10 text-center text-xs text-secondary">
                No support conversations yet.
              </p>
            ) : (
              threads.map((t) => {
                const active = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(t.id);
                      setSearchParams({ threadId: t.id });
                    }}
                    className={cx(
                      "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors",
                      active ? "bg-accent/10" : "hover:bg-card-2",
                    )}
                  >
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent">
                      {(t.restaurantName || t.adminName || "R")[0].toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-primary">
                          {t.restaurantName || t.adminName}
                        </p>
                        <span className="shrink-0 text-[10px] text-secondary">
                          {formatDate(t.lastMessageAt)}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-secondary">{t.adminName}</p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-secondary">
                          {t.lastSender === "ai" ? "AI: " : t.lastSender === "super_admin" ? "You: " : ""}
                          {t.lastMessageText || "No messages yet"}
                        </p>
                        {t.unreadBySuperAdmin > 0 && (
                          <span className="flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-bold leading-[20px] text-white">
                            {t.unreadBySuperAdmin}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: WhatsApp-style Chat */}
        <div className="flex flex-col bg-app/40">
          {!activeThread ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-semibold text-primary">Select a conversation</p>
              <p className="mt-1 text-xs text-secondary">
                Choose a restaurant on the left to view their messages and reply.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle bg-card px-4 py-3">
                <div>
                  <h2 className="text-sm font-bold text-primary">
                    {activeThread.restaurantName || activeThread.adminName}
                  </h2>
                  <p className="text-xs text-secondary">
                    {activeThread.adminName}
                    {activeThread.adminEmail ? ` · ${activeThread.adminEmail}` : ""}
                    {activeThread.adminPhone ? ` · ${activeThread.adminPhone}` : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={activeThread.status === "resolved" ? "secondary" : "primary"}
                  onClick={handleToggleStatus}
                >
                  {activeThread.status === "resolved" ? "Reopen Thread" : "Mark Resolved"}
                </Button>
              </div>

              {/* Messages */}
              <div className="flex-1 space-y-3 overflow-y-auto p-4" style={{ maxHeight: 430 }}>
                {loadingChat && activeThread.messages?.length === 0 ? (
                  <div className="flex justify-center py-8">
                    <Spinner />
                  </div>
                ) : (
                  (activeThread.messages || []).map((m) => {
                    const isOutgoing = m.senderType === "super_admin" || m.senderType === "ai";
                    const isAi = m.senderType === "ai";
                    return (
                      <div
                        key={m.id}
                        className={cx("flex", isOutgoing ? "justify-end" : "justify-start")}
                      >
                        <div
                          className={cx(
                            "max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
                            isOutgoing
                              ? isAi
                                ? "rounded-br-sm border border-accent/30 bg-accent/15 text-primary"
                                : "rounded-br-sm bg-accent text-white"
                              : "rounded-bl-sm border border-subtle bg-elevated text-primary",
                          )}
                        >
                          {isAi && (
                            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-accent">
                              AI Assistant (on your behalf)
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {m.text}
                          </p>
                          <div
                            className={cx(
                              "mt-1 flex items-center justify-end gap-1.5 text-[10px]",
                              isOutgoing && !isAi ? "text-white/80" : "text-secondary",
                            )}
                          >
                            <span>{formatTime(m.createdAt)}</span>
                            {isOutgoing && (
                              <span
                                title={m.readByAdmin ? "Read by admin" : "Sent"}
                                className={cx(
                                  "font-bold",
                                  m.readByAdmin
                                    ? isAi
                                      ? "text-sky-500"
                                      : "text-sky-200"
                                    : "",
                                )}
                              >
                                {m.readByAdmin ? "✓✓" : "✓"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-subtle bg-card p-3"
              >
                <input
                  type="text"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Type your reply to the restaurant admin…"
                  className="h-10 flex-1 rounded-xl border border-subtle bg-card-2 px-3.5 text-sm text-primary outline-none focus:border-accent"
                />
                <Button type="submit" disabled={sending || !reply.trim()}>
                  {sending ? "Sending…" : "Send"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
