import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch, getAuthToken } from "../utils/authClient.js";
import WhatsAppContact from "./WhatsAppContact.jsx";
import "../company-pages.css";

const formatDate = (value) => value
  ? new Date(value).toLocaleString()
  : "";

const readResponse = async (response) => {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return { message: text || "The server returned an invalid response." };
  }
};

export default function SupportConversation({
  ticketNumber,
  accessToken = "",
  admin = false,
  onClose,
  initialDraft = "",
  draftEndpoint = "",
  onTicketCreated,
}) {
  const [ticket, setTicket] = useState(null);
  const [body, setBody] = useState(initialDraft);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(!initialDraft);
  const [sending, setSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const bottomRef = useRef(null);
  const token = getAuthToken(admin ? "operations" : "customer");
  const activeTicketNumber = ticket?.ticketNumber || ticketNumber;

  const requestHeaders = useCallback(() => ({
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(!token && accessToken ? { "x-support-token": accessToken } : {}),
  }), [accessToken, token]);

  const load = useCallback(async (quiet = false) => {
    if (!activeTicketNumber) return;
    if (!quiet) setLoading(true);
    setError("");
    try {
      const response = await authFetch(
        `/api/support/tickets/${encodeURIComponent(activeTicketNumber)}/conversation`,
        { headers: requestHeaders() },
        admin ? "operations" : "customer"
      );
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.message || "Unable to load this conversation.");
      if (data.ticket) setTicket(data.ticket);
    } catch (loadError) {
      if (!quiet) setError(loadError.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [activeTicketNumber, admin, requestHeaders]);

  useEffect(() => {
    if (!activeTicketNumber) return undefined;
    const initialLoad = window.setTimeout(() => load(), 0);
    let polling = true;
    let timer;
    const schedulePoll = () => {
      timer = window.setTimeout(async () => {
        await load(true);
        if (polling) schedulePoll();
      }, 15000);
    };
    schedulePoll();
    return () => {
      polling = false;
      window.clearTimeout(initialLoad);
      window.clearTimeout(timer);
    };
  }, [activeTicketNumber, load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [ticket?.messages?.length]);

  const send = async (event) => {
    event?.preventDefault();
    if ((!body.trim() && !file) || sending) return;
    setSending(true);
    setStatusMessage("");
    setError("");
    try {
      const isDraft = !activeTicketNumber && Boolean(draftEndpoint);
      const form = isDraft ? null : new FormData();
      if (form) {
        form.set("body", body.trim());
        if (file) form.set("attachment", file);
        if (!token && accessToken) form.set("accessToken", accessToken);
      }
      const response = await authFetch(
        isDraft
          ? draftEndpoint
          : `/api/support/tickets/${encodeURIComponent(activeTicketNumber)}/messages`,
        {
          method: "POST",
          headers: {
            ...requestHeaders(),
            ...(isDraft ? { "Content-Type": "application/json" } : {}),
          },
          body: isDraft ? JSON.stringify({ body: body.trim() }) : form,
        },
        admin ? "operations" : "customer"
      );
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.message || "Unable to send this message.");
      if (data.ticket) {
        setTicket(data.ticket);
        if (isDraft) onTicketCreated?.(data.ticket);
      }
      setBody("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setStatusMessage("Message sent.");
    } catch (sendError) {
      setStatusMessage("Message was not sent. Review the error and try again.");
      setError(sendError.message);
    } finally {
      setSending(false);
    }
  };

  const attachmentUrl = (attachment) => {
    const query = !token && accessToken ? `?accessToken=${encodeURIComponent(accessToken)}` : "";
    return `/api/support/tickets/${encodeURIComponent(activeTicketNumber)}/attachments/${attachment.id}${query}`;
  };

  const openAttachment = async (attachment) => {
    setError("");
    const preview = attachment.contentType?.startsWith("image/")
      || attachment.contentType === "application/pdf";
    const previewWindow = preview ? window.open("about:blank", "_blank") : null;
    if (previewWindow) previewWindow.opener = null;
    try {
      const response = await authFetch(attachmentUrl(attachment), {
        headers: requestHeaders(),
      }, admin ? "operations" : "customer");
      if (!response.ok) {
        const data = await readResponse(response);
        throw new Error(data.message || "Unable to open this attachment.");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      if (preview && previewWindow) {
        previewWindow.location = objectUrl;
      } else if (preview) {
        link.target = "_blank";
        link.rel = "noreferrer";
        link.click();
      } else {
        link.download = attachment.filename;
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (attachmentError) {
      previewWindow?.close();
      setError(attachmentError.message || "Unable to open this attachment.");
    }
  };

  if (loading) return <div className="support-conversation__loading">Loading conversation...</div>;
  if (error && !ticket) return <div className="support-conversation__error" role="alert">{error}</div>;
  if (!ticket && !initialDraft) return null;

  return (
    <section className="support-conversation">
      <header className="support-conversation__header">
        <div>
          <span className="customer-eyebrow">RIHLA SUPPORT{ticket?.ticketNumber ? ` · ${ticket.ticketNumber}` : " · NEW REQUEST"}</span>
          <h3>{ticket?.subject || "Contact support about this hold"}</h3>
          <small>{ticket
            ? `${ticket.status.replaceAll("_", " ")}${ticket.shipmentReference ? ` · ${ticket.shipmentReference}` : ""}`
            : "Review the draft, edit it if needed, then send to open the conversation."}</small>
        </div>
        {onClose && <button type="button" className="support-conversation__close" onClick={onClose} aria-label="Close conversation">×</button>}
      </header>

      <div className="support-conversation__messages" aria-live="polite">
        {ticket?.messages?.map((message) => (
          <article className={`support-message is-${message.senderRole}`} key={message.id}>
            <div className="support-message__meta">
              <strong>{message.senderRole === "admin" ? "RIHLA Support" : message.senderName}</strong>
              <time dateTime={message.createdAt}>{formatDate(message.createdAt)}</time>
            </div>
            {message.body && <p>{message.body}</p>}
            {message.attachments?.length > 0 && (
              <div className="support-message__attachments">
                {message.attachments.map((attachment) => (
                  <button
                    type="button"
                    key={attachment.id}
                    onClick={() => openAttachment(attachment)}
                  >
                    {attachment.filename}
                    <small>{Math.ceil(attachment.size / 1024)} KB</small>
                  </button>
                ))}
              </div>
            )}
          </article>
        ))}
        <div ref={bottomRef} />
      </div>

      <form className="support-conversation__composer" onSubmit={send}>
        <textarea
          aria-label="Support message"
          rows={3}
          maxLength={5000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
          placeholder="Type your message. Enter sends; Shift + Enter adds a new line."
        />
        <div className="support-conversation__actions">
          {!activeTicketNumber && draftEndpoint ? null : (
            <>
              <label className="support-conversation__upload">
                Attach file
                <input
                  ref={fileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.docx,.xlsx"
                  onChange={(event) => setFile(event.target.files?.[0] || null)}
                />
              </label>
              {file && <small>{file.name}</small>}
            </>
          )}
          <button className="button dark-button" type="submit" disabled={sending || (!body.trim() && !file)}>
            {sending ? "Sending..." : !activeTicketNumber && draftEndpoint ? "Open support conversation" : "Send message"}
          </button>
          <WhatsAppContact
            className="support-conversation__whatsapp"
            label="Continue on WhatsApp"
            message={`Hello RIHLA Global, I need help with support reference ${activeTicketNumber || "a new enquiry"}.`}
          />
        </div>
        {(statusMessage || error) && <p className={error ? "support-conversation__error" : "support-conversation__status"} role="status">{error || statusMessage}</p>}
      </form>
    </section>
  );
}
