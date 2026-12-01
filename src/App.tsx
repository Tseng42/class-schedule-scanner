import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { HomePage } from "./pages/HomePage";
import { AddCoursePage, type AddCourseMode } from "./pages/AddCoursePage";
import { SettingsPage, type SettingsSection } from "./pages/SettingsPage";
import { ManageCoursesPage } from "./pages/ManageCoursesPage";
import { useSwipeNavigation, type DragProgress } from "./hooks/useSwipeNavigation";
import { useAppUpdate } from "./hooks/useAppUpdate";
import { useAppBadge } from "./hooks/useAppBadge";
import { TitleBarSlotContext } from "./lib/titleBarSlot";

type View = "home" | "add" | "manage" | "settings";
type Direction = "next" | "prev";

const TABS: { view: View; label: string }[] = [
  { view: "home", label: "課表" },
  { view: "manage", label: "所有課程" },
  { view: "add", label: "新增課程" },
  { view: "settings", label: "設定" },
];

const DRAG_THRESHOLD = 8;
const ACTIVE_TOKENS = ["text-ink", "dark:text-white"];
const INACTIVE_TOKENS = ["text-ink/60", "hover:text-ink", "dark:text-white/60", "dark:hover:text-white"];

interface DragState {
  pointerId: number;
  startX: number;
  dragging: boolean;
  minLeft: number;
  maxLeft: number;
  indicatorWidth: number;
}

function App() {
  const [view, setView] = useState<View>("home");
  const [direction, setDirection] = useState<Direction | null>(null);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const [addStartMode, setAddStartMode] = useState<AddCourseMode | null>(null);
  const updateReady = useAppUpdate();
  useAppBadge();
  const contentRef = useRef<HTMLDivElement>(null);
  const [titleBarSlot, setTitleBarSlot] = useState<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<View, HTMLButtonElement>());
  const dragStateRef = useRef<DragState | null>(null);

  // An open section is a history entry, so the Android back button and browser
  // back return to the settings list instead of leaving the app.
  const openSettingsSection = (section: SettingsSection) => {
    window.history.pushState(null, "");
    setDirection("next");
    setSettingsSection(section);
  };

  const closeSettingsSection = () => window.history.back();

  useEffect(() => {
    if (!settingsSection) return;
    const handlePopState = () => {
      setDirection("prev");
      setSettingsSection(null);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [settingsSection]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [settingsSection]);

  const navigateTo = (target: View) => {
    setAddStartMode(null);
    const from = TABS.findIndex((tab) => tab.view === view);
    const to = TABS.findIndex((tab) => tab.view === target);
    if (settingsSection) {
      if (from === to) {
        closeSettingsSection();
        return;
      }
      setSettingsSection(null);
      window.history.back();
    }
    if (from === to) return;
    setDirection(to > from ? "next" : "prev");
    setView(target);
  };

  const openAddCourse = (mode: AddCourseMode) => {
    navigateTo("add");
    // Set after navigateTo, which clears it, so only this visit skips the method picker.
    setAddStartMode(mode);
  };

  const snapIndicatorTo = (target: View) => {
    const button = tabRefs.current.get(target);
    const indicator = indicatorRef.current;
    if (!button || !indicator) return;
    indicator.style.transition = "";
    indicator.style.width = `${button.offsetWidth}px`;
    indicator.style.transform = `translateX(${button.offsetLeft}px)`;
  };

  const applyHoverPreview = (hovered: View) => {
    for (const [tabView, button] of tabRefs.current) {
      if (tabView === hovered) {
        button.classList.remove(...INACTIVE_TOKENS);
        button.classList.add(...ACTIVE_TOKENS);
      } else {
        button.classList.remove(...ACTIVE_TOKENS);
        button.classList.add(...INACTIVE_TOKENS);
      }
    }
  };

  const restoreActiveClasses = () => applyHoverPreview(view);

  // Mirrors the content's own drag motion 1:1 (same signed px offset), so the pill
  // visibly moves WITH the finger — consistent with how dragging the pill itself
  // behaves — instead of pre-empting the landing tab's position. Width stays fixed
  // at the current tab's while dragging; only the post-commit snap resizes it.
  const handleContentDragProgress = (state: DragProgress | null) => {
    const indicator = indicatorRef.current;
    const currentButton = tabRefs.current.get(view);
    if (!indicator || !currentButton || settingsSection) return;
    if (!state) {
      snapIndicatorTo(view);
      return;
    }
    indicator.style.transition = "none";
    indicator.style.transform = `translateX(${currentButton.offsetLeft + state.dx}px)`;
  };

  useSwipeNavigation(contentRef, {
    canSwipe: (swipeDirection) => {
      if (settingsSection) return swipeDirection === "prev";
      const current = TABS.findIndex((tab) => tab.view === view);
      return Boolean(TABS[current + (swipeDirection === "next" ? 1 : -1)]);
    },
    onSwipe: (swipeDirection) => {
      if (settingsSection) {
        closeSettingsSection();
        return;
      }
      const current = TABS.findIndex((tab) => tab.view === view);
      const target = TABS[current + (swipeDirection === "next" ? 1 : -1)];
      if (target) navigateTo(target.view);
    },
    onDragProgress: handleContentDragProgress,
  });

  // Slides the pill indicator to sit behind whichever tab is active, in both
  // dimensions, so switching tabs (by tap, swipe, or drag-release) glides
  // instead of jumping.
  useLayoutEffect(() => {
    snapIndicatorTo(view);
  }, [view]);

  const nearestTabAt = (clientX: number): View => {
    let closest: View = view;
    let closestDistance = Infinity;
    for (const tab of TABS) {
      const button = tabRefs.current.get(tab.view);
      if (!button) continue;
      const rect = button.getBoundingClientRect();
      const distance = Math.abs(clientX - (rect.left + rect.width / 2));
      if (distance < closestDistance) {
        closestDistance = distance;
        closest = tab.view;
      }
    }
    return closest;
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (dragStateRef.current) return;
    const indicator = indicatorRef.current;
    const first = tabRefs.current.get(TABS[0].view);
    const last = tabRefs.current.get(TABS[TABS.length - 1].view);
    if (!indicator || !first || !last) return;

    // No setPointerCapture here — capturing before a drag is confirmed can
    // suppress the native click on a plain tap (observed on iOS Safari), so
    // it's deferred to handlePointerMove once DRAG_THRESHOLD is crossed.
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      dragging: false,
      minLeft: first.offsetLeft,
      maxLeft: last.offsetLeft + last.offsetWidth - indicator.offsetWidth,
      indicatorWidth: indicator.offsetWidth,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    const container = navRef.current;
    const indicator = indicatorRef.current;
    if (!state || state.pointerId !== event.pointerId || !container || !indicator) return;

    if (!state.dragging) {
      if (Math.abs(event.clientX - state.startX) < DRAG_THRESHOLD) return;
      state.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      indicator.style.transition = "none";
    }

    const containerRect = container.getBoundingClientRect();
    const relativeX = event.clientX - containerRect.left - container.clientLeft;
    const clampedLeft = Math.min(state.maxLeft, Math.max(state.minLeft, relativeX - state.indicatorWidth / 2));
    indicator.style.transform = `translateX(${clampedLeft}px)`;
    applyHoverPreview(nearestTabAt(event.clientX));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    if (!state.dragging) return;

    if (indicatorRef.current) indicatorRef.current.style.transition = "";
    if (commit) {
      const target = nearestTabAt(event.clientX);
      if (target === view) {
        // navigateTo no-ops for the same tab, so the position-sync effect won't
        // re-run — snap back to the button ourselves instead of leaving the
        // indicator stranded wherever the drag ended.
        snapIndicatorTo(target);
        restoreActiveClasses();
      } else {
        navigateTo(target);
      }
    } else {
      snapIndicatorTo(view);
      restoreActiveClasses();
    }
  };

  return (
    <div className="isolate min-h-screen bg-cream dark:bg-ink">
      <div ref={setTitleBarSlot} />
      <TitleBarSlotContext.Provider value={titleBarSlot}>
        <div
          ref={contentRef}
          key={settingsSection ?? view}
          className={`pb-24 ${direction ? `page-enter-${direction}` : ""}`}
        >
          {view === "home" && (
            <HomePage onNavigateUpload={() => openAddCourse("scan")} onAddCourse={() => openAddCourse("manual")} />
          )}
          {view === "manage" && (
            <ManageCoursesPage
              onNavigateUpload={() => openAddCourse("scan")}
              onAddCourse={() => openAddCourse("manual")}
            />
          )}
          {view === "add" && (
            <AddCoursePage
              initialMode={addStartMode}
              onNavigateHome={() => navigateTo("home")}
              onNavigateManage={() => navigateTo("manage")}
            />
          )}
          {view === "settings" && (
            <SettingsPage
              section={settingsSection}
              onOpenSection={openSettingsSection}
              onBack={closeSettingsSection}
              onNavigateAdd={() => navigateTo("add")}
            />
          )}
        </div>
      </TitleBarSlotContext.Provider>
      <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div
          ref={navRef}
          data-swipe-ignore
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => endDrag(event, true)}
          onPointerCancel={(event) => endDrag(event, false)}
          className="liquid-glass pointer-events-auto relative flex touch-none flex-wrap justify-center gap-1 rounded-full p-1 max-[359px]:flex-nowrap max-[359px]:gap-0"
        >
          <div
            ref={indicatorRef}
            className="liquid-glass-pill absolute inset-y-1 left-0 w-0 rounded-full transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          />
          {TABS.map((tab) => (
            <button
              key={tab.view}
              ref={(node) => {
                if (node) tabRefs.current.set(tab.view, node);
              }}
              type="button"
              onClick={() => navigateTo(tab.view)}
              className={`relative z-10 rounded-full px-4 py-2.5 text-sm font-black whitespace-nowrap transition-colors max-[359px]:px-2.5 duration-300 ${
                view === tab.view
                  ? "text-ink dark:text-white"
                  : "text-ink/60 hover:text-ink dark:text-white/60 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>
      {updateReady && (
        <div className="fixed inset-x-4 bottom-[5.5rem] z-50 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-full bg-ink py-2 pr-2 pl-5 text-sm font-black text-lime shadow-lg dark:bg-lime dark:text-ink">
          <span>有新版本可以使用</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full bg-lime px-4 py-2 text-ink transition-transform active:scale-95 dark:bg-ink dark:text-lime"
          >
            更新
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
