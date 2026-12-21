import "server-only";

import nodemailer from "nodemailer";
import type { SendMailOptions, Transporter } from "nodemailer";
import { Resend } from "resend";

import type { ContactSubmission } from "@/lib/types";

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  from: string;
  to: string;
};

type EmailAction = {
  label: string;
  href: string;
};

export type BrandEmailOptions = {
  preheader: string;
  eyebrow: string;
  title: string;
  intro: string;
  contentHtml: string;
  action?: EmailAction;
  closing?: string;
};

/**
 * Images in email have to resolve from the public internet, so they use the
 * canonical origin rather than NEXT_PUBLIC_SITE_URL — which is a localhost or
 * preview address in every environment that is not production. Links still use
 * siteUrl(), because a link should point at the environment that sent it.
 */
const EMAIL_ASSET_ORIGIN = "https://forextestlab.com";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value)
    throw new Error(`Missing required contact email setting: ${name}`);
  return value;
}

function getSmtpConfig(): SmtpConfig {
  const rawPort = process.env.SMTP_PORT?.trim() || "587";
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }

  const resendFrom = process.env.RESEND_FROM_EMAIL?.trim();
  const resendMode = Boolean(process.env.RESEND_API_KEY?.trim() && resendFrom);
  return {
    host: resendMode ? "resend" : required("SMTP_HOST"),
    port,
    secure:
      process.env.SMTP_SECURE?.trim().toLowerCase() === "true" || port === 465,
    username: resendMode ? "resend" : required("SMTP_USERNAME"),
    password: resendMode ? "resend" : required("SMTP_PASSWORD"),
    from: resendFrom || required("CONTACT_FROM_EMAIL"),
    to:
      (resendMode ? process.env.RESEND_SUPPORT_EMAIL?.trim() : undefined) ||
      required("CONTACT_TO_EMAIL"),
  };
}

/**
 * Where notices for the team go: the human mailbox inbound mail is forwarded
 * to, not the support address. The support address feeds the support inbox,
 * so mail sent there by the site itself (alerts, contact-form copies) came back
 * as customer tickets from support@.
 */
function teamMailbox(config: SmtpConfig): string {
  return process.env.RESEND_INBOUND_FORWARD_TO?.trim() || config.to;
}

function smtpTransport(config: SmtpConfig): Transporter {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.username, pass: config.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

/**
 * The name used after "Hi": the first word of a real name, or "there" when we only
 * have an email address (the inbox stores the address as the name for unknown senders).
 */
function greetingName(name: string | null | undefined): string {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  return first && !first.includes("@") ? first : "there";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[character] ?? character;
  });
}

function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ||
    "https://forextestlab.com"
  );
}

function sender(label: string, value: string): string {
  return value.includes("<") ? value : `${label} <${value}>`;
}

function replyAddress(value: string | { address: string }): string {
  return typeof value === "string" ? value : value.address;
}

/**
 * The house email layout. Every message the site sends uses it, and
 * `scripts/export-auth-email-templates.ts` uses it to produce the Supabase Auth
 * templates, so account emails match support mail.
 */
export function renderBrandEmail({
  preheader,
  eyebrow,
  title,
  intro,
  contentHtml,
  action,
  closing = "ForexTestLab Support",
}: BrandEmailOptions): string {
  const baseUrl = siteUrl();
  const safeBaseUrl = escapeHtml(baseUrl);
  const actionHtml = action
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" class="cta" style="margin:28px 0 4px"><tr><td bgcolor="#16c784" style="border-radius:10px"><a href="${escapeHtml(action.href)}" style="display:inline-block;padding:14px 22px;font-family:Arial,sans-serif;font-size:14px;line-height:18px;font-weight:700;color:#04130e;text-decoration:none;border-radius:10px">${escapeHtml(action.label)} &nbsp;→</a></td></tr></table>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(title || preheader)}</title>
  <style>
    /*
     * On a 390px phone the old fixed padding spent 74px a side once the outer
     * gutter, the card padding and a content block's own padding had stacked —
     * leaving a 242px column, so every line broke after a few words and the
     * mail read as a narrow ribbon. Clients that honour a head style block
     * (Gmail app, Apple Mail, Outlook for iOS) get a wider column; the ones
     * that ignore classes keep the inline desktop values unchanged.
     */
    @media only screen and (max-width: 600px) {
      .shell { padding: 14px 6px !important; }
      .card { border-radius: 12px !important; }
      .head { padding: 20px 20px !important; }
      .logo { width: 190px !important; }
      .body { padding: 28px 20px 26px !important; }
      .foot { padding: 20px 20px !important; }
      .title { font-size: 23px !important; line-height: 30px !important; }
      .intro { font-size: 15px !important; line-height: 24px !important; }
      .block { padding: 14px 14px !important; }
      .list { padding: 14px 14px 8px 30px !important; }
      .cta a { display: block !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#eef3f7;color:#142433">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eef3f7">
    <tr>
      <td align="center" class="shell" style="padding:28px 12px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="card" style="width:100%;max-width:640px;background:#ffffff;border:1px solid #dbe5ec;border-radius:18px;overflow:hidden;box-shadow:0 8px 30px rgba(15,35,50,.08)">
          <tr>
            <td bgcolor="#071925" class="head" style="padding:28px 34px;border-bottom:3px solid #16c784">
              <a href="${safeBaseUrl}" style="display:inline-block;text-decoration:none">
                <img src="${EMAIL_ASSET_ORIGIN}/logo-full.png" width="240" alt="ForexTestLab — Backtest. Analyze. Improve." class="logo" style="display:block;width:240px;max-width:100%;height:auto;border:0;font-family:Arial,sans-serif;font-size:19px;line-height:26px;font-weight:700;color:#ffffff;text-decoration:none">
              </a>
            </td>
          </tr>
          <tr>
            <td class="body" style="padding:42px 40px 36px">
              ${eyebrow ? `<p style="margin:0 0 12px;font-family:Arial,sans-serif;font-size:11px;line-height:16px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#079669">${escapeHtml(eyebrow)}</p>` : ""}
              ${title ? `<h1 class="title" style="margin:0 0 18px;font-family:Arial,sans-serif;font-size:30px;line-height:38px;font-weight:750;color:#071925">${escapeHtml(title)}</h1>` : ""}
              <p class="intro" style="margin:0 0 26px;font-family:Arial,sans-serif;font-size:16px;line-height:26px;color:#526574">${escapeHtml(intro)}</p>
              ${contentHtml}
              ${actionHtml}
              <p style="margin:30px 0 0;font-family:Arial,sans-serif;font-size:14px;line-height:22px;color:#526574">Kind regards,<br><strong style="color:#142433">${escapeHtml(closing)}</strong></p>
            </td>
          </tr>
          <tr>
            <td bgcolor="#f7fafc" class="foot" style="padding:24px 40px;border-top:1px solid #e2eaf0">
              <p style="margin:0 0 10px;font-family:Arial,sans-serif;font-size:12px;line-height:18px;color:#718391">ForexTestLab is educational backtesting and market-replay software. It does not provide financial advice or execute live trades.</p>
              <p style="margin:0;font-family:Arial,sans-serif;font-size:12px;line-height:20px;color:#718391">
                <a href="${safeBaseUrl}" style="color:#079669;text-decoration:none;font-weight:700">forextestlab.com</a>
                &nbsp;·&nbsp;
                <a href="${safeBaseUrl}/support" style="color:#526574;text-decoration:none">Support</a>
                &nbsp;·&nbsp;
                <a href="${safeBaseUrl}/privacy" style="color:#526574;text-decoration:none">Privacy</a>
              </p>
            </td>
          </tr>
        </table>
        <p style="margin:18px 0 0;font-family:Arial,sans-serif;font-size:11px;line-height:17px;color:#8a9aa6">© ${new Date().getUTCFullYear()} ForexTestLab. Backtest. Analyze. Improve.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function deliver(
  config: SmtpConfig,
  message: SendMailOptions,
): Promise<void> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const resend = new Resend(resendKey);
    const content = message.html
      ? { html: String(message.html) }
      : { text: String(message.text ?? "") };
    const outbound = {
      from: String(message.from),
      to: Array.isArray(message.to)
        ? message.to.map(String)
        : [String(message.to)],
      ...(message.replyTo
        ? {
            replyTo: Array.isArray(message.replyTo)
              ? message.replyTo.map(replyAddress)
              : [replyAddress(message.replyTo)],
          }
        : {}),
      subject: String(message.subject),
      ...(message.headers ? { headers: message.headers as Record<string, string> } : {}),
      ...content,
    };
    const result = await resend.emails.send(outbound);
    if (result.error)
      throw new Error(`Resend delivery failed: ${result.error.message}`);
    return;
  }
  await smtpTransport(config).sendMail({
    ...message,
    attachments: message.attachments ?? [],
  });
}

/** Any branded message to one customer, replies routed to support. */
export async function sendBrandedEmail({
  to,
  subject,
  text,
  options,
  fromLabel = "ForexTestLab",
}: {
  to: string;
  subject: string;
  text: string;
  options: BrandEmailOptions;
  fromLabel?: string;
}): Promise<void> {
  const config = getSmtpConfig();
  await deliver(config, {
    from: sender(fromLabel, config.from),
    to,
    replyTo: config.to,
    subject,
    text,
    html: renderBrandEmail(options),
  });
}

export async function sendContactEmail(
  submission: ContactSubmission,
): Promise<void> {
  const config = getSmtpConfig();
  const safeName = escapeHtml(submission.name);
  const safeEmail = escapeHtml(submission.email);
  const safeMessage = escapeHtml(submission.message).replace(/\r?\n/g, "<br>");
  const replyHref = `mailto:${encodeURIComponent(submission.email)}?subject=${encodeURIComponent(`Re: ${submission.subject}`)}`;

  await deliver(config, {
    from: sender("ForexTestLab Contact", config.from),
    to: teamMailbox(config),
    replyTo: { name: submission.name, address: submission.email },
    subject: `[ForexTestLab] ${submission.subject}`,
    text: [
      "New ForexTestLab enquiry",
      "",
      `Name: ${submission.name}`,
      `Email: ${submission.email}`,
      `Subject: ${submission.subject}`,
      "",
      submission.message,
    ].join("\n"),
    html: renderBrandEmail({
      preheader: `${submission.name} sent a new ForexTestLab enquiry.`,
      eyebrow: "New customer enquiry",
      title: submission.subject,
      intro: "A new message was submitted through ForexTestLab.",
      contentHtml: `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f7fafc;border:1px solid #e1e9ef;border-radius:12px">
          <tr><td class="block" style="padding:20px 22px">
            <p style="margin:0 0 6px;font-family:Arial,sans-serif;font-size:12px;line-height:18px;text-transform:uppercase;letter-spacing:1px;color:#7a8b98">From</p>
            <p style="margin:0;font-family:Arial,sans-serif;font-size:15px;line-height:23px;font-weight:700;color:#142433">${safeName}</p>
            <p style="margin:2px 0 20px;font-family:Arial,sans-serif;font-size:14px;line-height:21px"><a href="mailto:${safeEmail}" style="color:#079669;text-decoration:none">${safeEmail}</a></p>
            <p style="margin:0 0 8px;font-family:Arial,sans-serif;font-size:12px;line-height:18px;text-transform:uppercase;letter-spacing:1px;color:#7a8b98">Message</p>
            <p style="margin:0;font-family:Arial,sans-serif;font-size:15px;line-height:25px;color:#344a5a">${safeMessage}</p>
          </td></tr>
        </table>`,
      action: { label: "Reply to customer", href: replyHref },
    }),
  });
}

/** Alert the team when a customer adds to an existing in-app conversation. */
export async function sendSupportTeamNotice({
  conversationId,
  name,
  email,
  subject,
  message,
}: {
  conversationId: string;
  name: string;
  email: string | null;
  subject: string;
  message: string;
}): Promise<void> {
  const config = getSmtpConfig();
  const inbox = `${siteUrl()}/support-team?conversation=${encodeURIComponent(conversationId)}`;
  await deliver(config, {
    from: sender("ForexTestLab Support", config.from),
    to: teamMailbox(config),
    ...(email ? { replyTo: { name, address: email } } : {}),
    subject: `[ForexTestLab] New reply: ${subject}`,
    text: [
      `${name} sent a new message in an existing support conversation.`,
      email ? `Email: ${email}` : "",
      `Subject: ${subject}`,
      "",
      message,
      "",
      `Open the conversation: ${inbox}`,
    ].filter(Boolean).join("\n"),
    html: renderBrandEmail({
      preheader: `${name} sent a new support message.`,
      eyebrow: "Customer reply",
      title: subject,
      intro: `${name} added a message to an existing support conversation.`,
      contentHtml: `<p style="font-family:Arial,sans-serif;font-size:15px;line-height:25px;color:#344a5a">${escapeHtml(message).replace(/\r?\n/g, "<br>")}</p>`,
      action: { label: "Open conversation", href: inbox },
    }),
  });
}

export async function sendContactReceipt(
  submission: ContactSubmission,
): Promise<void> {
  const config = getSmtpConfig();
  const safeSubject = escapeHtml(submission.subject);

  await deliver(config, {
    from: sender("ForexTestLab Support", config.from),
    to: submission.email,
    replyTo: config.to,
    subject: "We received your ForexTestLab support request",
    text: [
      `Hi ${greetingName(submission.name)},`,
      "",
      "We received your support request and our team is reviewing it.",
      `Subject: ${submission.subject}`,
      "We will reply as soon as possible.",
      "",
      `Open your support inbox: ${siteUrl()}/app/support`,
      "",
      "ForexTestLab Support",
    ].join("\n"),
    html: renderBrandEmail({
      preheader: "Your ForexTestLab support request has been received.",
      eyebrow: "Request received",
      title: `Thanks, ${submission.name}`,
      intro:
        "Your message has reached our support team. We are reviewing it and will reply as soon as possible.",
      contentHtml: `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#effaf6;border-left:4px solid #16c784;border-radius:10px">
          <tr><td class="block" style="padding:18px 20px">
            <p style="margin:0 0 5px;font-family:Arial,sans-serif;font-size:12px;line-height:18px;text-transform:uppercase;letter-spacing:1px;color:#528071">Your request</p>
            <p style="margin:0;font-family:Arial,sans-serif;font-size:15px;line-height:23px;font-weight:700;color:#142433">${safeSubject}</p>
          </td></tr>
        </table>`,
      action: {
        label: "Open support inbox",
        href: `${siteUrl()}/app/support`,
      },
    }),
  });
}

/**
 * Tell a customer there is something new in their conversation.
 *
 * The wording forks because support can now speak first. Every notification
 * used to say "we replied", which is a lie when nobody wrote in — a customer
 * contacted out of the blue was told they had a response to a message they had
 * never sent.
 */
export async function sendSupportMessageNotification({
  email,
  name,
  subject,
  preview,
  firstContact = false,
}: {
  email: string;
  name: string;
  subject: string;
  preview: string;
  /** True when support opened the conversation, so there is no reply to speak of. */
  firstContact?: boolean;
}): Promise<void> {
  const config = getSmtpConfig();
  const safeSubject = escapeHtml(subject);
  const safePreview = escapeHtml(preview).replace(/\r?\n/g, "<br>");

  const copy = firstContact
    ? {
        subject: `Message from support: ${subject}`,
        lead: `ForexTestLab Support has sent you a message about “${subject}”:`,
        preheader: `ForexTestLab Support has sent you a message about ${subject}.`,
        eyebrow: "New support message",
        title: `Hi ${greetingName(name)}, a message from support`,
        intro: `Our support team has started a conversation with you about “${subject}”. You can answer right here.`,
        action: "Open the conversation",
      }
    : {
        subject: `Support replied: ${subject}`,
        lead: `ForexTestLab Support replied to “${subject}”:`,
        preheader: `ForexTestLab Support replied to ${subject}.`,
        eyebrow: "New support reply",
        title: `Hi ${greetingName(name)}, we replied`,
        intro: `There is a new response in your conversation about “${subject}”.`,
        action: "Read full reply",
      };

  await deliver(config, {
    from: sender("ForexTestLab Support", config.from),
    to: email,
    replyTo: config.to,
    subject: copy.subject,
    text: [
      `Hi ${greetingName(name)},`,
      "",
      copy.lead,
      preview,
      "",
      `Open your support inbox: ${siteUrl()}/app/support`,
    ].join("\n"),
    html: renderBrandEmail({
      preheader: copy.preheader,
      eyebrow: copy.eyebrow,
      title: copy.title,
      intro: copy.intro,
      contentHtml: `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f7fafc;border:1px solid #e1e9ef;border-radius:12px">
          <tr><td class="block" style="padding:20px 22px">
            <p style="margin:0 0 10px;font-family:Arial,sans-serif;font-size:15px;line-height:23px;font-weight:700;color:#142433">${safeSubject}</p>
            <p style="margin:0;font-family:Arial,sans-serif;font-size:15px;line-height:25px;color:#344a5a">${safePreview}</p>
          </td></tr>
        </table>`,
      action: {
        label: copy.action,
        href: `${siteUrl()}/app/support`,
      },
    }),
  });
}

/**
 * Reply to a conversation that arrived through email.
 *
 * Email customers should receive the answer itself, not the widget
 * notification that asks an app user to open a second inbox.
 */
export async function sendSupportEmailReply({
  email,
  name,
  subject,
  body,
  inReplyTo,
  mailbox,
}: {
  email: string;
  name: string;
  subject: string;
  body: string;
  /**
   * The customer's latest Message-ID, in header form. Naming it makes their
   * mail client thread our answer, and their next reply references it, which is
   * how the inbound webhook finds this conversation again.
   */
  inReplyTo?: string | null;
  /** The company mailbox the thread belongs to; the reply comes from it. */
  mailbox?: { address: string; name: string };
}): Promise<void> {
  const config = getSmtpConfig();
  const emailSubject = /^re\s*:/i.test(subject) ? subject : `Re: ${subject}`;
  const safeBody = escapeHtml(body).replace(/\r?\n/g, "<br>");
  const signature = mailbox?.name ?? "ForexTestLab Support";

  await deliver(config, {
    from: mailbox ? `${mailbox.name} <${mailbox.address}>` : sender("ForexTestLab Support", config.from),
    to: email,
    replyTo: mailbox?.address ?? config.to,
    subject: emailSubject,
    ...(inReplyTo ? { headers: { "In-Reply-To": inReplyTo, References: inReplyTo } } : {}),
    text: [
      `Hi ${greetingName(name)},`,
      "",
      body,
      "",
      "Kind regards,",
      signature,
    ].join("\n"),
    html: renderBrandEmail({
      // A personal email: no banner or headline repeating the subject line,
      // and the inbox preview shows the start of the message itself.
      preheader: body.slice(0, 140),
      eyebrow: "",
      closing: signature,
      title: "",
      intro: `Hi ${greetingName(name)},`,
      contentHtml: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:25px;color:#344a5a">${safeBody}</div>`,
    }),
  });
}

/** Send a support email without creating a customer-facing chat thread. */
export async function sendDirectSupportEmail({
  email,
  name,
  subject,
  body,
  mailbox,
}: {
  email: string;
  name: string;
  subject: string;
  body: string;
  /** The company mailbox to send as; the answer comes back to that mailbox. */
  mailbox?: { address: string; name: string };
}): Promise<void> {
  const config = getSmtpConfig();
  const safeBody = escapeHtml(body).replace(/\r?\n/g, "<br>");
  const signature = mailbox?.name ?? "ForexTestLab Support";
  await deliver(config, {
    from: mailbox ? `${mailbox.name} <${mailbox.address}>` : sender("ForexTestLab Support", config.from),
    to: email,
    replyTo: mailbox?.address ?? config.to,
    subject,
    text: [`Hi ${greetingName(name)},`, "", body, "", signature].join("\n"),
    html: renderBrandEmail({
      preheader: body.slice(0, 140),
      eyebrow: "",
      closing: signature,
      title: "",
      intro: `Hi ${greetingName(name)},`,
      contentHtml: `<p style="margin:0;font-family:Arial,sans-serif;font-size:15px;line-height:25px;color:#344a5a">${safeBody}</p>`,
    }),
  });
}

export function feedbackEmailContent(name: string, subject: string, body: string, unsubscribeUrl: string) {
  const footer = `Stop receiving feedback requests: ${unsubscribeUrl}`;
  return {
    text: [`Hi ${greetingName(name)},`, "", body, "", "ForexTestLab", "", footer].join("\n"),
    html: renderBrandEmail({
      preheader: subject,
      eyebrow: "Help improve ForexTestLab",
      title: subject,
      intro: `Hi ${greetingName(name)},`,
      contentHtml: `<p style="font-size:15px;line-height:25px">${escapeHtml(body).replace(/\r?\n/g, "<br>")}</p><p style="margin-top:28px;font-size:12px"><a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe from feedback requests</a></p>`,
      closing: "ForexTestLab",
    }),
  };
}

export async function sendFeedbackEmail(input: {
  email: string; name: string; subject: string; body: string; token: string;
}) {
  const config = getSmtpConfig();
  const url = `${siteUrl()}/email/unsubscribe/${encodeURIComponent(input.token)}`;
  await deliver(config, {
    from: sender("ForexTestLab", config.from), to: input.email,
    replyTo: config.to, subject: input.subject,
    ...feedbackEmailContent(input.name, input.subject, input.body, url),
    headers: { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });
}

export async function sendOperationalAlert({
  status,
  summary,
  details,
}: {
  status: "failed" | "degraded" | "recovered";
  summary: string;
  details: string[];
}): Promise<void> {
  const config = getSmtpConfig();
  const safeDetails = details
    .map((detail) => `<li style="margin:0 0 8px">${escapeHtml(detail)}</li>`)
    .join("");
  await deliver(config, {
    from: sender("ForexTestLab Monitor", config.from),
    to: process.env.OPERATIONS_ALERT_EMAIL?.trim() || teamMailbox(config),
    replyTo: config.to,
    subject: `[ForexTestLab ${status.toUpperCase()}] ${summary}`,
    text: [summary, "", ...details, "", `${siteUrl()}/admin/operations`].join(
      "\n",
    ),
    html: renderBrandEmail({
      preheader: summary,
      eyebrow:
        status === "recovered" ? "Service recovered" : "Operations alert",
      title: summary,
      intro:
        status === "recovered"
          ? "All monitored services are healthy again."
          : "ForexTestLab needs operational attention.",
      contentHtml: `<ul class="list" style="margin:0;padding:18px 22px 10px 40px;background:#f7fafc;border:1px solid #e1e9ef;border-radius:12px;font-family:Arial,sans-serif;font-size:14px;line-height:22px;color:#344a5a">${safeDetails}</ul>`,
      action: {
        label: "Open operations dashboard",
        href: `${siteUrl()}/admin/operations`,
      },
      closing: "ForexTestLab Monitor",
    }),
  });
}
