const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export interface SendEmailOptions {
  to?: string;
  toName?: string;
  subject: string;
  htmlContent?: string;
  textContent?: string;
}

/**
 * Generic email sender function using Brevo REST API v3
 */
export async function sendEmail({
  to,
  toName = "Developer",
  subject,
  htmlContent,
  textContent,
}: SendEmailOptions) {
  const apiKey = (
    Deno.env.get("BREVO_API") ||
    Deno.env.get("BREVO_API_KEY") ||
    ""
  ).trim();
  const senderEmail = (Deno.env.get("BREVO_SENDER_MAIL") || "notifications@gitlytics.app").trim();
  const senderName = (Deno.env.get("BREVO_SENDER_NAME") || "GitLytics").trim();

  if (!to) {
    console.warn("[Brevo] Cannot send email: recipient address is required.");
    return { success: false, error: "Recipient email address is required" };
  }

  if (!apiKey) {
    console.warn("BREVO_API is not configured in server environment.");
    return { success: false, error: "BREVO_API key missing" };
  }

  try {
    const response = await fetch(BREVO_URL, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to, name: toName }],
        subject,
        htmlContent: htmlContent || `<p>${textContent || subject}</p>`,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`Brevo Email API error ${response.status}:`, errText);
      let parsedMsg = errText;
      try {
        const parsed = JSON.parse(errText);
        parsedMsg = parsed.message || errText;
      } catch {}
      return { success: false, status: response.status, error: parsedMsg };
    }

    const data = await response.json();
    console.log("Brevo Email Sent Successfully! MessageID:", data.messageId);
    return { success: true, messageId: data.messageId };
  } catch (err: any) {
    console.error("Failed to send email via Brevo:", err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Send Calendar Event Notification Email
 */
export async function sendCalendarEventNotification(event: any, recipientEmail?: string, leadTimeLabel = "") {
  if (!recipientEmail) {
    return { success: false, error: "Recipient email address is required" };
  }
  const title = event.title || "New Event";
  const dateStr = event.event_date || "Today";
  const timeStr = event.start_time
    ? (event.end_time ? `${event.start_time} - ${event.end_time}` : event.start_time)
    : "All Day";
  const desc = event.description || "No description provided.";

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #0d0d0f; color: #e2e8f0; border-radius: 16px; overflow: hidden; border: 1px solid #27272b;">
      <div style="background: linear-gradient(135deg, #5E6AD2, #4FC3F7); padding: 24px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700;">📅 Calendar Event Reminder</h1>
        <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0 0; font-size: 13px;">GitLytics Calendar & Planner Notification</p>
      </div>
      <div style="padding: 24px;">
        <div style="background: #161619; border: 1px solid #27272b; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
          <h2 style="color: #4FC3F7; margin: 0 0 12px 0; font-size: 18px;">${title}</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="color: #64748b; padding: 6px 0; width: 120px; font-weight: 600;">Date:</td>
              <td style="color: #ffffff; padding: 6px 0;">${dateStr}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 6px 0; font-weight: 600;">Time:</td>
              <td style="color: #A5D6A7; padding: 6px 0;">${timeStr}</td>
            </tr>
            ${leadTimeLabel ? `
            <tr>
              <td style="color: #64748b; padding: 6px 0; font-weight: 600;">Alert Timing:</td>
              <td style="color: #4FC3F7; padding: 6px 0; font-weight: 600;">${leadTimeLabel}</td>
            </tr>
            ` : ""}
            <tr>
              <td style="color: #64748b; padding: 6px 0; font-weight: 600;">Details:</td>
              <td style="color: #cbd5e1; padding: 6px 0;">${desc}</td>
            </tr>
          </table>
        </div>
        <p style="font-size: 12px; color: #64748b; text-align: center; margin: 0;">Sent via GitLytics Automated Brevo Integration</p>
      </div>
    </div>
  `;

  const subject = leadTimeLabel
    ? `📅 Event Reminder (${leadTimeLabel}): ${title} (${dateStr})`
    : `📅 Scheduled Event: ${title} (${dateStr})`;

  return sendEmail({
    to: recipientEmail,
    subject,
    htmlContent,
  });
}

/**
 * Send Task Notification Email
 */
export async function sendTaskNotification(task: any, recipientEmail?: string) {
  if (!recipientEmail) {
    return { success: false, error: "Recipient email address is required" };
  }
  const title = task.title || "New Task";
  const dueDate = task.due_date || task.dueDate || "Today";
  const priority = (task.priority || "medium").toUpperCase();
  const tags = Array.isArray(task.tags) ? task.tags.join(", ") : task.tags || "General";

  const priorityColor =
    priority === "HIGH" ? "#EF9A9A" : priority === "MEDIUM" ? "#FFAB40" : "#A5D6A7";

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #0d0d0f; color: #e2e8f0; border-radius: 16px; overflow: hidden; border: 1px solid #27272b;">
      <div style="background: linear-gradient(135deg, #CE93D8, #EF9A9A); padding: 24px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700;">✅ New Task Added to Board</h1>
        <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0 0; font-size: 13px;">GitLytics Kanban Task Notification</p>
      </div>
      <div style="padding: 24px;">
        <div style="background: #161619; border: 1px solid #27272b; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
          <h2 style="color: #ffffff; margin: 0 0 12px 0; font-size: 18px;">${title}</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="color: #64748b; padding: 6px 0; width: 100px; font-weight: 600;">Priority:</td>
              <td style="color: ${priorityColor}; padding: 6px 0; font-weight: 700;">${priority}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 6px 0; font-weight: 600;">Due Date:</td>
              <td style="color: #ffffff; padding: 6px 0;">${dueDate}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 6px 0; font-weight: 600;">Tags:</td>
              <td style="color: #4FC3F7; padding: 6px 0;">${tags}</td>
            </tr>
          </table>
        </div>
        <p style="font-size: 12px; color: #64748b; text-align: center; margin: 0;">Sent via GitLytics Automated Brevo Integration</p>
      </div>
    </div>
  `;

  return sendEmail({
    to: recipientEmail,
    subject: `✅ New Task: ${title} [${priority} Priority]`,
    htmlContent,
  });
}

/**
 * Send Habit Tracker Daily Reminder Email
 */
export async function sendHabitReminderNotification({
  habits = [],
  completedCount = 0,
  totalCount = 0,
  recipientEmail,
}: {
  habits?: any[];
  completedCount?: number;
  totalCount?: number;
  recipientEmail?: string;
}) {
  if (!recipientEmail) {
    return { success: false, error: "Recipient email address is required" };
  }
  const habitItemsHtml = habits
    .map(
      (h) => `
    <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: #161619; border: 1px solid #27272b; border-radius: 8px; margin-bottom: 8px;">
      <span style="color: #ffffff; font-size: 14px; font-weight: 600;">${h.emoji || "⭐"} ${h.name}</span>
      <span style="font-size: 11px; padding: 3px 8px; border-radius: 99px; background: ${
        h.done ? "rgba(165,214,167,0.15)" : "rgba(239,154,154,0.15)"
      }; color: ${h.done ? "#A5D6A7" : "#EF9A9A"}; border: 1px solid ${
        h.done ? "rgba(165,214,167,0.3)" : "rgba(239,154,154,0.3)"
      };">
        ${h.done ? "✓ Completed" : "✎ To Be Filled"}
      </span>
    </div>
  `
    )
    .join("");

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #0d0d0f; color: #e2e8f0; border-radius: 16px; overflow: hidden; border: 1px solid #27272b;">
      <div style="background: linear-gradient(135deg, #4FC3F7, #5E6AD2); padding: 24px; text-align: center;">
        <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700;">⚡ Habit Tracker Daily Reminder</h1>
        <p style="color: rgba(255,255,255,0.85); margin: 6px 0 0 0; font-size: 13px;">Don't break your streak! Remember to fill today's habit log.</p>
      </div>
      <div style="padding: 24px;">
        <div style="background: #161619; border: 1px solid #27272b; border-radius: 12px; padding: 18px; margin-bottom: 20px; text-align: center;">
          <div style="font-size: 28px; font-weight: 800; color: #4FC3F7; margin-bottom: 4px;">${completedCount} / ${totalCount}</div>
          <div style="font-size: 12px; color: #94a3b8; font-weight: 600;">Daily Habits Logged Today</div>
        </div>

        <div style="margin-bottom: 20px;">
          <h3 style="color: #ffffff; font-size: 14px; margin: 0 0 12px 0;">Today's Habit Checklist:</h3>
          ${habitItemsHtml}
        </div>

        <p style="font-size: 12px; color: #64748b; text-align: center; margin: 0;">Sent via GitLytics Automated Brevo Habit Tracker Reminder</p>
      </div>
    </div>
  `;

  return sendEmail({
    to: recipientEmail,
    subject: `⚡ Daily Habit Reminder: ${completedCount}/${totalCount} Completed Today`,
    htmlContent,
  });
}

/**
 * Send GitHub Analytics Report Email
 */
export async function sendGitHubReportNotification({
  username = "Developer",
  profile = {},
  repos = [],
  commits = [],
  summary = "",
  recipientEmail,
}: {
  username?: string;
  profile?: any;
  repos?: any[];
  commits?: any[];
  summary?: string;
  recipientEmail?: string;
}) {
  if (!recipientEmail) {
    return { success: false, error: "Recipient email address is required" };
  }
  const repoListHtml = repos
    .slice(0, 5)
    .map(
      (r) => `
    <tr style="border-bottom: 1px solid #27272b;">
      <td style="padding: 10px; color: #4FC3F7; font-weight: 600;">${r.name}</td>
      <td style="padding: 10px; color: #94a3b8;">${r.language || "N/A"}</td>
      <td style="padding: 10px; color: #FFAB40;">★ ${r.stars || 0}</td>
    </tr>
  `
    )
    .join("");

  const commitListHtml = commits
    .slice(0, 5)
    .map(
      (c) => `
    <li style="margin-bottom: 8px; color: #cbd5e1;">
      <strong style="color: #ffffff;">${c.message}</strong> 
      <span style="color: #64748b; font-size: 12px;">(${new Date(c.date).toLocaleDateString()})</span>
    </li>
  `
    )
    .join("");

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 650px; margin: 0 auto; background: #0d0d0f; color: #e2e8f0; border-radius: 16px; overflow: hidden; border: 1px solid #27272b;">
      <div style="background: linear-gradient(135deg, #000000, #161619); padding: 28px; text-align: center; border-bottom: 1px solid #27272b;">
        <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800;">🚀 GitLytics Developer Activity Report</h1>
        <p style="color: #4FC3F7; margin: 6px 0 0 0; font-size: 14px;">Report generated for @${username}</p>
      </div>
      <div style="padding: 24px;">
        
        ${
          summary
            ? `
        <div style="background: rgba(94, 106, 210, 0.12); border: 1px solid rgba(94, 106, 210, 0.3); border-radius: 12px; padding: 18px; margin-bottom: 24px;">
          <h3 style="color: #CE93D8; margin: 0 0 8px 0; font-size: 15px;">✨ AI Productivity Insights</h3>
          <p style="color: #e2e8f0; margin: 0; font-size: 14px; line-height: 1.5;">${summary}</p>
        </div>
        `
            : ""
        }

        <div style="margin-bottom: 24px;">
          <h3 style="color: #ffffff; font-size: 16px; margin: 0 0 12px 0;">📦 Top Repositories (${repos.length} total)</h3>
          <table style="width: 100%; border-collapse: collapse; background: #161619; border-radius: 10px; overflow: hidden; font-size: 13px;">
            <thead>
              <tr style="background: #27272b; color: #94a3b8; text-align: left;">
                <th style="padding: 10px;">Repository</th>
                <th style="padding: 10px;">Language</th>
                <th style="padding: 10px;">Stars</th>
              </tr>
            </thead>
            <tbody>
              ${repoListHtml || '<tr><td colspan="3" style="padding: 12px; text-align: center; color: #64748b;">No public repositories found.</td></tr>'}
            </tbody>
          </table>
        </div>

        ${
          commits.length > 0
            ? `
        <div style="margin-bottom: 24px;">
          <h3 style="color: #ffffff; font-size: 16px; margin: 0 0 12px 0;">📝 Recent Commits</h3>
          <ul style="padding-left: 20px; margin: 0; font-size: 13px;">
            ${commitListHtml}
          </ul>
        </div>
        `
            : ""
        }

        <p style="font-size: 12px; color: #64748b; text-align: center; margin-top: 24px;">Sent via GitLytics Automated Brevo Email Integration</p>
      </div>
    </div>
  `;

  return sendEmail({
    to: recipientEmail,
    subject: `🚀 GitLytics Daily GitHub Report - @${username}`,
    htmlContent,
  });
}
