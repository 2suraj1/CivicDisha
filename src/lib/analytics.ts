
export type CivicEventName =
  | "session_started"
  | "language_selected"
  | "service_selected"
  | "guidance_completed"
  | "token_booking_started"
  | "token_booking_completed"
  | "feedback_submitted";

export type CivicEvent = {
  eventId: string;
  eventName: CivicEventName;
  timestamp: string;
  sessionId: string;
  properties: Record<string, string | number | boolean>;
};

const STORAGE_KEY = "civicdisha_analytics_events_v1";
const SESSION_KEY = "civicdisha_analytics_session_v1";
const MAX_EVENTS = 5000;

function createId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getSessionId(): string {
  let sessionId = sessionStorage.getItem(SESSION_KEY);

  if (!sessionId) {
    sessionId = createId();
    sessionStorage.setItem(SESSION_KEY, sessionId);
  }

  return sessionId;
}

export function trackEvent(
  eventName: CivicEventName,
  properties: Record<string, string | number | boolean> = {}
): void {
  if (typeof window === "undefined") return;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const events: CivicEvent[] = stored ? JSON.parse(stored) : [];

    const event: CivicEvent = {
      eventId: createId(),
      eventName,
      timestamp: new Date().toISOString(),
      sessionId: getSessionId(),
      properties,
    };

    events.push(event);

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(events.slice(-MAX_EVENTS))
    );
  } catch (error) {
    console.error("CivicDisha analytics error:", error);
  }
}

export function getAnalyticsEvents(): CivicEvent[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export function clearAnalyticsEvents(): void {
  if (typeof window === "undefined") return;

  localStorage.removeItem(STORAGE_KEY);
}
