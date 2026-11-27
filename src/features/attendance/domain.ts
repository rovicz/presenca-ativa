export type Status = "PRESENT" | "ABSENT" | "CERTIFICATE";
export type Subject = {
  id: string;
  name: string;
  total: number;
  limit: number;
  certificateCounts: boolean;
  color: string;
  slots: Slot[];
};
export type Slot = {
  id: string;
  day: number;
  start: string;
  end: string;
  hours: number;
  room: string;
};
export type Session = {
  id: string;
  subjectId: string;
  date: string;
  start: string;
  end: string;
  hours: number;
  room: string;
  cancelled?: boolean;
  status?: Status;
  history?: Status[];
};
export type Semester = { name: string; start: string; end: string };
export type Data = {
  semester: Semester;
  subjects: Subject[];
  sessions: Session[];
  threshold: number;
  reminders: boolean;
};
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function ended(s: Session, now = new Date()) {
  return new Date(`${s.date}T${s.end}:00`) <= now;
}
export function metrics(
  subject: Subject,
  sessions: Session[],
  threshold = 25,
  now = new Date(),
) {
  const eligible = sessions.filter(
    (s) =>
      s.subjectId === subject.id && !s.cancelled && ended(s, now) && s.status,
  );
  const counted = eligible.filter(
    (s) => s.status !== "CERTIFICATE" || subject.certificateCounts,
  );
  const hours = counted.reduce((a, s) => a + s.hours, 0);
  const absent = counted
    .filter((s) => s.status !== "PRESENT")
    .reduce((a, s) => a + s.hours, 0);
  const remaining = subject.limit - absent;
  return {
    hours,
    absent,
    remaining,
    frequency: hours ? (100 * (hours - absent)) / hours : null,
    risk:
      remaining < 0
        ? "Ultrapassado"
        : remaining === 0
          ? "Esgotado"
          : (remaining / subject.limit) * 100 <= threshold
            ? "Atenção"
            : "Em dia",
  };
}
export const labels: Record<Status, string> = {
  PRESENT: "Presença",
  ABSENT: "Falta",
  CERTIFICATE: "Atestado",
};

export const empty: Data = {
  semester: { name: "", start: "", end: "" },
  subjects: [],
  sessions: [],
  threshold: 25,
  reminders: false,
};

export function generate(subject: Subject, semester: Semester): Session[] {
  if (!semester.start || !semester.end || !subject.slots.length) return [];
  const start = new Date(semester.start + "T12:00");
  const end = new Date(semester.end + "T12:00");
  const sessions: Session[] = [];
  for (const date = start; date <= end; date.setDate(date.getDate() + 1)) {
    for (const slot of subject.slots) {
      if (slot.day !== date.getDay()) continue;
      const day = localDate(date);
      sessions.push({
        id: `${subject.id}:${slot.id}:${day}`,
        subjectId: subject.id,
        date: day,
        start: slot.start,
        end: slot.end,
        hours: slot.hours,
        room: slot.room,
      });
    }
  }
  return sessions;
}

export function reconcile(data: Data): Data {
  const previous = new Map(
    data.sessions.map((session) => [session.id, session]),
  );
  const sessions = data.subjects
    .flatMap((subject) => generate(subject, data.semester))
    .map((session) => {
      const existing = previous.get(session.id);
      previous.delete(session.id);
      return existing
        ? {
            ...session,
            status: existing.status,
            history: existing.history,
            cancelled: existing.cancelled,
          }
        : session;
    });
  const subjects = new Set(data.subjects.map((subject) => subject.id));
  for (const session of previous.values()) {
    if (
      subjects.has(session.subjectId) &&
      (session.status || session.cancelled)
    )
      sessions.push(session);
  }
  return { ...data, sessions };
}
