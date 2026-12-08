import {
  sendEmail,
  sendCalendarEventNotification,
  sendTaskNotification,
  sendHabitReminderNotification,
  sendGitHubReportNotification,
} from "../services/emailService.ts";

export async function handleEmailRoute(req: Request, path: string): Promise<Response> {
  // POST /api/email/send-test or /email/send-test
  if (path === "/send-test" && req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const { recipientEmail } = body;
      if (!recipientEmail) {
        return new Response(JSON.stringify({ success: false, error: "recipientEmail is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const result = await sendEmail({
        to: recipientEmail,
        toName: "Developer",
        subject: "GitLytics - Brevo Email Connection Verification",
        htmlContent: `
          <div style="font-family: -apple-system, sans-serif; max-width: 500px; margin: 0 auto; background: #0d0d0f; color: #e2e8f0; border-radius: 14px; padding: 24px; border: 1px solid #27272b;">
            <h2 style="color: #4FC3F7; margin-top: 0;">⚡ Brevo Email Connected!</h2>
            <p style="font-size: 14px; color: #cbd5e1; line-height: 1.5;">
              Your Brevo transactional email integration for <strong>GitLytics</strong> is active and connected.
            </p>
            <div style="background: #161619; padding: 12px; border-radius: 8px; border: 1px solid #27272b; font-size: 12px; color: #A5D6A7;">
              ✔ Instant notifications enabled for Calendar Events<br/>
              ✔ Instant notifications enabled for Kanban Tasks<br/>
              ✔ Habit Tracker daily fill reminders<br/>
              ✔ On-demand GitHub Analytics email reports
            </div>
            <p style="font-size: 11px; color: #64748b; margin-bottom: 0; margin-top: 16px;">
              Target Email: ${recipientEmail} | Sent via GitLytics API
            </p>
          </div>
        `,
      });

      if (result.success) {
        return new Response(
          JSON.stringify({
            success: true,
            message: `Test email sent successfully to ${recipientEmail}`,
            messageId: result.messageId,
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: false, error: result.error }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error sending test email:", err.message);
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/email/send-dummy-calendar
  if (path === "/send-dummy-calendar" && req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const {
        recipientEmail,
        leadTimeShort = "15_min",
        leadTimeDays = "1_day"
      } = body;
      if (!recipientEmail) {
        return new Response(JSON.stringify({ success: false, error: "recipientEmail is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const dummyEvent = {
        title: "Sprint Planning & Architecture Sync",
        event_date: "2026-08-27",
        start_time: "10:00 AM",
        end_time: "11:30 AM",
        description: "Review Q3 roadmap, assign backend tasks, and align on API schema updates.",
      };

      const shortLabel = leadTimeShort !== "disabled" ? `${leadTimeShort.replace("_", " ")} before` : "short-term disabled";
      const daysLabel = leadTimeDays !== "disabled" ? `${leadTimeDays.replace("_", " ")} before` : "advance notice disabled";
      const leadTimeLabel = `${shortLabel} & ${daysLabel}`;

      const result = await sendCalendarEventNotification(dummyEvent, recipientEmail, leadTimeLabel);
      if (result.success) {
        return new Response(
          JSON.stringify({
            success: true,
            message: `Dummy calendar reminder sent to ${recipientEmail}`,
            messageId: result.messageId,
            event: dummyEvent,
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: false, error: result.error }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error sending dummy calendar reminder:", err.message);
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/email/send-dummy-task
  if (path === "/send-dummy-task" && req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const { recipientEmail } = body;
      if (!recipientEmail) {
        return new Response(JSON.stringify({ success: false, error: "recipientEmail is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const dummyTask = {
        title: "Deploy Brevo Email Notification Microservice",
        due_date: "2026-08-28",
        priority: "high",
        tags: ["backend", "email", "production"],
      };

      const result = await sendTaskNotification(dummyTask, recipientEmail);
      if (result.success) {
        return new Response(
          JSON.stringify({
            success: true,
            message: `Dummy task reminder sent to ${recipientEmail}`,
            messageId: result.messageId,
            task: dummyTask,
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: false, error: result.error }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error sending dummy task reminder:", err.message);
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/email/send-habit-reminder
  if (path === "/send-habit-reminder" && req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const {
        recipientEmail,
        habits = [],
        completedCount,
        totalCount,
      } = body;
      if (!recipientEmail) {
        return new Response(JSON.stringify({ success: false, error: "recipientEmail is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const habitsList =
        habits.length > 0
          ? habits
          : [
              { name: "Sleep 7 hrs", emoji: "😴", done: true },
              { name: "3L Water", emoji: "💧", done: true },
              { name: "10,000 Steps", emoji: "🚶", done: false },
              { name: "Workout 30 mins", emoji: "💪", done: false },
              { name: "Read Documentation", emoji: "📖", done: false },
            ];

      const cCount =
        completedCount !== undefined ? completedCount : habitsList.filter((h: any) => h.done).length;
      const tCount = totalCount !== undefined ? totalCount : habitsList.length;

      const result = await sendHabitReminderNotification({
        habits: habitsList,
        completedCount: cCount,
        totalCount: tCount,
        recipientEmail,
      });

      if (result.success) {
        return new Response(
          JSON.stringify({
            success: true,
            message: `Habit tracker reminder sent to ${recipientEmail}`,
            messageId: result.messageId,
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: false, error: result.error }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error sending habit reminder email:", err.message);
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // POST /api/email/send-github-report
  if (path === "/send-github-report" && req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const {
        username = "Developer",
        profile = {},
        repos = [],
        commits = [],
        summary = "",
        recipientEmail,
      } = body;
      if (!recipientEmail) {
        return new Response(JSON.stringify({ success: false, error: "recipientEmail is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const result = await sendGitHubReportNotification({
        username,
        profile,
        repos,
        commits,
        summary,
        recipientEmail,
      });

      if (result.success) {
        return new Response(
          JSON.stringify({
            success: true,
            message: `GitHub report sent successfully to ${recipientEmail}`,
            messageId: result.messageId,
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: false, error: result.error }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error sending GitHub report email:", err.message);
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  return new Response(JSON.stringify({ error: "Not Found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
