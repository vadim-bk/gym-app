import type { PhoneData } from "../storage/types.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function formatCloudSaved(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}.${month}.${year}, ${hours}:${minutes}`;
}

function waitedMoreThanThreeDays(isoDay: string, now: Date): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (match === null) return false;
  const started = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - started.getTime()) / DAY_MS);
  return days > 3;
}

export function CloudLines({ data, now }: { data: PhoneData; now: Date }) {
  const saved = data.cloudSavedAt === null ? null : formatCloudSaved(data.cloudSavedAt);
  const waiting = data.outbox.some((item) => waitedMoreThanThreeDays(item.queuedOn ?? item.body.date, now));
  const notice = data.restoreNotice;
  if (saved === null && !waiting && !data.keyRejected && notice === null) return null;

  return (
    <>
      {notice !== null ? (
        <p className="home-line">
          Відновлено: {notice.workoutCount} Тренування, наступне: Тренування {notice.nextWorkoutLabel} програми{" "}
          {notice.programName}
        </p>
      ) : null}
      {saved !== null ? <p className="home-line">Збережено в хмарі: {saved}</p> : null}
      {waiting ? <p className="home-warning">Не збережено в хмарі понад 3 дні.</p> : null}
      {data.keyRejected ? <p className="home-warning">Ключ відхилено.</p> : null}
    </>
  );
}
