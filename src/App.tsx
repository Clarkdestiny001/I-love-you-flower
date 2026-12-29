import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Move, Rotate3d, RotateCcw, Undo2, Volume2, VolumeX } from "lucide-react";
import LoveFlowerCanvas, {
  type PluckedMode,
  type PluckedStatus,
} from "./components/LoveFlowerCanvas";
import { SEQUENCE_DURATION, SEQUENCE_PHASES } from "./flower/choreography";

const SOUNDTRACK_SRC =
  "/assets/aistudio/ddf2068ffed022775537df8911078201_20261229_232236_20261229_232355_3fc07e60.mp3";

function getInitialTimeFromUrl(): number {
  const params = new URLSearchParams(window.location.search);
  const rawTime = params.get("time");
  if (rawTime !== null) {
    const parsed = Number(rawTime);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(SEQUENCE_DURATION, parsed));
    }
  }
  const phaseParam = params.get("phase");
  if (phaseParam) {
    const match = SEQUENCE_PHASES.find((p) => p.id === phaseParam);
    if (match) return match.jumpTime;
  }
  return 0;
}

export default function App() {
  const initialTime = useMemo(() => getInitialTimeFromUrl(), []);
  const [replayNonce, setReplayNonce] = useState(0);
  const [putBackNonce, setPutBackNonce] = useState(0);
  const [pluckedMode, setPluckedMode] = useState<PluckedMode>("move");
  const [plucked, setPlucked] = useState<PluckedStatus>({
    count: 0,
    activeKind: null,
  });
  const [isPlaying, setIsPlaying] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userMutedRef = useRef(false);
  const soundBtnRef = useRef<HTMLButtonElement | null>(null);

  const tryPlayAudio = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || userMutedRef.current) return;
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = 0.85;
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    void tryPlayAudio();

    const unlockOnFirstGesture = (e: Event) => {
      if (userMutedRef.current) return;
      if (soundBtnRef.current && soundBtnRef.current.contains(e.target as Node)) {
        return;
      }
      if (audio.paused) {
        void tryPlayAudio();
      }
    };

    window.addEventListener("pointerdown", unlockOnFirstGesture, { passive: true });
    window.addEventListener("keydown", unlockOnFirstGesture, { passive: true });

    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      window.removeEventListener("pointerdown", unlockOnFirstGesture);
      window.removeEventListener("keydown", unlockOnFirstGesture);
    };
  }, [tryPlayAudio]);

  const handleToggleSound = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      userMutedRef.current = false;
      void audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      userMutedRef.current = true;
      audio.pause();
      setIsPlaying(false);
    }
  }, []);

  const handleReload = useCallback(() => {
    setReplayNonce((n) => n + 1);
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = 0;
      if (!userMutedRef.current) {
        void tryPlayAudio();
      }
    }
  }, [tryPlayAudio]);

  const handlePutBack = useCallback(() => {
    setPutBackNonce((n) => n + 1);
  }, []);

  return (
    <main className="relative w-screen h-screen bg-black overflow-hidden">
      <audio
        ref={audioRef}
        src={SOUNDTRACK_SRC}
        loop
        preload="auto"
        playsInline
      />

      <LoveFlowerCanvas
        initialTime={initialTime}
        replayNonce={replayNonce}
        putBackNonce={putBackNonce}
        pluckedMode={pluckedMode}
        onPluckedChange={setPlucked}
      />

      {/* Minimal top-right controls: sound toggle & reload */}
      <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
        <button
          ref={soundBtnRef}
          type="button"
          onClick={handleToggleSound}
          aria-label={isPlaying ? "Mute audio" : "Play audio"}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium tracking-wide transition-colors cursor-pointer ${
            isPlaying
              ? "bg-rose-950/60 border-rose-200/45 text-rose-100"
              : "bg-zinc-950/75 border-rose-200/25 text-rose-100/80 hover:bg-rose-950/50 hover:border-rose-200/45"
          }`}
        >
          {isPlaying ? (
            <Volume2 className="w-3.5 h-3.5" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" />
          )}
          {isPlaying ? "Sound On" : "Tap for Sound"}
        </button>

        <button
          type="button"
          onClick={handleReload}
          aria-label="Reload animation"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-950/75 border border-rose-200/25 text-xs font-medium tracking-wide text-rose-100/90 hover:bg-rose-950/60 hover:border-rose-200/45 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reload
        </button>
      </div>

      {/* Bottom caption OR slim 3D piece control bar when leaves/petals are plucked */}
      <div
        className="fixed bottom-0 inset-x-0 z-20 flex flex-col items-center justify-end pb-7 sm:pb-9 pt-16 px-4 pointer-events-none"
        style={{
          background:
            "linear-gradient(to top, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.38) 55%, rgba(0,0,0,0) 100%)",
        }}
      >
        {plucked.count > 0 ? (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setPluckedMode("move")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                pluckedMode === "move"
                  ? "bg-rose-200/20 border-rose-200/55 text-rose-50"
                  : "bg-zinc-950/80 border-white/15 text-zinc-300 hover:border-white/30"
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              Drag to Move
            </button>
            <button
              type="button"
              onClick={() => setPluckedMode("rotate")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                pluckedMode === "rotate"
                  ? "bg-rose-200/20 border-rose-200/55 text-rose-50"
                  : "bg-zinc-950/80 border-white/15 text-zinc-300 hover:border-white/30"
              }`}
            >
              <Rotate3d className="w-3.5 h-3.5" />
              Drag to Rotate
            </button>
            <button
              type="button"
              onClick={handlePutBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-zinc-950/85 border border-emerald-300/35 text-emerald-100 hover:bg-emerald-950/70 transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {plucked.count > 1 ? `Put All Back (${plucked.count})` : "Put Back"}
            </button>
          </div>
        ) : (
          <>
            <p
              className="text-center text-xl sm:text-2xl font-medium tracking-wide text-rose-200 leading-snug"
              style={{
                textShadow:
                  "0 0 18px rgba(244, 140, 175, 0.38), 0 2px 10px rgba(0,0,0,0.95)",
              }}
            >
              A love flower made of
              <br className="sm:hidden" />
              <span className="hidden sm:inline"> </span>
              “I love you” in 117 languages.
            </p>
            <p className="mt-1.5 text-[11px] tracking-wider text-rose-200/55">
              Tap any leaf or petal to pluck &amp; read it
            </p>
          </>
        )}
      </div>
    </main>
  );
}
