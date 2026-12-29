import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LoveFlowerCanvas, { type FlowerController } from "./components/LoveFlowerCanvas";
import ControlDock from "./components/ControlDock";
import LanguageExplorer from "./components/LanguageExplorer";
import {
  SEQUENCE_DURATION,
  SEQUENCE_PHASES,
  type SequencePhase,
} from "./flower/choreography";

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
  const controllerRef = useRef<FlowerController | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isExplorerOpen, setIsExplorerOpen] = useState(false);
  const [cameraFollowsTour, setCameraFollowsTour] = useState(true);
  const [currentTime, setCurrentTime] = useState(initialTime);
  const [currentPhase, setCurrentPhase] = useState<SequencePhase>("converge");
  const [bloomValue, setBloomValue] = useState(0);
  const [bloomOverride, setBloomOverride] = useState<number | null>(null);

  const handleTimelineSample = useCallback(
    (time: number, phase: SequencePhase, bloom: number) => {
      setCurrentTime(time);
      setCurrentPhase(phase);
      setBloomValue(bloom);
    },
    []
  );

  const handleUserOrbit = useCallback(() => {
    setCameraFollowsTour(false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const handleReplay = useCallback(() => {
    setBloomOverride(null);
    setCameraFollowsTour(true);
    setIsPlaying(true);
    controllerRef.current?.replay();
  }, []);

  const handleSeek = useCallback((time: number) => {
    setCurrentTime(time);
    setCameraFollowsTour(true);
    controllerRef.current?.resumeTour();
    controllerRef.current?.seekTo(time);
  }, []);

  const handleSelectPhase = useCallback((phaseId: SequencePhase) => {
    const target = SEQUENCE_PHASES.find((p) => p.id === phaseId);
    if (!target) return;
    setBloomOverride(null);
    setCameraFollowsTour(true);
    controllerRef.current?.setBloomOverride(null);
    controllerRef.current?.resumeTour();
    controllerRef.current?.seekTo(target.jumpTime);
  }, []);

  const handleBloomChange = useCallback((value: number) => {
    setBloomOverride(value);
    setBloomValue(value);
    controllerRef.current?.setBloomOverride(value);
  }, []);

  const handleClearBloomOverride = useCallback(() => {
    setBloomOverride(null);
    controllerRef.current?.setBloomOverride(null);
  }, []);

  const handleResumeTour = useCallback(() => {
    setCameraFollowsTour(true);
    controllerRef.current?.resumeTour();
  }, []);

  // Keyboard shortcuts: Space = play/pause, H = toggle dock, R = replay, Escape = close modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        if (e.key === "Escape" && isExplorerOpen) {
          setIsExplorerOpen(false);
        }
        return;
      }

      if (e.key === " " && !isExplorerOpen) {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key.toLowerCase() === "h" && !isExplorerOpen) {
        setIsCollapsed((prev) => !prev);
      } else if (e.key.toLowerCase() === "r" && !isExplorerOpen) {
        handleReplay();
      } else if (e.key === "Escape" && isExplorerOpen) {
        setIsExplorerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExplorerOpen, handleReplay]);

  return (
    <main className="relative w-screen h-screen bg-black overflow-hidden">
      <LoveFlowerCanvas
        isPlaying={isPlaying}
        cameraFollowsTour={cameraFollowsTour}
        bloomOverride={bloomOverride}
        initialTime={initialTime}
        onUserOrbit={handleUserOrbit}
        onTimelineSample={handleTimelineSample}
        controllerRef={controllerRef}
      />

      <ControlDock
        isPlaying={isPlaying}
        isCollapsed={isCollapsed}
        currentTime={currentTime}
        currentPhase={currentPhase}
        bloomValue={bloomValue}
        bloomOverride={bloomOverride}
        cameraFollowsTour={cameraFollowsTour}
        onTogglePlay={handleTogglePlay}
        onReplay={handleReplay}
        onSeek={handleSeek}
        onSelectPhase={handleSelectPhase}
        onBloomChange={handleBloomChange}
        onClearBloomOverride={handleClearBloomOverride}
        onResumeTour={handleResumeTour}
        onOpenLanguages={() => setIsExplorerOpen(true)}
        onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
      />

      <LanguageExplorer
        isOpen={isExplorerOpen}
        onClose={() => setIsExplorerOpen(false)}
      />
    </main>
  );
}
