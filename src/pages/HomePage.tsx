import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { LargeTitle } from "../components/LargeTitle";
import { collapseBack, expandFrom, expandSourceOf } from "../lib/expandTransition";
import { loadSchedule, setAttendance, updateCourseEvent } from "../services/storage/scheduleRepository";
import { loadSettings, saveSettings } from "../services/storage/settingsRepository";
import { useNow } from "../hooks/useNow";
import { useClassReminders } from "../hooks/useClassReminders";
import { useFocusTimer } from "../hooks/useFocusTimer";
import { AttendancePrompt } from "../components/AttendancePrompt";
import { ClassProgressRing } from "../components/ClassProgressRing";
import { NextClassRing } from "../components/NextClassRing";
import { SemesterReviewStory } from "../components/SemesterReviewStory";
import { SemesterSkyline } from "../components/SemesterSkyline";
import { SemesterPassport } from "../components/SemesterPassport";
import { buildPassport, type Passport } from "../services/passport/passportData";
import { buildSkyline, type Skyline } from "../services/skyline/skylineData";
import { UpcomingEvents } from "../components/UpcomingEvents";
import { ExamCountdown } from "../components/ExamCountdown";
import { ExamPrepSheet } from "../components/ExamPrepSheet";
import { HomeSky } from "../components/HomeSky";
import { useSky } from "../hooks/useSky";
import { FocusCard } from "../components/FocusCard";
import { FocusGarden } from "../components/FocusGarden";
import { courseColorIndex } from "../services/focus/garden";
import { FocusSetupSheet } from "../components/FocusSetupSheet";
import { FocusTimerOverlay } from "../components/FocusTimerOverlay";
import { WeeklyTimetable } from "../components/WeeklyTimetable";
import { RollingNumber } from "../components/RollingNumber";
import { EntryCard } from "../components/EntryCard";
import { StreakFlame } from "../components/StreakFlame";
import { StreakSheet } from "../components/StreakSheet";
import { launchFireworks } from "../lib/fireworks";
import { AwardCeremony } from "../components/AwardCeremony";
import { useStampedTickets } from "../hooks/useStampedTickets";
import { useAwardQueue } from "../hooks/useAwardQueue";
import { badgeProgress, reachedLevels } from "../services/achievements/achievements";
import { streakWeek, classStreak } from "../services/achievements/classStreak";
import { recordAchievements, removeAttendance, setMood } from "../services/storage/scheduleRepository";
import { buildMoodJournal, type MoodJournal } from "../services/mood/moodJournal";
import { MoodJournalView } from "../components/MoodJournalView";
import { SemesterMapView } from "../components/SemesterMapView";
import { buildSemesterMap, type SemesterMap } from "../services/semesterMap/semesterMap";
import { formatDateRange } from "../lib/formatDate";
import { WeeklyReviewCard } from "../components/WeeklyReviewCard";
import { DepartureBoard } from "../components/DepartureBoard";
import { buildWeeklyReview, isWeeklyReviewDay } from "../services/scheduling/weeklyReview";
import type { Course, PrepItem } from "../schema/course";
import type { AttendanceStatus, Mood, Schedule } from "../schema/schedule";
import type { AppSettings } from "../schema/settings";
import { getExamCountdown, getHomeEvents, type ScheduledEvent } from "../services/scheduling/events";
import { toDateKey } from "../services/scheduling/dateKey";
import {
  findCurrentOccurrence,
  formatDurationWithSeconds,
  formatOccurrenceDay,
  getNextOccurrence,
  formatDuration,
  getOccurrencesForDate,
  isClassSoon,
  waitStart,
  type CourseOccurrence,
} from "../services/scheduling/nextClass";
import { getHolidayCountdown, getSemesterStatus } from "../services/scheduling/semester";
import {
  attendanceKey,
  listCoursesNearLimit,
  listUnmarkedClasses,
  trackingStartKey,
} from "../services/scheduling/attendance";
import { buildSemesterReview, isReviewSeason, type SemesterReview } from "../services/scheduling/semesterReview";
import { focusLengthsFrom, focusSessionsBetween, sumMinutes, type FocusLengths } from "../services/focus/focusTimer";

/** How long "下課啦！" stays up after a class ends. */
const CLASS_END_CELEBRATION_MS = 60 * 1000;

/** Holds the semester end date whose "回顧出爐了" card was dismissed, so it stays gone until the next semester. */
const REVIEW_NUDGE_DISMISSED_KEY = "class-schedule-scanner:review-nudge-dismissed";

function readDismissedNudge(): string | null {
  try {
    return localStorage.getItem(REVIEW_NUDGE_DISMISSED_KEY);
  } catch {
    return null;
  }
}

/** Classes whose end has already been celebrated, so returning to this page doesn't fire the confetti again. */
const celebratedClasses = new Set<string>();

function occurrenceKey(occurrence: CourseOccurrence): string {
  return `${occurrence.dateKey}|${occurrence.course.id}|${occurrence.timeSlot.id}`;
}

/** The latest class that ended less than CLASS_END_CELEBRATION_MS ago. */
function findJustEnded(occurrences: CourseOccurrence[], now: Date): CourseOccurrence | undefined {
  return [...occurrences]
    .reverse()
    .find(
      (occurrence) => now >= occurrence.endAt && now.getTime() - occurrence.endAt.getTime() < CLASS_END_CELEBRATION_MS,
    );
}

/** When the home screen next needs to redraw: a class starting or ending, or the next second of a countdown. */
function nextScreenChange(schedule: Schedule, settings: AppSettings, at: Date): Date | null {
  const occurrences = getOccurrencesForDate(schedule, at, settings);
  const running = findCurrentOccurrence(occurrences, at);
  // Both countdowns show seconds, so either one redraws on its next whole second.
  const nextSecondOf = (target: Date) => at.getTime() + ((target.getTime() - at.getTime()) % 1000 || 1000);
  if (running) return new Date(nextSecondOf(running.endAt));
  const candidates: number[] = [];
  const ended = findJustEnded(occurrences, at);
  if (ended) candidates.push(ended.endAt.getTime() + CLASS_END_CELEBRATION_MS);
  const upcoming = getNextOccurrence(schedule, at, settings);
  if (upcoming) candidates.push(nextSecondOf(upcoming.startAt));
  return candidates.length > 0 ? new Date(Math.min(...candidates)) : null;
}

interface HomePageProps {
  onNavigateUpload: () => void;
  onAddCourse: () => void;
}

/** Undated notes are general reminders (always shown); dated ones only surface on their matching class day. */
function relevantNotes(course: Course, at: Date): string[] {
  const dateKey = toDateKey(at);
  return (course.notes ?? []).filter((note) => !note.date || note.date === dateKey).map((note) => note.text);
}

function isNotificationGranted(): boolean {
  return typeof Notification !== "undefined" && Notification.permission === "granted";
}

export function HomePage({ onNavigateUpload, onAddCourse }: HomePageProps) {
  const [schedule, setSchedule] = useState(() => loadSchedule());
  const [settings] = useState(() => loadSettings());
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [eventError, setEventError] = useState<string | null>(null);
  /** To-dos checked during this visit stay in the list, struck through, so a mis-tap is easy to undo. */
  const [checkedThisVisit, setCheckedThisVisit] = useState<ReadonlySet<string>>(() => new Set());
  /** The exam whose 複習清單 is open, looked up fresh from `schedule` so edits show at once. */
  const [prepFor, setPrepFor] = useState<{ courseId: string; eventId: string } | null>(null);
  const [openReview, setOpenReview] = useState<SemesterReview | null>(null);
  const [openSkyline, setOpenSkyline] = useState<Skyline | null>(null);
  const [openStreak, setOpenStreak] = useState(false);
  const [openMoods, setOpenMoods] = useState<MoodJournal | null>(null);
  /** `map` is null when there's no end date to walk to; the screen says so. */
  const [openMap, setOpenMap] = useState<{ map: SemesterMap | null } | null>(null);
  const [openPassport, setOpenPassport] = useState<{ passport: Passport; skyline: Skyline | null } | null>(null);
  /** The city on the review's own slide, counted when the review opens. */
  const [reviewSkyline, setReviewSkyline] = useState<Skyline | null>(null);
  const [dismissedNudge, setDismissedNudge] = useState(readDismissedNudge);
  const [weeklyDismissed, setWeeklyDismissed] = useState(() => settings.weeklyReviewDismissed);
  const [focusSetupLengths, setFocusSetupLengths] = useState<FocusLengths | null>(null);
  const [gardenOpen, setGardenOpen] = useState(false);
  const [focusScreenOpen, setFocusScreenOpen] = useState(false);
  const focus = useFocusTimer(setSchedule);
  const now = useNow((at) => nextScreenChange(schedule, settings, at));

  useClassReminders(schedule, settings, isNotificationGranted());

  const todayOccurrences = getOccurrencesForDate(schedule, now, settings);
  const current = findCurrentOccurrence(todayOccurrences, now);
  const justEnded = current ? undefined : findJustEnded(todayOccurrences, now);
  const justEndedKey = justEnded ? occurrenceKey(justEnded) : null;

  useEffect(() => {
    if (!justEndedKey || celebratedClasses.has(justEndedKey)) return;
    celebratedClasses.add(justEndedKey);
    launchFireworks();
  }, [justEndedKey]);

  // Scanning the whole semester is cheap but not free, and `now` ticks every second near the end of a class.
  const sky = useSky(settings.sky === true && schedule.courses.length > 0);
  const minute = Math.floor(now.getTime() / 60000);
  const unmarked = useMemo(
    () => listUnmarkedClasses(schedule, settings, new Date(minute * 60000)),
    [schedule, settings, minute],
  );
  const dateKey = toDateKey(now);

  // 出席連勝: counted again whenever a class is marked or ends.
  const streak = useMemo(() => classStreak(schedule, settings, new Date(minute * 60000)), [schedule, settings, minute]);

  // 成就徽章: recounted when anything is marked or checked off, and once a day.
  const reached = useMemo(
    () => reachedLevels(badgeProgress(schedule, settings, new Date(`${dateKey}T23:59:59`))),
    [schedule, settings, dateKey],
  );
  // Last week is over by the time it's shown, so once a day is enough.
  const weeklyReviewOfDay = useMemo(
    () => buildWeeklyReview(schedule, settings, new Date(`${dateKey}T00:00:00`)),
    [schedule, settings, dateKey],
  );
  const { stamped, stamp, drop: dropStamp } = useStampedTickets();
  // A badge is kept for good, so it waits until the mark that earned it can no longer be undone.
  const undoable = stamped.some((ticket) => !ticket.leaving);
  const { shown: awards, add: addAwards, take: takeAwards } = useAwardQueue(focus.run !== null);
  useEffect(() => {
    if (undoable) return;
    const fresh = reached.filter((key) => !schedule.achievements?.[key]);
    if (fresh.length === 0) return;
    try {
      setSchedule(recordAchievements(fresh));
    } catch {
      return; // Storage full: try again next time instead of celebrating something not saved.
    }
    addAwards(fresh);
  }, [reached, schedule.achievements, addAwards, undoable]);
  const nearLimit = useMemo(
    () => listCoursesNearLimit(schedule, settings, new Date(`${dateKey}T12:00:00`)),
    [schedule, settings, dateKey],
  );

  const review = useMemo(
    () => buildSemesterReview(schedule, settings, new Date(minute * 60000)),
    [schedule, settings, minute],
  );
  const hasReview = review !== null && review.classCount > 0;

  // The open review is a history entry, so Android back and swipe-back close it
  // instead of leaving the app. It grows out of the card that was tapped.
  const showReview = (event: { currentTarget: HTMLElement }) => {
    if (!review) return;
    window.history.pushState(null, "");
    const city = buildSkyline(schedule, settings, new Date());
    expandFrom(expandSourceOf(event.currentTarget), () => {
      setReviewSkyline(city);
      setOpenReview(review);
    });
  };

  // 學期天際線 is a history entry like the review, built fresh when opened.
  const showSkyline = (event: { currentTarget: HTMLElement }) => {
    const city = buildSkyline(schedule, settings, new Date());
    if (!city) return;
    window.history.pushState(null, "");
    expandFrom(expandSourceOf(event.currentTarget), () => setOpenSkyline(city));
  };
  // 學期護照 the same way.
  const showPassport = (event: { currentTarget: HTMLElement }) => {
    const passport = buildPassport(schedule, settings, new Date());
    if (!passport) return;
    window.history.pushState(null, "");
    const city = buildSkyline(schedule, settings, new Date());
    expandFrom(expandSourceOf(event.currentTarget), () => setOpenPassport({ passport, skyline: city }));
  };
  // 心情記錄, a history entry like the city.
  const showMoods = (event: { currentTarget: HTMLElement }) => {
    const journal = buildMoodJournal(schedule);
    window.history.pushState(null, "");
    expandFrom(expandSourceOf(event.currentTarget), () => setOpenMoods(journal));
  };
  // 學期地圖, likewise.
  const showMap = (event: { currentTarget: HTMLElement }) => {
    const map = buildSemesterMap(schedule, settings, new Date());
    window.history.pushState(null, "");
    expandFrom(expandSourceOf(event.currentTarget), () => setOpenMap({ map }));
  };
  const closeReview = () => window.history.back();

  useEffect(() => {
    if (!openMap) return;
    const handlePopState = (event: PopStateEvent) => collapseBack(() => setOpenMap(null), event);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [openMap]);

  useEffect(() => {
    if (!openMoods) return;
    const handlePopState = (event: PopStateEvent) => collapseBack(() => setOpenMoods(null), event);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [openMoods]);

  useEffect(() => {
    if (!openReview) return;
    const handlePopState = (event: PopStateEvent) => collapseBack(() => setOpenReview(null), event);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [openReview]);

  useEffect(() => {
    if (!openSkyline) return;
    const handlePopState = (event: PopStateEvent) => collapseBack(() => setOpenSkyline(null), event);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [openSkyline]);

  useEffect(() => {
    if (!openPassport) return;
    const handlePopState = (event: PopStateEvent) => collapseBack(() => setOpenPassport(null), event);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [openPassport]);

  // The full-screen timer is a history entry too: back hides it and the timer keeps going.
  // Opened from the running card, it grows out of it; right after the setup sheet, it just appears.
  const openFocusScreen = (source?: HTMLElement) => {
    window.history.pushState(null, "");
    expandFrom(source ?? null, () => setFocusScreenOpen(true));
  };
  const minimizeFocusScreen = () => window.history.back();

  useEffect(() => {
    if (!focusScreenOpen) return;
    // Opened straight from the setup sheet, it still shrinks into the card on the way out.
    const handlePopState = (event: PopStateEvent) =>
      collapseBack(
        () => setFocusScreenOpen(false),
        event,
        () => document.querySelector<HTMLElement>("button[data-focus-card]"),
      );
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [focusScreenOpen]);

  // The run ended (here, in another tab, or left too long): drop the screen's history entry with it.
  useEffect(() => {
    if (focusScreenOpen && !focus.run) window.history.back();
  }, [focusScreenOpen, focus.run]);

  const handleFocusStart = (lengths: FocusLengths, courseId: string | undefined) => {
    setFocusSetupLengths(null);
    const saved = loadSettings();
    const before = focusLengthsFrom(saved);
    if (
      before.focusMinutes !== lengths.focusMinutes ||
      before.breakMinutes !== lengths.breakMinutes ||
      before.longBreakMinutes !== lengths.longBreakMinutes
    ) {
      try {
        saveSettings({ ...saved, ...lengths });
      } catch {
        // Only means next time starts from the old lengths.
      }
    }
    focus.start(lengths, courseId);
    openFocusScreen();
  };

  const dismissNudge = () => {
    const end = settings.semesterEndDate ?? "";
    setDismissedNudge(end);
    try {
      localStorage.setItem(REVIEW_NUDGE_DISMISSED_KEY, end);
    } catch {
      // Only means the card comes back next visit.
    }
  };

  const dismissWeekly = (weekKey: string) => {
    setWeeklyDismissed(weekKey);
    try {
      saveSettings({ ...loadSettings(), weeklyReviewDismissed: weekKey });
    } catch {
      // Only means the card comes back next visit.
    }
  };

  const handleToggleDone = (item: ScheduledEvent) => {
    const done = !item.event.done;
    try {
      setSchedule(updateCourseEvent(item.course.id, item.event.id, { done }));
      setCheckedThisVisit((current) => new Set(current).add(item.event.id));
      setEventError(null);
    } catch (error) {
      setEventError(error instanceof Error ? error.message : "儲存失敗");
    }
  };

  const handlePrepChange = (courseId: string, eventId: string, checklist: PrepItem[]) => {
    try {
      setSchedule(updateCourseEvent(courseId, eventId, { checklist }));
      setEventError(null);
    } catch (error) {
      setEventError(error instanceof Error ? error.message : "儲存失敗");
    }
  };

  const handleMark = (occurrence: CourseOccurrence, status: AttendanceStatus) => {
    try {
      setSchedule(setAttendance(attendanceKey(occurrence), status));
      setAttendanceError(null);
      return true;
    } catch (error) {
      setAttendanceError(error instanceof Error ? error.message : "儲存失敗");
      return false;
    }
  };

  const handleTicketMark = (occurrence: CourseOccurrence, status: AttendanceStatus) => {
    // Stamped first: its hold has to be in place before saving asks for an upload.
    stamp(occurrence, status);
    const saved = handleMark(occurrence, status);
    if (!saved) dropStamp(attendanceKey(occurrence));
    return saved;
  };

  const handleMood = (key: string, mood: Mood) => {
    try {
      setSchedule(setMood(key, mood));
      setAttendanceError(null);
    } catch (error) {
      setAttendanceError(error instanceof Error ? error.message : "儲存失敗");
    }
  };

  const handleTicketUndo = (key: string) => {
    try {
      setSchedule(removeAttendance(key));
      setAttendanceError(null);
      dropStamp(key);
    } catch (error) {
      setAttendanceError(error instanceof Error ? error.message : "儲存失敗");
    }
  };

  if (schedule.courses.length === 0) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 px-4 py-10 text-center">
        <p className="text-2xl font-black text-ink dark:text-white">還沒有課表資料</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onAddCourse}
            className="rounded-full border-2 border-ink bg-lime px-6 py-3 text-sm font-black text-ink transition-transform active:scale-95 dark:border-lime"
          >
            + 新增課程
          </button>
          <button
            type="button"
            onClick={onNavigateUpload}
            className="rounded-full border-2 border-ink bg-lime px-6 py-3 text-sm font-black text-ink transition-transform active:scale-95 dark:border-lime"
          >
            掃描第一張課表
          </button>
        </div>
      </main>
    );
  }

  const next = getNextOccurrence(schedule, now, settings);
  const waitFrom = next ? waitStart(next, todayOccurrences, now) : null;
  const todayLabel = now.toLocaleDateString("zh-TW", { month: "long", day: "numeric", weekday: "long" });
  const examCountdown = getExamCountdown(schedule, now);
  const prepCourse = prepFor ? schedule.courses.find((course) => course.id === prepFor.courseId) : undefined;
  const prepExam = prepCourse?.events?.find((event) => event.id === prepFor?.eventId);
  const homeEvents = getHomeEvents(schedule, now, trackingStartKey(schedule, settings), checkedThisVisit);
  const semester = getSemesterStatus(settings, now);
  const holiday = getHolidayCountdown(schedule, now);
  const msUntilEnd = current ? current.endAt.getTime() - now.getTime() : 0;
  const todayFocusMinutes = sumMinutes(focusSessionsBetween(schedule, dateKey, dateKey));
  const focusCourseName = focus.run?.courseId
    ? (schedule.courses.find((course) => course.id === focus.run?.courseId)?.name ?? null)
    : null;

  const showNudge = hasReview && isReviewSeason(settings, now) && dismissedNudge !== settings.semesterEndDate;
  const weeklyReview = isWeeklyReviewDay(now) ? weeklyReviewOfDay : null;
  const showWeekly = weeklyReview !== null && weeklyDismissed !== weeklyReview.weekKey;

  const focusCard = (
    <FocusCard
      run={focus.run}
      courseName={focusCourseName}
      todayMinutes={todayFocusMinutes}
      onStart={() => setFocusSetupLengths(focusLengthsFrom(loadSettings()))}
      onOpenGarden={() => setGardenOpen(true)}
      onOpen={openFocusScreen}
    />
  );

  const stripCardClass =
    "min-w-0 flex-1 rounded-2xl border-2 border-ink/10 bg-white p-3.5 text-ink dark:border-white/10 dark:bg-white/5 dark:text-white";
  const stripLabelClass = "text-xs font-black text-ink/60 dark:text-white/60";

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-5 px-4 py-8">
      <header>
        {sky && <HomeSky look={sky} />}
        <LargeTitle color={sky?.text}>課表</LargeTitle>
        <p
          className={`mt-1 text-sm font-bold ${sky ? "text-(--date-color) dark:text-white" : "text-ink/60 dark:text-white/60"}`}
          style={sky ? ({ "--date-color": sky.text } as CSSProperties) : undefined}
        >
          {todayLabel}
        </p>
      </header>

      {showNudge && review && (
        <section data-expand-source className="flex items-center gap-2 rounded-3xl bg-sky py-3 pr-2 pl-4 text-ink">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black">{review.isFinished ? "學期回顧出爐了" : "學期快結束了,回顧出爐了"}</h2>
            <p className="mt-0.5 text-xs font-bold">上了幾堂課、撐過幾個早八</p>
          </div>
          <button
            type="button"
            onClick={showReview}
            className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-sm font-black text-sky transition-transform active:scale-95"
          >
            看回顧
          </button>
          <button
            type="button"
            onClick={dismissNudge}
            aria-label="收起學期回顧提醒"
            className="grid size-10 shrink-0 place-items-center rounded-full text-xl leading-none font-black"
          >
            ×
          </button>
        </section>
      )}

      {showWeekly && weeklyReview && (
        <WeeklyReviewCard review={weeklyReview} onDismiss={() => dismissWeekly(weeklyReview.weekKey)} />
      )}

      {nearLimit.length > 0 && (
        <section className="rounded-3xl border-2 border-ink bg-white p-4 text-ink dark:border-pink dark:bg-white/5 dark:text-white">
          <h2 className="text-sm font-black">快到扣考線了</h2>
          <ul className="mt-2 flex flex-col gap-1">
            {nearLimit.map(({ course, summary }) => (
              <li key={course.id} className="text-sm font-bold text-red-700 dark:text-pink">
                {course.name}:
                {summary.remainingPeriods! < 0
                  ? `已缺 ${summary.missedPeriods} 節,達到扣考線(${summary.limitPeriods} 節)`
                  : summary.remainingPeriods === 0
                    ? `再缺 1 節就扣考(已缺 ${summary.missedPeriods} 節)`
                    : `還能缺 ${summary.remainingPeriods} 節(已缺 ${summary.missedPeriods} 節)`}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs font-bold text-ink/60 dark:text-white/60">
            依你記的出缺席估算,實際以學校紀錄為準。
          </p>
        </section>
      )}

      <AttendancePrompt
        unmarked={unmarked}
        stamped={stamped}
        colorIndexOf={(courseId) => courseColorIndex(schedule, courseId) ?? 0}
        now={now}
        onMark={handleTicketMark}
        onUndo={handleTicketUndo}
        moods={schedule.moods}
        onMood={handleMood}
        error={attendanceError}
      />

      <div className="relative">
        <StreakFlame streak={streak} onOpen={() => setOpenStreak(true)} className="absolute -top-3 right-4 z-10" />
      {current ? (
        <div className="flex items-start justify-between gap-4 rounded-3xl bg-lime p-5 text-ink">
          <div className="min-w-0">
            <p className="text-xs font-black tracking-wide uppercase">現在上課中</p>
            <p className="mt-1 text-2xl font-black">{current.course.name}</p>
            <p className="mt-1 text-sm font-bold">
              {current.timeSlot.startTime}–{current.timeSlot.endTime}
              {current.course.location ? ` · ${current.course.location}` : ""}
            </p>
            {relevantNotes(current.course, current.startAt).map((text, index) => (
              <p key={index} className="mt-2 text-sm font-bold">
                備註:{text}
              </p>
            ))}
            <p className="mt-3 inline-block rounded-full bg-ink px-3 py-1 text-sm font-black text-lime tabular-nums">
              還有 <RollingNumber value={`${formatDurationWithSeconds(msUntilEnd)} `} direction="down" />
              下課
            </p>
          </div>
          <ClassProgressRing startAt={current.startAt} endAt={current.endAt} now={now} />
        </div>
      ) : justEnded ? (
        <div className="class-end-pop rounded-3xl bg-lime p-5 text-ink">
          <p className="text-xs font-black tracking-wide">{justEnded.course.name} 結束了</p>
          <p className="mt-1 text-3xl font-black">下課啦！</p>
          {next && (
            <p className="mt-3 text-sm font-bold">
              下一堂 · {formatOccurrenceDay(next, now)} {next.timeSlot.startTime} {next.course.name}
            </p>
          )}
        </div>
      ) : next && settings.departureBoard !== false ? (
        <DepartureBoard
          occurrence={next}
          now={now}
          colorIndex={courseColorIndex(schedule, next.course.id) ?? 0}
          notes={relevantNotes(next.course, next.startAt)}
          waitFrom={waitFrom}
        />
      ) : next ? (
        <div className="flex items-start justify-between gap-4 rounded-3xl bg-pink p-5 text-ink">
          <div className="min-w-0">
            <p className="text-xs font-black tracking-wide uppercase">
              下一堂課 · {formatOccurrenceDay(next, now)} {next.timeSlot.startTime}
            </p>
            <p className="mt-1 text-2xl font-black">{next.course.name}</p>
            {next.course.location && <p className="mt-1 text-sm font-bold">{next.course.location}</p>}
            {relevantNotes(next.course, next.startAt).map((text, index) => (
              <p key={index} className="mt-2 text-sm font-bold">
                備註:{text}
              </p>
            ))}
            {!waitFrom ? (
              <p className="mt-3 inline-block rounded-full bg-ink px-3 py-1 text-sm font-black text-pink">
                還有{" "}
                <RollingNumber
                  value={formatDurationWithSeconds(next.startAt.getTime() - now.getTime())}
                  direction="down"
                />
              </p>
            ) : (
              <>
                <p className="sr-only">還有 {formatDuration(next.startAt.getTime() - now.getTime())}</p>
                {isClassSoon(next.startAt, now) && (
                  <p className="mt-3 inline-block rounded-full bg-ink px-3 py-1 text-sm font-black text-pink">快上課了</p>
                )}
              </>
            )}
          </div>
          {waitFrom && <NextClassRing waitFrom={waitFrom} startAt={next.startAt} now={now} on="card" />}
        </div>
      ) : (
        <div className="rounded-3xl border-2 border-ink/10 bg-white p-5 text-sm font-bold text-ink/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
          接下來一週沒有課了
        </div>
      )}
      </div>

      {/* While a timer runs it sits up here, so the time left is in view; otherwise it waits at the bottom. */}
      {focus.run && focusCard}

      <ExamCountdown
        exams={examCountdown}
        now={now}
        onOpen={(item, source) =>
          expandFrom(source, () => setPrepFor({ courseId: item.course.id, eventId: item.event.id }))
        }
      />

      <UpcomingEvents events={homeEvents} now={now} onToggleDone={handleToggleDone} error={eventError} />

      <WeeklyTimetable
        schedule={schedule}
        today={now}
        settings={settings}
        attendance={schedule.attendance}
        onMarkAttendance={handleMark}
        moods={schedule.moods}
        onMood={handleMood}
      />

      {(semester || holiday) && (
        <div className="flex gap-3">
          {semester?.kind === "before" && (
            <div className={stripCardClass}>
              <p className={stripLabelClass}>開學倒數</p>
              <p className="mt-1 text-lg font-black">
                {semester.daysUntilStart === 1 ? "明天開學" : `還有 ${semester.daysUntilStart} 天`}
              </p>
            </div>
          )}
          {semester?.kind === "during" && (
            <div className={stripCardClass}>
              <p className={stripLabelClass}>學期進度</p>
              <p className="mt-1 text-lg font-black">
                第 {semester.week} 週
                {semester.totalWeeks !== null && (
                  <span className="text-xs font-bold text-ink/60 dark:text-white/60">
                    {" "}
                    / 共 {semester.totalWeeks} 週
                  </span>
                )}
              </p>
              {semester.fraction !== null && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/10 dark:bg-white/15">
                  <div
                    className="h-full rounded-full bg-ink dark:bg-lime"
                    style={{ width: `${Math.round(semester.fraction * 100)}%` }}
                  />
                </div>
              )}
            </div>
          )}
          {holiday && (
            <div className={stripCardClass}>
              <p className={stripLabelClass}>{holiday.kind === "ongoing" ? "放假中" : "下次放假"}</p>
              <p className="mt-1 truncate text-lg font-black">
                {holiday.kind === "ongoing" ? holiday.name : holiday.days === 1 ? "明天" : `還有 ${holiday.days} 天`}
              </p>
              <p className="mt-0.5 truncate text-xs font-bold text-ink/60 dark:text-white/60">
                {holiday.kind === "ongoing"
                  ? `放到 ${formatDateRange(holiday.endDate, holiday.endDate)}`
                  : `${holiday.name} · ${formatDateRange(holiday.startDate, holiday.endDate)}`}
              </p>
            </div>
          )}
        </div>
      )}

      {!focus.run && focusCard}

      {(hasReview || semester?.kind === "during") && (
        <div className="flex flex-col gap-3">
          {hasReview && <EntryCard title="學期回顧" description="這學期上了哪些課、去了幾堂" onOpen={showReview} />}
          {semester?.kind === "during" && (
            <>
              <EntryCard title="學期地圖" description="每堂課走一格,看離期末還有多遠" onOpen={showMap} />
              <EntryCard title="我的城市" description="每堂有到的課,都會蓋起一層樓" onOpen={showSkyline} />
              <EntryCard title="我的護照" description="每堂有到的課,都會蓋一個章" onOpen={showPassport} />
              <EntryCard title="心情記錄" description="點名時選的心情,看每門課的變化" onOpen={showMoods} />
            </>
          )}
        </div>
      )}

      {prepCourse && prepExam && (
        <ExamPrepSheet
          course={prepCourse}
          exam={prepExam}
          now={now}
          onChange={(checklist) => handlePrepChange(prepCourse.id, prepExam.id, checklist)}
          onClose={() => collapseBack(() => setPrepFor(null))}
        />
      )}
      {focusSetupLengths && (
        <FocusSetupSheet
          courses={schedule.courses}
          lengths={focusSetupLengths}
          onStart={handleFocusStart}
          onClose={() => setFocusSetupLengths(null)}
        />
      )}
      {focusScreenOpen && focus.run && (
        <FocusTimerOverlay
          run={focus.run}
          courseName={focusCourseName}
          colorIndex={courseColorIndex(schedule, focus.run.courseId)}
          todayMinutes={todayFocusMinutes}
          onEnd={focus.end}
          onNext={focus.next}
          onMinimize={minimizeFocusScreen}
        />
      )}
      {gardenOpen && (
        <FocusGarden schedule={schedule} currentMonth={dateKey.slice(0, 7)} onClose={() => setGardenOpen(false)} />
      )}
      {openReview && (
        <SemesterReviewStory
          review={openReview}
          skyline={reviewSkyline}
          onClose={closeReview}
        />
      )}
      {openStreak && (
        <StreakSheet streak={streak} week={streakWeek(schedule, settings, now)} onClose={() => setOpenStreak(false)} />
      )}
      {openMap && <SemesterMapView map={openMap.map} onClose={() => window.history.back()} />}
      {openMoods && <MoodJournalView journal={openMoods} onClose={() => window.history.back()} />}
      {openSkyline && <SemesterSkyline skyline={openSkyline} onClose={() => window.history.back()} />}
      {openPassport && <SemesterPassport
          passport={openPassport.passport}
          skyline={openPassport.skyline}
          onClose={() => window.history.back()}
        />}
      {awards && <AwardCeremony keys={awards} onTaken={takeAwards} />}
    </main>
  );
}
