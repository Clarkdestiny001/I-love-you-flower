import {
  Play,
  Pause,
  RotateCcw,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
} from "lucide-react";
import {
  SEQUENCE_DURATION,
  SEQUENCE_PHASES,
  type SequencePhase,
} from "../flower/choreography";

interface ControlDockProps {
  isPlaying: boolean;
  isCollapsed: boolean;
  currentTime: number;
  currentPhase: SequencePhase;
  bloomValue: number;
  bloomOverride: number | null;
  cameraFollowsTour: boolean;
  onTogglePlay: () => void;
  onReplay: () => void;
  onSeek: (time: number) => void;
  onSelectPhase: (phase: SequencePhase) => void;
  onBloomChange: (value: number) => void;
  onClearBloomOverride: () => void;
  onResumeTour: () => void;
  onOpenLanguages: () => void;
  onToggleCollapse: () => void;
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export default function ControlDock({
  isPlaying,
  isCollapsed,
  currentTime,
  currentPhase,
  bloomValue,
  bloomOverride,
  cameraFollowsTour,
  onTogglePlay,
  onReplay,
  onSeek,
  onSelectPhase,
  onBloomChange,
  onClearBloomOverride,
  onResumeTour,
  onOpenLanguages,
  onToggleCollapse,
}: ControlDockProps) {
  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 transition-transform duration-300 ease-out"
      style={{ maxWidth: "min(920px, 94vw)", width: isCollapsed ? "auto" : "100%" }}
    >
      {/* Poetic caption mirroring the video's iconic subtitle */}
      <div className="text-center pointer-events-none px-4">
        <p
          className="text-sm sm:text-lg tracking-wide text-rose-200/95 leading-snug"
          style={{ textShadow: "0 2px 14px rgba(0, 0, 0, 0.95), 0 0 28px rgba(0, 0, 0, 0.9)" }}
        >
          A love flower made of “I love you” in 117 languages.
        </p>
      </div>

      {/* Collapse / Expand toggle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!isCollapsed}
        className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-rose-200/75 hover:text-rose-50 border border-rose-200/18 transition-colors font-code whitespace-nowrap shrink-0"
        style={{ backgroundColor: "rgba(10, 6, 9, 0.82)" }}
      >
        {isCollapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            Controls
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            Hide Controls
          </>
        )}
      </button>

      {/* Main consolidated bottom control dock (solid rgba, zero backdrop-blur) */}
      {!isCollapsed && (
        <div
          className="w-full rounded-xl border border-rose-200/16 px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2 sm:gap-3 shadow-2xl"
          style={{ backgroundColor: "rgba(9, 5, 8, 0.88)" }}
        >
          {/* Row 1: Playback + Phase selector + 117 Languages trigger */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? "Pause sequence" : "Play sequence"}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-300/20 text-rose-100 hover:bg-rose-300/30 transition-colors whitespace-nowrap shrink-0 font-code"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? "Pause" : "Play"}
              </button>

              <button
                type="button"
                onClick={onReplay}
                aria-label="Replay intro animation"
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs text-rose-200/75 hover:text-rose-50 hover:bg-white/8 transition-colors whitespace-nowrap shrink-0 font-code"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>

              {!cameraFollowsTour && (
                <button
                  type="button"
                  onClick={onResumeTour}
                  className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs text-rose-100 bg-rose-400/20 hover:bg-rose-400/30 transition-colors whitespace-nowrap shrink-0 font-code"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Tour
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenLanguages}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs text-rose-100 border border-rose-200/20 hover:bg-rose-200/12 transition-colors whitespace-nowrap shrink-0 font-code sm:order-last"
            >
              <BookOpen className="w-3.5 h-3.5" />
              117
              <span className="hidden sm:inline">Languages</span>
            </button>

            {/* Phase jump segmented buttons (wraps cleanly on phones so Orbit never clips) */}
            <div
              className="flex flex-wrap items-center justify-center gap-1 w-full sm:w-auto"
              role="group"
              aria-label="Sequence phases"
            >
              {SEQUENCE_PHASES.map((phase) => {
                const active = phase.id === currentPhase;
                return (
                  <button
                    key={phase.id}
                    type="button"
                    onClick={() => onSelectPhase(phase.id)}
                    aria-pressed={active}
                    className={`px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs transition-colors whitespace-nowrap shrink-0 font-code ${
                      active
                        ? "bg-rose-300/25 text-rose-50"
                        : "text-rose-200/60 hover:text-rose-100 hover:bg-white/6"
                    }`}
                  >
                    {phase.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Hairline timeline scrubber + manual Bloom control */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 pt-1 border-t border-rose-200/10">
            <label className="flex items-center gap-2.5 flex-1 min-w-0">
              <span className="text-[11px] text-rose-200/55 font-code tabular-nums shrink-0">
                {formatSec(currentTime)} / {formatSec(SEQUENCE_DURATION)}
              </span>
              <input
                type="range"
                className="rose-slider flex-1 min-w-[80px]"
                min={0}
                max={SEQUENCE_DURATION}
                step={0.05}
                value={currentTime}
                aria-label="Sequence timeline"
                onChange={(e) => onSeek(Number(e.target.value))}
              />
            </label>

            <label className="flex items-center gap-2.5 sm:w-48 shrink-0">
              <span className="text-[11px] text-rose-200/55 font-code shrink-0">
                Bloom
              </span>
              <input
                type="range"
                className="rose-slider flex-1 min-w-[64px]"
                min={0}
                max={1}
                step={0.01}
                value={bloomValue}
                aria-label="Flower bloom openness"
                onChange={(e) => onBloomChange(Number(e.target.value))}
              />
              <span className="text-[11px] text-rose-200/60 font-code tabular-nums w-8 text-right shrink-0">
                {Math.round(bloomValue * 100)}%
              </span>
              {bloomOverride !== null && (
                <button
                  type="button"
                  onClick={onClearBloomOverride}
                  className="text-[11px] text-rose-300 hover:text-rose-100 underline font-code shrink-0"
                >
                  Auto
                </button>
              )}
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
