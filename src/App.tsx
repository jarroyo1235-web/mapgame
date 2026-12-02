import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as topojson from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { FeatureCollection } from 'geojson';
import phRegionsTopo from './data/ph-regions-topo.json';
import {
  MAX_TRIES,
  POINTS_BY_TRY,
  PROVINCES,
  PROVINCE_BY_ID,
  SCOPE_LABELS,
  clearRecords,
  formatMs,
  loadRecords,
  resolveFeatureProvinceId,
  saveRecords,
  type GeoFeatureProperties,
  type IslandGroup,
  type ProvinceInfo,
  type QuizScope,
  type RecordsMap,
  type ResultStatus,
} from './data/provinces';
import {
  PhilippinePixelMap,
  type MapFeature,
  type PhilippinePixelMapHandle,
} from './components/PhilippinePixelMap';
import { RecordsModal, SummaryModal } from './components/Modals';
import { PixelHeart, PixelSunMark } from './components/PixelIcons';
import { play8BitSfx } from './utils/sound';

interface ScorePopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

interface ToastState {
  message: string;
  variant: 'good' | 'warn' | 'bad' | 'info';
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildLocalFeatures(): MapFeature[] {
  const regionsRecord = phRegionsTopo as unknown as Record<string, Topology>;
  const flat: MapFeature[] = [];

  for (const topo of Object.values(regionsRecord)) {
    const objKey = Object.keys(topo.objects)[0];
    const geo = topojson.feature(topo, topo.objects[objKey]) as unknown as FeatureCollection;
    for (const feat of geo.features) {
      const props = (feat.properties || {}) as GeoFeatureProperties;
      flat.push({
        ...feat,
        _provinceId: resolveFeatureProvinceId(props),
        _rawName: props.adm2_en || props.ADM2_EN || props.name || 'Unknown',
      });
    }
  }
  return flat;
}

export default function App() {
  const mapRef = useRef<PhilippinePixelMapHandle | null>(null);

  // Offline bundled map data
  const features = useMemo<MapFeature[]>(() => buildLocalFeatures(), []);

  // Game settings & records
  const [mode, setMode] = useState<'quiz' | 'study'>('quiz');
  const [scope, setScope] = useState<QuizScope>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [records, setRecords] = useState<RecordsMap>(() => loadRecords());
  const [showRecords, setShowRecords] = useState(false);

  // Active round state
  const [isCustomRetry, setIsCustomRetry] = useState(false);
  const [queue, setQueue] = useState<ProvinceInfo[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [awaitingNext, setAwaitingNext] = useState(false);
  const [revealedProvinceId, setRevealedProvinceId] = useState<string | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  const [score, setScore] = useState(0);
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [results, setResults] = useState<Map<string, { status: ResultStatus; points: number }>>(
    () => new Map(),
  );
  const [roundEnded, setRoundEnded] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [newRecordFlags, setNewRecordFlags] = useState({ score: false, time: false });

  // Timer state
  const [elapsedMs, setElapsedMs] = useState(0);
  const startTimeRef = useRef<number | null>(null);
  const timerRafRef = useRef<number | null>(null);

  // Visual feedback
  const [shakePrompt, setShakePrompt] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [popups, setPopups] = useState<ScorePopup[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const autoAdvanceRef = useRef<number | null>(null);
  const popupIdRef = useRef(0);

  const activeProvinceIds = useMemo(
    () => new Set(queue.map((p) => p.id)),
    [queue],
  );

  const showToastMsg = useCallback(
    (message: string, variant: ToastState['variant'] = 'info') => {
      setToast({ message, variant });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2300);
    },
    [],
  );

  const spawnPopup = useCallback((x: number, y: number, text: string, color: string) => {
    const id = ++popupIdRef.current;
    setPopups((prev) => [...prev, { id, x, y, text, color }]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 880);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRafRef.current !== null) {
      cancelAnimationFrame(timerRafRef.current);
      timerRafRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    startTimeRef.current = performance.now();
    const tick = () => {
      if (startTimeRef.current !== null) {
        setElapsedMs(performance.now() - startTimeRef.current);
        timerRafRef.current = requestAnimationFrame(tick);
      }
    };
    timerRafRef.current = requestAnimationFrame(tick);
  }, [stopTimer]);

  const getScopedProvinces = useCallback((targetScope: QuizScope): ProvinceInfo[] => {
    if (targetScope === 'luzon') return PROVINCES.filter((p) => p.island === 'luzon');
    if (targetScope === 'visayas') return PROVINCES.filter((p) => p.island === 'visayas');
    if (targetScope === 'mindanao') return PROVINCES.filter((p) => p.island === 'mindanao');
    if (targetScope === 'quick15') return shuffle(PROVINCES).slice(0, 15);
    return [...PROVINCES];
  }, []);

  const startRound = useCallback(
    (
      nextScope: QuizScope = scope,
      nextMode: 'quiz' | 'study' = mode,
      customPool: ProvinceInfo[] | null = null,
    ) => {
      if (autoAdvanceRef.current) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
      stopTimer();

      const pool = customPool ? [...customPool] : getScopedProvinces(nextScope);
      setIsCustomRetry(Boolean(customPool));
      setQueue(shuffle(pool));
      setCurrentIndex(0);
      setWrongCount(0);
      setAwaitingNext(false);
      setRevealedProvinceId(null);
      setHintUsed(false);
      setScore(0);
      setFirstTryCount(0);
      setStreak(0);
      setBestStreak(0);
      setResults(new Map());
      setElapsedMs(0);
      setRoundEnded(false);
      setShowSummary(false);
      setNewRecordFlags({ score: false, time: false });

      if (nextMode === 'quiz') {
        startTimer();
      }

      const camTarget: 'all' | IslandGroup =
        !customPool && (nextScope === 'luzon' || nextScope === 'visayas' || nextScope === 'mindanao')
          ? nextScope
          : 'all';
      window.setTimeout(() => mapRef.current?.zoomToIsland(camTarget), 40);
    },
    [getScopedProvinces, mode, scope, startTimer, stopTimer],
  );

  // Cleanup timers on unmount and start initial round immediately
  useEffect(() => {
    return () => {
      stopTimer();
      if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [stopTimer]);

  const initializedRoundRef = useRef(false);
  useEffect(() => {
    if (features.length > 0 && !initializedRoundRef.current) {
      initializedRoundRef.current = true;
      startRound('all', 'quiz', null);
    }
  }, [features.length, startRound]);

  const finishRound = useCallback(
    (finalScore: number, finalBestStreak: number) => {
      stopTimer();
      const finalElapsed =
        startTimeRef.current !== null ? performance.now() - startTimeRef.current : elapsedMs;
      setElapsedMs(finalElapsed);
      setRoundEnded(true);
      play8BitSfx('win', soundEnabled);

      let scoreBeat = false;
      let timeBeat = false;

      if (!isCustomRetry) {
        const existing = records[scope];
        const prevScore = existing ? existing.bestScore : -1;
        const prevTime = existing?.bestTimeMs ?? null;
        const nextRuns = (existing?.runs ?? 0) + 1;

        if (finalScore > prevScore) scoreBeat = true;
        if (finalScore > 0 && (prevTime === null || finalElapsed < prevTime)) {
          timeBeat = true;
        }

        const updated: RecordsMap = {
          ...records,
          [scope]: {
            bestScore: Math.max(prevScore, finalScore),
            bestTimeMs:
              finalScore > 0
                ? prevTime === null
                  ? finalElapsed
                  : Math.min(prevTime, finalElapsed)
                : prevTime,
            runs: nextRuns,
          },
        };
        setRecords(updated);
        saveRecords(updated);
      }

      setNewRecordFlags({ score: scoreBeat, time: timeBeat });
      setShowSummary(true);
    },
    [elapsedMs, isCustomRetry, records, scope, soundEnabled, stopTimer],
  );

  const proceedNext = useCallback(
    (latestScore?: number, latestBestStreak?: number) => {
      if (autoAdvanceRef.current) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }

      setRevealedProvinceId(null);
      setAwaitingNext(false);
      setWrongCount(0);
      setHintUsed(false);

      const nextIdx = currentIndex + 1;
      if (nextIdx >= queue.length) {
        setCurrentIndex(nextIdx);
        finishRound(latestScore ?? score, latestBestStreak ?? bestStreak);
      } else {
        setCurrentIndex(nextIdx);
      }
    },
    [bestStreak, currentIndex, finishRound, queue.length, score],
  );

  const revealAnswerAndPause = useCallback(
    (target: ProvinceInfo) => {
      setAwaitingNext(true);
      setRevealedProvinceId(target.id);
      setStreak(0);
      setResults((prev) => {
        const next = new Map(prev);
        next.set(target.id, { status: 'missed', points: 0 });
        return next;
      });
      play8BitSfx('fail', soundEnabled);
      showToastMsg(`0 pts — ${target.capital} is in ${target.id}.`, 'bad');

      if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = window.setTimeout(() => {
        proceedNext();
      }, 2500);
    },
    [proceedNext, showToastMsg, soundEnabled],
  );

  const handleDotClick = useCallback(
    (provinceId: string, clientX: number, clientY: number) => {
      const clickedProv = PROVINCE_BY_ID.get(provinceId);
      if (!clickedProv) return;

      if (mode === 'study') {
        showToastMsg(
          `${clickedProv.capital} — Province: ${clickedProv.id} (${clickedProv.region})`,
          'info',
        );
        return;
      }

      if (roundEnded || currentIndex >= queue.length) return;

      if (awaitingNext) {
        proceedNext();
        return;
      }

      const target = queue[currentIndex];
      if (!target) return;

      if (results.has(provinceId)) {
        showToastMsg(
          `Already found: ${clickedProv.capital} (${clickedProv.id})`,
          'info',
        );
        return;
      }

      if (provinceId === target.id) {
        const tryIndex = wrongCount;
        const pts = POINTS_BY_TRY[tryIndex] ?? 0;
        const status: ResultStatus =
          tryIndex === 0 ? 'try1' : tryIndex === 1 ? 'try2' : 'try3';

        const nextScore = score + pts;
        const nextStreak = tryIndex === 0 ? streak + 1 : 0;
        const nextBestStreak = Math.max(bestStreak, nextStreak);

        setScore(nextScore);
        setStreak(nextStreak);
        setBestStreak(nextBestStreak);

        if (tryIndex === 0) {
          setFirstTryCount((c) => c + 1);
          play8BitSfx('try1', soundEnabled);
          spawnPopup(clientX, clientY, `+${pts}!`, '#a7f070');
          showToastMsg(
            `Nice! ${target.capital} is in ${target.id} (+${pts} pts)`,
            'good',
          );
        } else {
          play8BitSfx('try23', soundEnabled);
          spawnPopup(
            clientX,
            clientY,
            `+${pts}`,
            tryIndex === 1 ? '#ffcd75' : '#ef7d57',
          );
          showToastMsg(
            `Found! ${target.capital} is in ${target.id} (+${pts} pts)`,
            'warn',
          );
        }

        setResults((prev) => {
          const next = new Map(prev);
          next.set(target.id, { status, points: pts });
          return next;
        });

        proceedNext(nextScore, nextBestStreak);
      } else {
        const nextWrong = wrongCount + 1;
        setWrongCount(nextWrong);
        setStreak(0);
        play8BitSfx('wrong', soundEnabled);
        spawnPopup(clientX, clientY, 'MISS!', '#ff4f69');
        mapRef.current?.flashWrong(provinceId);

        setShakePrompt(false);
        requestAnimationFrame(() => setShakePrompt(true));
        window.setTimeout(() => setShakePrompt(false), 300);

        if (nextWrong >= MAX_TRIES) {
          revealAnswerAndPause(target);
        } else {
          showToastMsg(
            `Nope! That dot is ${clickedProv.capital} (${clickedProv.id}).`,
            'bad',
          );
        }
      }
    },
    [
      awaitingNext,
      bestStreak,
      currentIndex,
      mode,
      proceedNext,
      queue,
      results,
      revealAnswerAndPause,
      roundEnded,
      score,
      showToastMsg,
      soundEnabled,
      spawnPopup,
      streak,
      wrongCount,
    ],
  );

  const handleLandClick = useCallback(
    (provinceId: string | null, rawName: string) => {
      if (!provinceId) {
        showToastMsg(`${rawName} is not a province.`, 'info');
        return;
      }
      const clickedProv = PROVINCE_BY_ID.get(provinceId);
      if (!clickedProv) return;

      if (mode === 'study') {
        showToastMsg(
          `${clickedProv.id} — Capital: ${clickedProv.capital} (${clickedProv.region})`,
          'info',
        );
        return;
      }

      if (awaitingNext) {
        proceedNext();
        return;
      }

      if (!roundEnded) {
        showToastMsg('Click one of the city dots on the map!', 'info');
      }
    },
    [awaitingNext, mode, proceedNext, roundEnded, showToastMsg],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSummary || showRecords) return;
      const key = e.key.toLowerCase();

      if (awaitingNext && (key === ' ' || key === 'enter')) {
        e.preventDefault();
        proceedNext();
        return;
      }
      if (key === 'h' && mode === 'quiz' && !roundEnded && !awaitingNext) {
        setHintUsed(true);
      } else if (key === 's' && mode === 'quiz' && !roundEnded && !awaitingNext) {
        const cur = queue[currentIndex];
        if (cur) revealAnswerAndPause(cur);
      } else if (key === 'r') {
        mapRef.current?.zoomToIsland('all');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    awaitingNext,
    currentIndex,
    mode,
    proceedNext,
    queue,
    revealAnswerAndPause,
    roundEnded,
    showRecords,
    showSummary,
  ]);

  const currentTarget = queue[currentIndex] ?? null;
  const triesLeft = Math.max(0, MAX_TRIES - wrongCount);
  const currentWorth = awaitingNext ? 0 : (POINTS_BY_TRY[wrongCount] ?? 0);
  const currentScopeRecord = records[scope];

  const reviewItems = useMemo(() => {
    return queue
      .map((province) => {
        const res = results.get(province.id);
        if (!res || res.status === 'try1') return null;
        return { province, status: res.status, points: res.points };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [queue, results]);

  return (
    <div className="relative w-screen h-screen flex flex-col overflow-hidden bg-[#1b3b6f]">
      {/* Top HUD */}
      <header className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2.5 pointer-events-none">
        {/* Left Control Dock */}
        <div className="px-box px-3 py-2.5 flex flex-wrap items-center gap-3 pointer-events-auto">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[#ffcd75] border-2 border-[#f4f4f4] flex items-center justify-center shadow-[inset_-3px_-3px_0_#c97e28,3px_3px_0_#0f0e17]">
              <PixelSunMark />
            </div>
            <div>
              <h1 className="font-pixel-display text-[12px] text-[#ffcd75] leading-none tracking-tight">
                KABISERAS 82
              </h1>
              <p className="text-[16px] text-[#94a3b8] leading-none mt-1">
                Philippine Capitals Atlas
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Select region scope"
              className="px-select"
              value={scope}
              onChange={(e) => {
                const next = e.target.value as QuizScope;
                setScope(next);
                startRound(next, mode, null);
              }}
            >
              {(Object.keys(SCOPE_LABELS) as QuizScope[]).map((k) => (
                <option key={k} value={k}>
                  {SCOPE_LABELS[k]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setMode('quiz');
                startRound(scope, 'quiz', null);
              }}
              className={`px-btn ${mode === 'quiz' ? 'px-btn-active' : ''}`}
            >
              Quiz
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('study');
                startRound(scope, 'study', null);
              }}
              className={`px-btn ${mode === 'study' ? 'px-btn-active' : ''}`}
            >
              Atlas
            </button>

            <button
              type="button"
              onClick={() => setShowRecords(true)}
              className="px-btn"
            >
              Records
            </button>

            <button
              type="button"
              onClick={() => startRound(scope, mode, null)}
              className="px-btn"
            >
              Restart
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="px-btn"
              title="Toggle 8-bit sound effects"
            >
              {soundEnabled ? 'SFX: ON' : 'SFX: OFF'}
            </button>
          </div>
        </div>

        {/* Right Scoreboard HUD */}
        <div className="px-box px-3.5 py-2 pointer-events-auto flex flex-col">
          <div className="flex items-center gap-5">
            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                SCORE
              </span>
              <span className="font-pixel-display text-[13px] text-[#ffcd75] tabular-nums">
                {mode === 'study' ? '---' : score}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                STAGE
              </span>
              <span className="font-pixel-display text-[13px] text-[#f4f4f4] tabular-nums">
                {mode === 'study' ? `${PROVINCES.length}` : `${results.size}/${queue.length}`}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                STREAK
              </span>
              <span className="font-pixel-display text-[13px] text-[#a7f070] tabular-nums">
                {mode === 'study' ? '-' : streak}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                TIME
              </span>
              <span className="font-pixel-display text-[13px] text-[#73eff7] tabular-nums">
                {mode === 'study' ? '--:--.-' : formatMs(elapsedMs)}
              </span>
            </div>
          </div>

          <div className="border-t-2 border-dashed border-[#5a6988] mt-1.5 pt-1 text-center text-[16px] text-[#ffcd75] tabular-nums">
            {isCustomRetry
              ? 'Practice Run (Unranked)'
              : currentScopeRecord
                ? `Best: ${currentScopeRecord.bestScore} pts · Fastest: ${
                    currentScopeRecord.bestTimeMs !== null
                      ? formatMs(currentScopeRecord.bestTimeMs)
                      : '--:--.-'
                  }`
                : `${SCOPE_LABELS[scope]} · No Record Yet`}
          </div>
        </div>
      </header>

      {/* Target Capital Prompt Dock */}
      <div className="absolute top-[94px] max-md:top-auto max-md:bottom-16 left-1/2 -translate-x-1/2 z-19 w-[min(510px,calc(100%-24px))] pointer-events-none">
        <div
          className={`px-box px-4 py-3 text-center pointer-events-auto ${
            shakePrompt ? 'px-shake' : ''
          }`}
        >
          {mode === 'study' ? (
            <>
              <div className="font-pixel-display text-[9px] text-[#73eff7] mb-1.5">
                ATLAS EXPLORE MODE
              </div>
              <div className="font-pixel-display text-[16px] sm:text-[18px] text-[#f4f4f4] leading-snug">
                CLICK ANY CITY DOT
              </div>
              <div className="text-[19px] text-[#ffcd75] mt-1">
                Hover or click any city dot or province to inspect its capital
              </div>
            </>
          ) : roundEnded || !currentTarget ? (
            <>
              <div className="font-pixel-display text-[9px] text-[#a7f070] mb-1.5">
                QUEST CLEARED
              </div>
              <div className="font-pixel-display text-[18px] text-[#ffcd75] tabular-nums">
                {score} PTS
              </div>
              <div className="text-[19px] text-[#c0cbdc] mt-1 tabular-nums">
                Time: {formatMs(elapsedMs)} · 1st-try: {firstTryCount}/{queue.length}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-pixel-display text-[9px] text-[#73eff7] tabular-nums">
                  {awaitingNext
                    ? 'OUT OF TRIES · +0 PTS'
                    : `WORTH: +${currentWorth} PTS`}
                </span>
                <span
                  className="inline-flex items-center gap-1"
                  aria-label={`${triesLeft} tries remaining`}
                >
                  {Array.from({ length: MAX_TRIES }).map((_, idx) => (
                    <PixelHeart key={idx} filled={idx < triesLeft} />
                  ))}
                </span>
              </div>

              <div className="font-pixel-display text-[15px] sm:text-[20px] leading-snug text-[#f4f4f4] drop-shadow-[3px_3px_0_#0f0e17]">
                {currentTarget.promptCapital || currentTarget.capital}
              </div>

              <div
                className={`text-[19px] min-h-[24px] mt-1 ${
                  awaitingNext ? 'text-[#ff4f69] font-bold' : 'text-[#ffcd75]'
                }`}
              >
                {awaitingNext
                  ? `Answer: ${currentTarget.capital} in ${currentTarget.id} (+0 pts)`
                  : hintUsed
                    ? `Region clue: ${currentTarget.region}`
                    : 'Click the dot on the map where this capital is located'}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                {!awaitingNext ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setHintUsed(true)}
                      className="px-btn"
                      title="Show region clue (H)"
                    >
                      Hint (H)
                    </button>
                    <button
                      type="button"
                      onClick={() => revealAnswerAndPause(currentTarget)}
                      className="px-btn"
                      title="Reveal answer for 0 points (S)"
                    >
                      Give Up (S)
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => proceedNext()}
                    className="px-btn px-btn-warn"
                  >
                    Next (Space)
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Interactive Pixel SVG Map */}
      <PhilippinePixelMap
        ref={mapRef}
        features={features}
        mode={mode}
        activeProvinceIds={activeProvinceIds}
        results={results}
        revealedProvinceId={revealedProvinceId}
        onDotClick={handleDotClick}
        onLandClick={handleLandClick}
      />

      {/* Legend */}
      <aside className="px-box absolute left-3 bottom-4 z-20 px-3 py-2.5 hidden md:flex flex-col gap-1 text-[17px]">
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 bg-[#38b764] border-2 border-[#0f0e17] shrink-0" />
          <span>1st Try (+100)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 bg-[#ffcd75] border-2 border-[#0f0e17] shrink-0" />
          <span>2nd Try (+60)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 bg-[#ef7d57] border-2 border-[#0f0e17] shrink-0" />
          <span>3rd Try (+30)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 bg-[#b13e53] border-2 border-[#0f0e17] shrink-0" />
          <span>Revealed (+0)</span>
        </div>
      </aside>

      {/* Camera & Zoom Controls */}
      <div className="absolute right-3 bottom-4 z-20 flex flex-col gap-2">
        <div className="px-box p-1.5 flex flex-col gap-1.5">
          <button type="button" onClick={() => mapRef.current?.zoomToIsland('all')} className="px-btn !px-2.5 !py-1.5">
            PH
          </button>
          <button type="button" onClick={() => mapRef.current?.zoomToIsland('luzon')} className="px-btn !px-2.5 !py-1.5">
            LUZ
          </button>
          <button type="button" onClick={() => mapRef.current?.zoomToIsland('visayas')} className="px-btn !px-2.5 !py-1.5">
            VIS
          </button>
          <button type="button" onClick={() => mapRef.current?.zoomToIsland('mindanao')} className="px-btn !px-2.5 !py-1.5">
            MIN
          </button>
        </div>

        <div className="px-box p-1.5 flex flex-col gap-1.5">
          <button type="button" onClick={() => mapRef.current?.zoomBy(1.6)} className="px-btn !px-2.5 !py-1.5" aria-label="Zoom in">
            +
          </button>
          <button type="button" onClick={() => mapRef.current?.zoomBy(1 / 1.6)} className="px-btn !px-2.5 !py-1.5" aria-label="Zoom out">
            -
          </button>
          <button type="button" onClick={() => mapRef.current?.zoomToIsland('all')} className="px-btn !px-2.5 !py-1.5" title="Reset Camera (R)">
            RST
          </button>
        </div>
      </div>

      {/* Floating Arcade Score Popups */}
      {popups.map((p) => (
        <div
          key={p.id}
          className="fixed font-pixel-display text-[13px] pointer-events-none z-40 px-float-pop"
          style={{
            left: `${p.x}px`,
            top: `${p.y - 12}px`,
            color: p.color,
            textShadow: '2px 2px 0 #0f0e17, -2px -2px 0 #0f0e17',
          }}
        >
          {p.text}
        </div>
      ))}

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`px-box fixed bottom-5 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 font-pixel-display text-[10px] leading-relaxed max-w-[calc(100vw-32px)] text-center ${
            toast.variant === 'good'
              ? '!border-[#a7f070] text-[#a7f070]'
              : toast.variant === 'warn'
                ? '!border-[#ffcd75] text-[#ffcd75]'
                : toast.variant === 'bad'
                  ? '!border-[#ff4f69] text-[#ff4f69]'
                  : '!border-[#73eff7] text-[#73eff7]'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Modals */}
      {showSummary && (
        <SummaryModal
          score={score}
          elapsedMs={elapsedMs}
          firstTryCount={firstTryCount}
          totalCount={queue.length}
          bestStreak={bestStreak}
          isNewScoreRecord={newRecordFlags.score}
          isNewTimeRecord={newRecordFlags.time}
          reviewItems={reviewItems}
          onRetryMissed={() => {
            const missed = reviewItems.map((item) => item.province);
            setShowSummary(false);
            if (missed.length > 0) startRound(scope, 'quiz', missed);
          }}
          onViewMap={() => setShowSummary(false)}
          onPlayAgain={() => {
            setShowSummary(false);
            startRound(scope, 'quiz', null);
          }}
        />
      )}

      {showRecords && (
        <RecordsModal
          records={records}
          onClear={() => {
            clearRecords();
            setRecords({});
          }}
          onClose={() => setShowRecords(false)}
        />
      )}
    </div>
  );
}
