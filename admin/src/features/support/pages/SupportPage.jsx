import { useCallback, useEffect, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useVisiblePolling from "../../../hooks/useVisiblePolling";

function formatTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function toWhatsappUrl(rawPhone, restaurantName) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text = encodeURIComponent(
    `Hello Support Team, I need assistance regarding ${restaurantName || "my restaurant"}.`,
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

export default function SupportPage() {
  const [thread, setThread] = useState(null);
  const [contact, setContact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  const loadSupport = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await apiClient.get("/api/v1/admin/support");
      setThread(data?.thread || null);
      setContact(data?.contact || null);
      setError("");
    } catch (err) {
      if (!silent) setError(err?.message || "Couldn't load support chat.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSupport();
  }, [loadSupport]);
  useVisiblePolling(() => loadSupport({ silent: true }), 4000);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread?.messages?.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const clean = message.trim();
    if (!clean || sending) return;
    setSending(true);
    setError("");
    try {
      const data = await apiClient.post("/api/v1/admin/support/messages", {
        text: clean,
      });
      setThread(data?.thread || null);
      if (data?.contact) setContact(data.contact);
      setMessage("");
    } catch (err) {
      setError(err?.message || "Couldn't send message.");
    } finally {
      setSending(false);
    }
  };

  const waUrl = toWhatsappUrl(
    contact?.supportWhatsapp || contact?.supportPhone,
    thread?.restaurantName,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Support"
        description="Get help from the Super Admin team via WhatsApp, phone, email, or live chat."
        actions={
          waUrl ? (
            <a href={waUrl} target="_blank" rel="noreferrer">
              <Button size="sm">Chat on WhatsApp (Instant)</Button>
            </a>
          ) : null
        }
      />

      {/* Delay Reminder Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/35 bg-warning/10 px-4 py-3 text-xs text-primary">
        <div className="space-y-0.5">
          <p className="font-semibold text-warning">
            Heads up: Responses in in-app chat may take some time.
          </p>
          <p className="text-secondary">
            For an instant response, please use WhatsApp chat instead. When Super Admin is away, our AI Support Assistant will help collect your query details.
          </p>
        </div>
        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-success px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-90"
          >
            Open WhatsApp Chat
          </a>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-xs text-error">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-14">
          <Spinner />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          {/* Contact Details */}
          <DashboardCard className="h-fit space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-primary">Super Admin Contact</h2>
              <span
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  contact?.supportAvailable
                    ? "bg-success/15 text-success"
                    : "bg-warning/15 text-warning",
                )}
              >
                <span className="size-1.5 rounded-full bg-current" />
                {contact?.supportAvailable ? "Online" : "AI Assistant Active"}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  WhatsApp (Fastest)
                </p>
                {contact?.supportWhatsapp || contact?.supportPhone ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block font-semibold text-accent hover:underline"
                  >
                    {contact.supportWhatsapp || contact.supportPhone}
                  </a>
                ) : (
                  <p className="mt-1 text-secondary">Not configured</p>
                )}
              </div>

              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Mobile Number
                </p>
                {contact?.supportPhone ? (
                  <a
                    href={`tel:${contact.supportPhone}`}
                    className="mt-1 block font-semibold text-primary hover:text-accent"
                  >
                    {contact.supportPhone}
                  </a>
                ) : (
                  <p className="mt-1 text-secondary">Not configured</p>
                )}
              </div>

              <div className="rounded-xl border border-subtle bg-card-2 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Support Email
                </p>
                {contact?.supportEmail ? (
                  <a
                    href={`mailto:${contact.supportEmail}`}
                    className="mt-1 block break-all font-semibold text-primary hover:text-accent"
                  >
                    {contact.supportEmail}
                  </a>
                ) : (
                  <p className="mt-1 text-secondary">Not configured</p>
                )}
              </div>
            </div>
          </DashboardCard>

          {/* WhatsApp-style Chat */}
          <DashboardCard className="flex min-h-[500px] flex-col overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-subtle bg-card-2 px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-primary">
                  {contact?.platformName || "Super Admin"} Support Chat
                </h2>
                <p className="text-[11px] text-secondary">
                  {contact?.supportAvailable
                    ? "Super Admin is available · AI assists if busy"
                    : "Super Admin is away · AI Assistant is collecting your query"}
                </p>
              </div>
              {thread?.status && (
                <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-accent">
                  {thread.status}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-app/35 p-4" style={{ maxHeight: 420 }}>
              {(thread?.messages || []).length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <p className="text-sm font-semibold text-primary">Start a conversation</p>
                  <p className="mt-1 max-w-sm text-xs text-secondary">
                    Send your question or issue below. Our Super Admin or AI Support Assistant will respond and help you right away.
                  </p>
                </div>
              ) : (
                thread.messages.map((m) => {
                  const isMine = m.senderType === "admin";
                  const isAi = m.senderType === "ai";
                  return (
                    <div
                      key={m.id}
                      className={cx("flex", isMine ? "justify-end" : "justify-start")}
                    >
                      <div
                        className={cx(
                          "max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
                          isMine
                            ? "rounded-br-sm bg-accent text-white"
                            : isAi
                              ? "rounded-bl-sm border border-accent/30 bg-accent/10 text-primary"
                              : "rounded-bl-sm border border-subtle bg-elevated text-primary",
                        )}
                      >
                        {!isMine && (
                          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-accent">
                            {isAi ? "Support Assistant (AI)" : m.senderName || "Super Admin"}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {m.text}
                        </p>
                        <div
                          className={cx(
                            "mt-1 flex items-center justify-end gap-1.5 text-[10px]",
                            isMine ? "text-white/80" : "text-secondary",
                          )}
                        >
                          <span>{formatTime(m.createdAt)}</span>
                          {isMine && (
                            <span
                              title={m.readBySuperAdmin ? "Read by Super Admin" : "Sent"}
                              className={cx(
                                "font-bold",
                                m.readBySuperAdmin ? "text-sky-200" : "",
                              )}
                            >
                              {m.readBySuperAdmin ? "✓✓" : "✓"}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-subtle bg-card p-3"
            >
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message to Super Admin…"
                className="h-10 flex-1 rounded-xl border border-subtle bg-card-2 px-3.5 text-sm text-primary outline-none focus:border-accent"
              />
              <Button type="submit" disabled={sending || !message.trim()}>
                {sending ? "Sending…" : "Send"}
              </Button>
            </form>
          </DashboardCard>
        </div>
      )}
    </div>
  );
}
