import User from "../models/User.js";

const providerError = (message) => {
  const error = new Error(message);
  error.status = 503;
  return error;
};

async function postJson(url, headers, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || data.error?.message || `Notification provider returned HTTP ${response.status}.`);
    error.status = 502;
    throw error;
  }
  return data;
}

export async function sendEmail(to, subject, text) {
  if (!process.env.RESEND_API_KEY || !process.env.NOTIFICATION_FROM_EMAIL) {
    throw providerError("Email delivery is not configured.");
  }
  return postJson(
    "https://api.resend.com/emails",
    { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    { from: process.env.NOTIFICATION_FROM_EMAIL, to: [to], subject, text }
  );
}

export async function sendNotification(user, type, subject, message) {
  if (type === "in_app") return { providerReference: "" };

  if (type === "email") {
    if (!user.email) throw providerError("This customer has no email address on file.");
    const data = await sendEmail(user.email, subject || "RIHLA Global update", message);
    return { providerReference: data.id || "" };
  }

  if (type === "sms") {
    const { BIRD_API_TOKEN, BIRD_SMS_FROM, BIRD_API_REGION = "us1" } = process.env;
    if (!BIRD_API_TOKEN || !BIRD_SMS_FROM) {
      throw providerError("Bird SMS delivery is not configured.");
    }
    if (!user.phone) throw providerError("This customer has no phone number on file.");
    const data = await postJson(
      `https://${BIRD_API_REGION}.platform.bird.com/v1/sms/messages`,
      { Authorization: `Bearer ${BIRD_API_TOKEN}` },
      {
        to: user.phone,
        from: BIRD_SMS_FROM,
        text: message,
        category: process.env.BIRD_SMS_CATEGORY || "authentication",
      }
    );
    return { providerReference: data.id || data.message_id || "" };
  }

  if (type === "whatsapp") {
    const { WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE_NAME } = process.env;
    if (!WHATSAPP_ACCESS_TOKEN || !WHATSAPP_PHONE_NUMBER_ID || !WHATSAPP_TEMPLATE_NAME) {
      throw providerError("WhatsApp notifications require an approved template and configured credentials.");
    }
    if (!user.phone) throw providerError("This customer has no phone number on file.");
    const data = await postJson(
      `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_API_VERSION || "v21.0"}/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
      { Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}` },
      {
        messaging_product: "whatsapp",
        to: user.phone.replace(/[^\d]/g, ""),
        type: "template",
        template: {
          name: WHATSAPP_TEMPLATE_NAME,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en" },
          components: [{
            type: "body",
            parameters: [{ type: "text", text: message.slice(0, 1024) }],
          }],
        },
      }
    );
    return { providerReference: data.messages?.[0]?.id || "" };
  }

  throw providerError("The requested notification channel is not supported.");
}

export function getAutomaticNotificationTypes(user) {
  const types = ["in_app"];
  const preferences = user?.notificationPreferences || {};

  for (const type of ["email", "sms", "whatsapp"]) {
    if (preferences[type] === true) types.push(type);
  }

  return types;
}

export async function sendAutomaticNotification(user, subject, message, category = "") {
  if (!user?._id) return [];
  if (category && user.notificationPreferences?.[category] === false) return [];

  const cleanSubject = String(subject || "RIHLA Global update").trim().slice(0, 200);
  const cleanMessage = String(message || "").trim().slice(0, 4000);
  if (!cleanMessage) return [];

  const entries = await Promise.all(
    getAutomaticNotificationTypes(user).map(async (type) => {
      const entry = {
        type,
        subject: cleanSubject,
        message: cleanMessage,
        status: "queued",
        providerReference: "",
        createdAt: new Date(),
      };

      try {
        const delivery = await sendNotification(user, type, cleanSubject, cleanMessage);
        entry.status = "sent";
        entry.providerReference = delivery.providerReference || "";
      } catch (error) {
        entry.status = "failed";
        console.error(`Automatic ${type} notification failed for user ${user._id}:`, error);
      }

      return entry;
    })
  );

  try {
    await User.findByIdAndUpdate(user._id, {
      $push: {
        notificationHistory: {
          $each: entries,
          $slice: -100,
        },
      },
    });
  } catch (error) {
    console.error(`Unable to record automatic notifications for user ${user._id}:`, error);
  }

  return entries;
}
