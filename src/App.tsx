import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as topojson from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { FeatureCollection } from 'geojson';
import phRegionsTopo from './data/ph-regions-topo.json';
import {
  HUCS,
  HUC_BY_ID,
  MAX_TRIES,
  PROVINCES,
  PROVINCE_BY_ID,
  SCOPE_LABELS,
  STREAK_BONUS_BASE,
  STREAK_STEP,
  VARIATION_LABELS,
  calculateQuestionPoints,
  clearRecords,
  formatMs,
  getScopeLabel,
  isTypedAnswerMatch,
  isTypedHucMatch,
  loadRecords,
  makeRecordKey,
  resolveFeatureProvinceId,
  saveRecords,
  type GameVariation,
  type GeoFeatureProperties,
  type HucInfo,
  type InputMethod,
  type IslandGroup,
  type ProvinceInfo,
  type QuizScope,
  type RecordsMap,
  type ResultStatus,
} from './data/provinces';
import {
  PhilippinePixelMap,
  type MapDotItem,
  type MapFeature,
  type PhilippinePixelMapHandle,
} from './components/PhilippinePixelMap';
import {
  MobileMenuModal,
  RecordsModal,
  SummaryModal,
  type SummaryReviewItem,
} from './components/Modals';
import { TimerDisplay } from './components/TimerDisplay';
import { PixelHeart, PixelSunMark } from './components/PixelIcons';
import { play8BitSfx } from './utils/sound';

type ProvinceAskKind =
  | 'find-capital-dot'
  | 'find-province'
  | 'capital-to-province'
  | 'province-to-capital';

type QuizQuestion =
  | {
      kind: 'province-quiz';
      province: ProvinceInfo;
      askKind: ProvinceAskKind;
    }
  | {
      kind: 'huc-quiz';
      huc: HucInfo;
      askKind: 'find-huc';
    };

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
      const provinceId = resolveFeatureProvinceId(props);
      const rawName = props.adm2_en || props.ADM2_EN || props.name || 'Unknown';
      let island: IslandGroup | null = provinceId
        ? (PROVINCE_BY_ID.get(provinceId)?.island ?? null)
        : null;
      if (!island) {
        if (rawName.includes('NCR')) {
          island = 'luzon';
        } else if (
          rawName.includes('Isabela') ||
          rawName.includes('Special Geographic Area')
        ) {
          island = 'mindanao';
        }
      }
      flat.push({
        ...feat,
        _provinceId: provinceId,
        _rawName: rawName,
        _island: island,
      });
    }
  }
  return flat;
}

function getQuestionTargetId(question: QuizQuestion): string {
  return question.kind === 'huc-quiz' ? question.huc.id : question.province.id;
}

function getQuestionTargetKind(question: QuizQuestion): 'province' | 'dot' {
  if (question.kind === 'huc-quiz') return 'dot';
  return question.askKind === 'find-province' ||
    question.askKind === 'capital-to-province'
    ? 'province'
    : 'dot';
}

function getHucFocusScale(huc: HucInfo): number {
  if (huc.area.startsWith('NCR')) return 24;
  if (huc.area === 'Cebu' || huc.area === 'Cebu (Mactan)') return 18;
  return 8;
}

function makeQuestionResultKey(targetId: string, kind: 'province' | 'dot'): string {
  return `${kind}__${targetId}`;
}

function buildProvinceQuestions(
  pool: ProvinceInfo[],
  variation: Exclude<GameVariation, 'study' | 'hucs'>,
): QuizQuestion[] {
  if (variation === 'mixed-map') {
    const both: QuizQuestion[] = [];
    for (const province of pool) {
      both.push({ kind: 'province-quiz', province, askKind: 'find-province' });
      both.push({ kind: 'province-quiz', province, askKind: 'find-capital-dot' });
    }
    return shuffle(both);
  }

  const shuffled = shuffle(pool);
  return shuffled.map((province, index) => {
    let askKind: ProvinceAskKind = 'find-capital-dot';
    if (variation === 'provinces') {
      askKind = 'find-province';
    } else if (variation === 'pairs') {
      askKind = index % 2 === 0 ? 'capital-to-province' : 'province-to-capital';
    }
    return { kind: 'province-quiz', province, askKind };
  });
}

function buildHucQuestions(pool: HucInfo[]): QuizQuestion[] {
  return shuffle(pool).map((huc) => ({
    kind: 'huc-quiz',
    huc,
    askKind: 'find-huc',
  }));
}

export default function App() {
  const mapRef = useRef<PhilippinePixelMapHandle | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const promptBoxRef = useRef<HTMLDivElement | null>(null);

  // Offline bundled map data
  const features = useMemo<MapFeature[]>(() => buildLocalFeatures(), []);

  // Game settings & records
  const [variation, setVariation] = useState<GameVariation>('capitals');
  const [inputMethod, setInputMethod] = useState<InputMethod>('map');
  const [scope, setScope] = useState<QuizScope>('all');
  const [hardMode, setHardMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [records, setRecords] = useState<RecordsMap>(() => loadRecords());
  const [showRecords, setShowRecords] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  // Active round state
  const [isCustomRetry, setIsCustomRetry] = useState(false);
  const [queue, setQueue] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [awaitingNext, setAwaitingNext] = useState(false);
  const [revealedTarget, setRevealedTarget] = useState<{
    provinceId: string;
    kind: 'province' | 'dot';
  } | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  const [hintsUsedCount, setHintsUsedCount] = useState(0);
  const [typedGuess, setTypedGuess] = useState('');
  const [score, setScore] = useState(0);
  const [streakBonusTotal, setStreakBonusTotal] = useState(0);
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [questionResults, setQuestionResults] = useState<
    Map<string, { question: QuizQuestion; status: ResultStatus; points: number }>
  >(() => new Map());
  const [roundEnded, setRoundEnded] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [newRecordFlags, setNewRecordFlags] = useState({ score: false, time: false });

  // Isolated Timer State (zero root re-renders while ticking)
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerStartMs, setTimerStartMs] = useState<number | null>(null);
  const [finalElapsedMs, setFinalElapsedMs] = useState(0);

  // Visual feedback
  const [shakePrompt, setShakePrompt] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [popups, setPopups] = useState<ScorePopup[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const autoAdvanceRef = useRef<number | null>(null);
  const popupIdRef = useRef(0);

  const { provinceResults, dotResults } = useMemo(() => {
    const provMap = new Map<string, { status: ResultStatus; points: number }>();
    const dotMap = new Map<string, { status: ResultStatus; points: number }>();
    for (const { question, status, points } of questionResults.values()) {
      if (question.kind === 'huc-quiz') {
        dotMap.set(question.huc.id, { status, points });
        continue;
      }
      const kind = getQuestionTargetKind(question);
      if (variation === 'mixed-map') {
        if (kind === 'province') {
          provMap.set(question.province.id, { status, points });
        } else {
          dotMap.set(question.province.id, { status, points });
        }
      } else {
        provMap.set(question.province.id, { status, points });
        dotMap.set(question.province.id, { status, points });
      }
    }
    return { provinceResults: provMap, dotResults: dotMap };
  }, [questionResults, variation]);

  const displayProvinceResults = useMemo(
    () =>
      hardMode && !roundEnded
        ? new Map<string, { status: ResultStatus; points: number }>()
        : provinceResults,
    [hardMode, provinceResults, roundEnded],
  );

  const displayDotResults = useMemo(
    () =>
      hardMode && !roundEnded
        ? new Map<string, { status: ResultStatus; points: number }>()
        : dotResults,
    [dotResults, hardMode, roundEnded],
  );

  const dots = useMemo<MapDotItem[]>(() => {
    if (variation === 'hucs') {
      return HUCS.map((h) => ({
        id: h.id,
        title: h.id.toUpperCase(),
        line1: `${h.area} · ${h.region}`,
        lng: h.lng,
        lat: h.lat,
      }));
    }
    return PROVINCES.map((p) => ({
      id: p.id,
      title: p.capital.toUpperCase(),
      line1: `Province: ${p.id}${p.note ? ` (${p.note})` : ''}`,
      line2: p.region,
      lng: p.lng,
      lat: p.lat,
    }));
  }, [variation]);

  const activeIsland: 'all' | IslandGroup =
    scope === 'luzon' || scope === 'visayas' || scope === 'mindanao'
      ? scope
      : 'all';

  const activeProvinceIds = useMemo(() => {
    if (variation === 'study' || variation === 'hucs') {
      if (scope === 'luzon' || scope === 'visayas' || scope === 'mindanao') {
        return new Set(PROVINCES.filter((p) => p.island === scope).map((p) => p.id));
      }
      return new Set(PROVINCES.map((p) => p.id));
    }
    if (queue.length === 0) {
      return new Set(PROVINCES.map((p) => p.id));
    }
    return new Set(
      queue
        .filter(
          (q): q is Extract<QuizQuestion, { kind: 'province-quiz' }> =>
            q.kind === 'province-quiz',
        )
        .map((q) => q.province.id),
    );
  }, [queue, scope, variation]);

  const activeDotIds = useMemo(() => {
    if (variation !== 'hucs') return undefined;
    if (queue.length === 0) {
      return new Set(HUCS.map((h) => h.id));
    }
    return new Set(
      queue
        .filter(
          (q): q is Extract<QuizQuestion, { kind: 'huc-quiz' }> =>
            q.kind === 'huc-quiz',
        )
        .map((q) => q.huc.id),
    );
  }, [queue, variation]);

  const showToastMsg = useCallback(
    (message: string, variant: ToastState['variant'] = 'info') => {
      setToast({ message, variant });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
    },
    [],
  );

  const spawnPopup = useCallback((x: number, y: number, text: string, color: string) => {
    const id = ++popupIdRef.current;
    setPopups((prev) => [...prev, { id, x, y, text, color }]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 900);
  }, []);

  const getScopedProvinces = useCallback((targetScope: QuizScope): ProvinceInfo[] => {
    if (targetScope === 'luzon') return PROVINCES.filter((p) => p.island === 'luzon');
    if (targetScope === 'visayas') return PROVINCES.filter((p) => p.island === 'visayas');
    if (targetScope === 'mindanao') return PROVINCES.filter((p) => p.island === 'mindanao');
    if (targetScope === 'quick15') return shuffle(PROVINCES).slice(0, 15);
    return [...PROVINCES];
  }, []);

  const getScopedHucs = useCallback((targetScope: QuizScope): HucInfo[] => {
    if (targetScope === 'luzon') return HUCS.filter((h) => h.island === 'luzon');
    if (targetScope === 'visayas') return HUCS.filter((h) => h.island === 'visayas');
    if (targetScope === 'mindanao') return HUCS.filter((h) => h.island === 'mindanao');
    if (targetScope === 'quick15') return shuffle(HUCS).slice(0, 15);
    return [...HUCS];
  }, []);

  const focusQuestionTarget = useCallback((question: QuizQuestion) => {
    if (question.kind === 'huc-quiz') {
      mapRef.current?.focusPoint(
        question.huc.lng,
        question.huc.lat,
        getHucFocusScale(question.huc),
      );
    } else {
      mapRef.current?.focusProvince(question.province.id);
    }
  }, []);

  const startRound = useCallback(
    (
      nextScope: QuizScope = scope,
      nextVariation: GameVariation = variation,
      nextInput: InputMethod = inputMethod,
      customPool: ProvinceInfo[] | null = null,
      customQuestions: QuizQuestion[] | null = null,
    ) => {
      if (autoAdvanceRef.current) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }

      const nextQueue =
        nextVariation === 'study'
          ? []
          : customQuestions
            ? shuffle(customQuestions)
            : nextVariation === 'hucs'
              ? buildHucQuestions(getScopedHucs(nextScope))
              : buildProvinceQuestions(
                  customPool ? [...customPool] : getScopedProvinces(nextScope),
                  nextVariation,
                );

      setIsCustomRetry(Boolean(customPool || customQuestions));
      setQueue(nextQueue);
      setCurrentIndex(0);
      setWrongCount(0);
      setAwaitingNext(false);
      setRevealedTarget(null);
      setHintUsed(false);
      setHintsUsedCount(0);
      setTypedGuess('');
      setScore(0);
      setStreakBonusTotal(0);
      setFirstTryCount(0);
      setStreak(0);
      setBestStreak(0);
      setQuestionResults(new Map());
      setRoundEnded(false);
      setShowSummary(false);
      setNewRecordFlags({ score: false, time: false });

      if (nextVariation !== 'study') {
        setTimerStartMs(performance.now());
        setFinalElapsedMs(0);
        setTimerRunning(true);
      } else {
        setTimerRunning(false);
        setTimerStartMs(null);
        setFinalElapsedMs(0);
      }

      const camTarget: 'all' | IslandGroup =
        !customPool &&
        !customQuestions &&
        (nextScope === 'luzon' || nextScope === 'visayas' || nextScope === 'mindanao')
          ? nextScope
          : 'all';
      window.setTimeout(() => {
        if (
          nextInput === 'type' &&
          nextVariation !== 'study' &&
          nextVariation !== 'pairs' &&
          nextQueue[0]
        ) {
          focusQuestionTarget(nextQueue[0]);
        } else {
          mapRef.current?.zoomToIsland(camTarget);
        }
      }, 40);
    },
    [
      focusQuestionTarget,
      getScopedHucs,
      getScopedProvinces,
      inputMethod,
      scope,
      variation,
    ],
  );

  // Cleanup timers on unmount & start initial round
  useEffect(() => {
    return () => {
      if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const initializedRoundRef = useRef(false);
  useEffect(() => {
    if (features.length > 0 && !initializedRoundRef.current) {
      initializedRoundRef.current = true;
      startRound('all', 'capitals', 'map', null);
    }
  }, [features.length, startRound]);

  // Focus input & auto-zoom map target in Type mode when moving to next question
  const currentQuestion = queue[currentIndex] ?? null;
  useEffect(() => {
    if (
      variation !== 'study' &&
      inputMethod === 'type' &&
      !roundEnded &&
      !awaitingNext &&
      currentQuestion
    ) {
      if (variation !== 'pairs') {
        focusQuestionTarget(currentQuestion);
      }
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [
    awaitingNext,
    currentIndex,
    currentQuestion,
    focusQuestionTarget,
    inputMethod,
    roundEnded,
    variation,
  ]);

  const finishRound = useCallback(
    (finalScore: number) => {
      const elapsed =
        timerStartMs !== null ? performance.now() - timerStartMs : finalElapsedMs;
      setTimerRunning(false);
      setFinalElapsedMs(elapsed);
      setRoundEnded(true);
      play8BitSfx('win', soundEnabled);

      let scoreBeat = false;
      let timeBeat = false;

      if (!isCustomRetry && variation !== 'study') {
        const key = makeRecordKey(variation, inputMethod, scope, hardMode);
        const existing = records[key];
        const prevScore = existing ? existing.bestScore : -1;
        const prevTime = existing?.bestTimeMs ?? null;
        const nextRuns = (existing?.runs ?? 0) + 1;

        if (finalScore > prevScore) scoreBeat = true;
        if (finalScore > 0 && (prevTime === null || elapsed < prevTime)) {
          timeBeat = true;
        }

        const updated: RecordsMap = {
          ...records,
          [key]: {
            bestScore: Math.max(prevScore, finalScore),
            bestTimeMs:
              finalScore > 0
                ? prevTime === null
                  ? elapsed
                  : Math.min(prevTime, elapsed)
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
    [
      finalElapsedMs,
      hardMode,
      inputMethod,
      isCustomRetry,
      records,
      scope,
      soundEnabled,
      timerStartMs,
      variation,
    ],
  );

  const proceedNext = useCallback(
    (latestScore?: number) => {
      if (autoAdvanceRef.current) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }

      setRevealedTarget(null);
      setAwaitingNext(false);
      setWrongCount(0);
      setHintUsed(false);
      setTypedGuess('');

      const nextIdx = currentIndex + 1;
      if (nextIdx >= queue.length) {
        setCurrentIndex(nextIdx);
        finishRound(latestScore ?? score);
      } else {
        setCurrentIndex(nextIdx);
      }
    },
    [currentIndex, finishRound, queue.length, score],
  );

  const revealAnswerAndPause = useCallback(
    (question: QuizQuestion) => {
      const targetId = getQuestionTargetId(question);
      const targetKind = getQuestionTargetKind(question);
      setAwaitingNext(true);
      setRevealedTarget({ provinceId: targetId, kind: targetKind });
      setStreak(0);
      setQuestionResults((prev) => {
        const next = new Map(prev);
        next.set(makeQuestionResultKey(targetId, targetKind), {
          question,
          status: 'missed',
          points: 0,
        });
        return next;
      });
      play8BitSfx('fail', soundEnabled);

      let revealMsg: string;
      if (question.kind === 'huc-quiz') {
        revealMsg = `0 pts — That HUC is ${question.huc.id} (${question.huc.area}).`;
      } else if (variation === 'mixed-map') {
        revealMsg =
          targetKind === 'province'
            ? `0 pts — That province is ${question.province.id}.`
            : `0 pts — That dot is ${question.province.capital}.`;
      } else {
        revealMsg = `0 pts — ${question.province.capital} is the capital of ${question.province.id}.`;
      }
      showToastMsg(revealMsg, 'bad');

      if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = window.setTimeout(() => {
        proceedNext();
      }, 2600);
    },
    [proceedNext, showToastMsg, soundEnabled, variation],
  );

  const recordCorrectAnswer = useCallback(
    (question: QuizQuestion, popupX: number, popupY: number) => {
      const targetId = getQuestionTargetId(question);
      const targetKind = getQuestionTargetKind(question);
      const tryIndex = wrongCount;
      const basePts = calculateQuestionPoints(tryIndex, hintUsed);
      const status: ResultStatus =
        tryIndex === 0 ? 'try1' : tryIndex === 1 ? 'try2' : 'try3';

      const nextStreak = tryIndex === 0 ? streak + 1 : 0;
      const hitStreakBonus = nextStreak > 0 && nextStreak % STREAK_STEP === 0;
      const bonusPts = hitStreakBonus
        ? STREAK_BONUS_BASE * (nextStreak / STREAK_STEP)
        : 0;

      const totalEarned = basePts + bonusPts;
      const nextScore = score + totalEarned;
      const nextBestStreak = Math.max(bestStreak, nextStreak);

      setScore(nextScore);
      setStreak(nextStreak);
      setBestStreak(nextBestStreak);
      if (bonusPts > 0) {
        setStreakBonusTotal((b) => b + bonusPts);
      }

      if (tryIndex === 0) {
        setFirstTryCount((c) => c + 1);
      }

      let answerLabel: string;
      if (question.kind === 'huc-quiz') {
        answerLabel = `${question.huc.id} (${question.huc.area})`;
      } else if (variation === 'mixed-map') {
        answerLabel =
          targetKind === 'province'
            ? question.province.id
            : question.province.capital;
      } else {
        answerLabel = `${question.province.capital} · ${question.province.id}`;
      }

      const hintSuffix = hintUsed ? ', hint -50%' : '';
      if (hitStreakBonus) {
        play8BitSfx('bonus', soundEnabled);
        spawnPopup(popupX, popupY, `+${basePts} (+${bonusPts} BONUS!)`, '#ffcd75');
        showToastMsg(
          `${nextStreak} STREAK! +${bonusPts} bonus pts (${answerLabel}${hintSuffix})`,
          'good',
        );
      } else if (tryIndex === 0) {
        play8BitSfx('try1', soundEnabled);
        spawnPopup(popupX, popupY, `+${basePts}!`, hintUsed ? '#ffcd75' : '#a7f070');
        showToastMsg(
          `Nice! ${answerLabel} (+${basePts} pts${hintSuffix})`,
          'good',
        );
      } else {
        play8BitSfx('try23', soundEnabled);
        spawnPopup(
          popupX,
          popupY,
          `+${basePts}`,
          tryIndex === 1 ? '#ffcd75' : '#ef7d57',
        );
        showToastMsg(
          `Found! ${answerLabel} (+${basePts} pts${hintSuffix})`,
          'warn',
        );
      }

      setQuestionResults((prev) => {
        const next = new Map(prev);
        next.set(makeQuestionResultKey(targetId, targetKind), {
          question,
          status,
          points: totalEarned,
        });
        return next;
      });

      proceedNext(nextScore);
    },
    [
      bestStreak,
      hintUsed,
      proceedNext,
      score,
      showToastMsg,
      soundEnabled,
      spawnPopup,
      streak,
      variation,
      wrongCount,
    ],
  );

  const recordWrongGuess = useCallback(
    (
      question: QuizQuestion,
      popupX: number,
      popupY: number,
      feedbackMessage: string,
      flashId?: string,
    ) => {
      const nextWrong = wrongCount + 1;
      setWrongCount(nextWrong);
      setStreak(0);
      play8BitSfx('wrong', soundEnabled);
      spawnPopup(popupX, popupY, 'MISS!', '#ff4f69');
      if (flashId) {
        mapRef.current?.flashWrong(flashId);
      }

      setShakePrompt(false);
      requestAnimationFrame(() => setShakePrompt(true));
      window.setTimeout(() => setShakePrompt(false), 300);

      if (nextWrong >= MAX_TRIES) {
        revealAnswerAndPause(question);
      } else {
        showToastMsg(feedbackMessage, 'bad');
      }
    },
    [revealAnswerAndPause, showToastMsg, soundEnabled, spawnPopup, wrongCount],
  );

  // Determine which map click target the current question expects
  const currentClickTarget: 'dot' | 'province' | 'none' = useMemo(() => {
    if (variation === 'study' || inputMethod === 'type' || !currentQuestion) {
      return variation === 'study' ? 'dot' : 'none';
    }
    if (currentQuestion.kind === 'huc-quiz') return 'dot';
    return currentQuestion.askKind === 'find-province' ||
      currentQuestion.askKind === 'capital-to-province'
      ? 'province'
      : 'dot';
  }, [currentQuestion, inputMethod, variation]);

  const showDotsOnMap = useMemo(() => {
    if (variation === 'provinces') return false;
    return true;
  }, [variation]);

  const targetPromptHighlight = useMemo(() => {
    if (
      variation === 'study' ||
      inputMethod !== 'type' ||
      variation === 'pairs' ||
      roundEnded ||
      awaitingNext ||
      !currentQuestion
    ) {
      return null;
    }
    if (currentQuestion.kind === 'huc-quiz') {
      return {
        provinceId: currentQuestion.huc.id,
        kind: 'dot' as const,
      };
    }
    return {
      provinceId: currentQuestion.province.id,
      kind:
        currentQuestion.askKind === 'find-province'
          ? ('province' as const)
          : ('dot' as const),
    };
  }, [awaitingNext, currentQuestion, inputMethod, roundEnded, variation]);

  const handleDotClick = useCallback(
    (dotId: string, clientX: number, clientY: number) => {
      if (variation === 'hucs') {
        const clickedHuc = HUC_BY_ID.get(dotId);
        if (!clickedHuc) return;
        if (roundEnded || !currentQuestion || currentQuestion.kind !== 'huc-quiz') {
          return;
        }
        if (awaitingNext) {
          proceedNext();
          return;
        }
        if (inputMethod === 'type') {
          showToastMsg('Type your answer in the box above!', 'info');
          return;
        }
        if (!hardMode && dotResults.has(dotId)) {
          showToastMsg(`Already found: ${clickedHuc.id}`, 'info');
          return;
        }
        if (dotId === currentQuestion.huc.id) {
          recordCorrectAnswer(currentQuestion, clientX, clientY);
        } else {
          recordWrongGuess(
            currentQuestion,
            clientX,
            clientY,
            `Nope! That dot is ${clickedHuc.id}.`,
            dotId,
          );
        }
        return;
      }

      const clickedProv = PROVINCE_BY_ID.get(dotId);
      if (!clickedProv) return;

      if (variation === 'study') {
        showToastMsg(
          `${clickedProv.capital} — Province: ${clickedProv.id} (${clickedProv.region})`,
          'info',
        );
        return;
      }

      if (roundEnded || !currentQuestion || currentQuestion.kind !== 'province-quiz') {
        return;
      }
      if (awaitingNext) {
        proceedNext();
        return;
      }

      if (inputMethod === 'type') {
        showToastMsg('Type your answer in the box above!', 'info');
        return;
      }

      if (currentClickTarget === 'province') {
        // Clicking the dot in a province-click question still counts cleanly for that province!
        if (!hardMode && provinceResults.has(dotId)) {
          showToastMsg(`Already answered: ${clickedProv.id}`, 'info');
          return;
        }
        if (dotId === currentQuestion.province.id) {
          recordCorrectAnswer(currentQuestion, clientX, clientY);
        } else {
          recordWrongGuess(
            currentQuestion,
            clientX,
            clientY,
            `Nope! That was ${clickedProv.id}.`,
            dotId,
          );
        }
        return;
      }

      if (!hardMode && dotResults.has(dotId)) {
        showToastMsg(
          variation === 'mixed-map'
            ? `Already found: ${clickedProv.capital}`
            : `Already found: ${clickedProv.capital} (${clickedProv.id})`,
          'info',
        );
        return;
      }

      if (dotId === currentQuestion.province.id) {
        recordCorrectAnswer(currentQuestion, clientX, clientY);
      } else {
        recordWrongGuess(
          currentQuestion,
          clientX,
          clientY,
          variation === 'mixed-map'
            ? `Nope! That dot is ${clickedProv.capital}.`
            : `Nope! That dot is ${clickedProv.capital} (${clickedProv.id}).`,
          dotId,
        );
      }
    },
    [
      awaitingNext,
      currentClickTarget,
      currentQuestion,
      dotResults,
      hardMode,
      inputMethod,
      proceedNext,
      provinceResults,
      recordCorrectAnswer,
      recordWrongGuess,
      roundEnded,
      showToastMsg,
      variation,
    ],
  );

  const handleLandClick = useCallback(
    (
      provinceId: string | null,
      rawName: string,
      clientX: number,
      clientY: number,
    ) => {
      if (variation === 'hucs') {
        if (roundEnded || !currentQuestion) return;
        if (awaitingNext) {
          proceedNext();
          return;
        }
        if (inputMethod === 'type') {
          showToastMsg('Type the HUC name in the box above!', 'info');
        } else {
          showToastMsg('Click one of the HUC dots on the map!', 'info');
        }
        return;
      }

      if (!provinceId) {
        showToastMsg(`${rawName} is not a province.`, 'info');
        return;
      }
      const clickedProv = PROVINCE_BY_ID.get(provinceId);
      if (!clickedProv) return;

      if (variation === 'study') {
        showToastMsg(
          `${clickedProv.id} — Capital: ${clickedProv.capital} (${clickedProv.region})`,
          'info',
        );
        return;
      }

      if (roundEnded || !currentQuestion || currentQuestion.kind !== 'province-quiz') {
        return;
      }
      if (awaitingNext) {
        proceedNext();
        return;
      }

      if (inputMethod === 'type') {
        showToastMsg('Type your answer in the box above!', 'info');
        return;
      }

      if (currentClickTarget === 'dot') {
        showToastMsg('Click one of the city dots on the map!', 'info');
        return;
      }

      if (!hardMode && provinceResults.has(provinceId)) {
        showToastMsg(
          variation === 'mixed-map'
            ? `Already found: ${clickedProv.id}`
            : `Already answered: ${clickedProv.id} (${clickedProv.capital})`,
          'info',
        );
        return;
      }

      if (provinceId === currentQuestion.province.id) {
        recordCorrectAnswer(currentQuestion, clientX, clientY);
      } else {
        recordWrongGuess(
          currentQuestion,
          clientX,
          clientY,
          `Nope! That province is ${clickedProv.id}.`,
          provinceId,
        );
      }
    },
    [
      awaitingNext,
      currentClickTarget,
      currentQuestion,
      hardMode,
      inputMethod,
      proceedNext,
      provinceResults,
      recordCorrectAnswer,
      recordWrongGuess,
      roundEnded,
      showToastMsg,
      variation,
    ],
  );

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (variation === 'study' || roundEnded || !currentQuestion) return;
    if (awaitingNext) {
      proceedNext();
      return;
    }
    const trimmed = typedGuess.trim();
    if (!trimmed) return;

    const rect = promptBoxRef.current?.getBoundingClientRect();
    const popX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const popY = rect ? rect.bottom + 8 : 220;

    let isMatch = false;
    if (currentQuestion.kind === 'huc-quiz') {
      isMatch = isTypedHucMatch(trimmed, currentQuestion.huc);
    } else {
      const answerType: 'province' | 'capital' =
        currentQuestion.askKind === 'find-province' ||
        currentQuestion.askKind === 'capital-to-province'
          ? 'province'
          : 'capital';
      isMatch = isTypedAnswerMatch(trimmed, currentQuestion.province, answerType);
    }

    if (isMatch) {
      recordCorrectAnswer(currentQuestion, popX, popY);
    } else {
      setTypedGuess('');
      recordWrongGuess(
        currentQuestion,
        popX,
        popY,
        `Not "${trimmed}" — try again!`,
      );
    }
  };

  const activateHint = useCallback(() => {
    if (variation === 'study' || roundEnded || awaitingNext || hintUsed) return;
    setHintUsed(true);
    setHintsUsedCount((c) => c + 1);
  }, [awaitingNext, hintUsed, roundEnded, variation]);

  const handleSelectScope = useCallback(
    (nextScope: QuizScope) => {
      setScope(nextScope);
      startRound(nextScope, variation, inputMethod, null);
    },
    [inputMethod, startRound, variation],
  );

  // Keyboard shortcuts (ignored while typing inside input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSummary || showRecords || showMobileMenu) return;
      const isTypingInInput = document.activeElement?.tagName === 'INPUT';
      const key = e.key.toLowerCase();

      if (awaitingNext && (key === ' ' || key === 'enter')) {
        e.preventDefault();
        proceedNext();
        return;
      }
      if (isTypingInInput) return;

      if (key === 'h' && variation !== 'study' && !roundEnded && !awaitingNext && !hintUsed) {
        activateHint();
      } else if (key === 'r') {
        mapRef.current?.zoomToIsland('all');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activateHint,
    awaitingNext,
    hintUsed,
    proceedNext,
    roundEnded,
    showMobileMenu,
    showRecords,
    showSummary,
    variation,
  ]);

  const triesLeft = Math.max(0, MAX_TRIES - wrongCount);
  const currentWorth = awaitingNext
    ? 0
    : calculateQuestionPoints(wrongCount, hintUsed);
  const activeVariationForRecords: Exclude<GameVariation, 'study'> =
    variation === 'study' ? 'capitals' : variation;
  const currentScopeRecord =
    records[makeRecordKey(activeVariationForRecords, inputMethod, scope, hardMode)];

  const streakProgressInCycle = streak % STREAK_STEP;
  const nextMilestoneBonus =
    STREAK_BONUS_BASE * (Math.floor(streak / STREAK_STEP) + 1);

  interface AppReviewItem extends SummaryReviewItem {
    question: QuizQuestion;
  }

  const reviewItems = useMemo<AppReviewItem[]>(() => {
    const items: AppReviewItem[] = [];
    for (const q of queue) {
      const targetId = getQuestionTargetId(q);
      const kind = getQuestionTargetKind(q);
      const itemKey = makeQuestionResultKey(targetId, kind);
      const res = questionResults.get(itemKey);
      if (!res || res.status === 'try1') continue;
      if (q.kind === 'huc-quiz') {
        items.push({
          key: itemKey,
          question: q,
          huc: q.huc,
          kind: 'huc',
          status: res.status,
          points: res.points,
        });
      } else {
        items.push({
          key: itemKey,
          question: q,
          province: q.province,
          kind: variation === 'mixed-map' ? kind : undefined,
          status: res.status,
          points: res.points,
        });
      }
    }
    return items;
  }, [questionResults, queue, variation]);

  // Prompt label & main text per variation/input
  const promptContent = useMemo(() => {
    if (!currentQuestion) return null;

    if (currentQuestion.kind === 'huc-quiz') {
      const { huc } = currentQuestion;
      if (inputMethod === 'type') {
        return {
          badge: 'NAME HIGHLIGHTED HUC',
          headline: 'WHICH CITY (HUC)?',
          hint: `Area: ${huc.area} (${huc.region}) · Starts with "${huc.id[0]}"`,
          sub: 'Name the Highly Urbanized City marked on the map',
          placeholder: 'Type city name...',
          answerText: `Answer: ${huc.id} (+0 pts)`,
        };
      }
      return {
        badge: 'FIND HUC ON MAP',
        headline: huc.id,
        hint: `Area clue: ${huc.area} · ${huc.region}`,
        sub: 'Click the HUC dot on the map (zoom in for NCR/Cebu)',
        placeholder: '',
        answerText: `Answer: ${huc.id} · ${huc.area} (+0 pts)`,
      };
    }

    const { province, askKind } = currentQuestion;
    const displayCap = province.promptCapital || province.capital;

    if (inputMethod === 'type') {
      if (variation === 'pairs') {
        if (askKind === 'capital-to-province') {
          return {
            badge: 'CAPITAL -> TYPE PROVINCE',
            headline: displayCap,
            hint: `Region: ${province.region} · Starts with "${province.id[0]}"`,
            sub: 'Type the province for this capital',
            placeholder: 'Type province name...',
            answerText: `Answer: ${province.id} (+0 pts)`,
          };
        }
        return {
          badge: 'PROVINCE -> TYPE CAPITAL',
          headline: province.id,
          hint: `Region: ${province.region} · Starts with "${province.capital[0]}"`,
          sub: 'Type the capital city of this province',
          placeholder: 'Type capital city...',
          answerText: `Answer: ${province.capital} (+0 pts)`,
        };
      }

      if (askKind === 'find-province') {
        return {
          badge: 'TYPE HIGHLIGHTED PROVINCE',
          headline: 'WHICH PROVINCE?',
          hint: `Region: ${province.region} · Starts with "${province.id[0]}"`,
          sub: 'Look at the glowing province on the map',
          placeholder: 'Type province name...',
          answerText: `Answer: ${province.id} (+0 pts)`,
        };
      }

      return {
        badge: 'TYPE HIGHLIGHTED CAPITAL',
        headline:
          variation === 'mixed-map'
            ? 'MARKED CAPITAL DOT'
            : `IN ${province.id.toUpperCase()}`,
        hint: `Region: ${province.region} · Starts with "${province.capital[0]}"`,
        sub: 'Name the capital city marked on the map',
        placeholder: 'Type capital city...',
        answerText: `Answer: ${province.capital} (+0 pts)`,
      };
    }

    // Map click mode
    if (askKind === 'find-province') {
      return {
        badge:
          variation === 'mixed-map' ? 'FIND PROVINCE ON MAP' : 'CLICK THIS PROVINCE',
        headline: province.id,
        hint: `Region clue: ${province.region}`,
        sub: 'Click the matching province on the map',
        placeholder: '',
        answerText: `Answer: ${province.id} (+0 pts)`,
      };
    }

    if (askKind === 'capital-to-province') {
      return {
        badge: 'CAPITAL -> CLICK PROVINCE',
        headline: displayCap,
        hint: `Region clue: ${province.region}`,
        sub: 'Click the province with this capital',
        placeholder: '',
        answerText: `Answer: ${province.id} (+0 pts)`,
      };
    }

    if (askKind === 'province-to-capital') {
      return {
        badge: 'PROVINCE -> CLICK CAPITAL DOT',
        headline: province.id,
        hint: `Region clue: ${province.region}`,
        sub: `Click the capital dot inside ${province.id}`,
        placeholder: '',
        answerText: `Answer: ${province.capital} in ${province.id} (+0 pts)`,
      };
    }

    return {
      badge: variation === 'mixed-map' ? 'FIND CAPITAL DOT ON MAP' : 'FIND CAPITAL DOT',
      headline: displayCap,
      hint: `Region clue: ${province.region}`,
      sub: 'Click the dot on the map where this capital is located',
      placeholder: '',
      answerText:
        variation === 'mixed-map'
          ? `Answer: ${province.capital} (+0 pts)`
          : `Answer: ${province.capital} in ${province.id} (+0 pts)`,
    };
  }, [currentQuestion, inputMethod, variation]);

  const recordSummaryText = isCustomRetry
    ? 'Practice Run (Unranked)'
    : currentScopeRecord
      ? `Best: ${currentScopeRecord.bestScore} pts · Fastest: ${
          currentScopeRecord.bestTimeMs !== null
            ? formatMs(currentScopeRecord.bestTimeMs)
            : '--:--.-'
        }`
      : `${getScopeLabel(scope, variation)} · No Record Yet`;

  const mobileModeLine = `${
    variation === 'study' ? 'Atlas Explore' : VARIATION_LABELS[variation]
  } · ${getScopeLabel(scope, variation)}${
    hardMode && variation !== 'study' ? ' · HARD' : ''
  }`;

  return (
    <div className="relative w-screen h-[100dvh] flex flex-col overflow-hidden bg-[#1b3b6f]">
      {/* Top-Left HUD Column */}
      <header className="absolute top-2 left-2 right-2 md:top-3 md:left-3 md:right-3 z-20 flex flex-col items-start gap-1.5 md:gap-2 pointer-events-none">
        {/* Mobile Slim Header Bar (< md) */}
        <div className="px-box flex md:hidden w-full px-2.5 py-1.5 items-center justify-between gap-2 pointer-events-auto">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 bg-[#ffcd75] border-2 border-[#f4f4f4] flex items-center justify-center shrink-0 shadow-[inset_-2px_-2px_0_#c97e28,2px_2px_0_#0f0e17]">
              <PixelSunMark />
            </div>
            <div className="min-w-0">
              <h1 className="font-pixel-display text-[10px] text-[#ffcd75] leading-none truncate">
                KABISERAS 82
              </h1>
              <p className="text-[15px] text-[#73eff7] leading-none mt-1 truncate">
                {mobileModeLine}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowMobileMenu(true)}
            className="px-btn px-btn-primary !min-h-[36px] !py-1.5 !px-3 shrink-0"
            aria-label="Open game menu"
          >
            Menu
          </button>
        </div>

        {/* Desktop Top Control Dock (>= md, unchanged) */}
        <div className="px-box hidden md:flex px-3 py-2 flex-wrap items-center gap-2.5 pointer-events-auto max-w-full">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[#ffcd75] border-2 border-[#f4f4f4] flex items-center justify-center shadow-[inset_-2px_-2px_0_#c97e28,2px_2px_0_#0f0e17]">
              <PixelSunMark />
            </div>
            <div>
              <h1 className="font-pixel-display text-[11px] text-[#ffcd75] leading-none">
                KABISERAS 82
              </h1>
              <p className="text-[15px] text-[#94a3b8] leading-none mt-1">
                PH Pixel Atlas
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Select game mode"
              className="px-select"
              value={variation}
              onChange={(e) => {
                const next = e.target.value as GameVariation;
                const nextInput: InputMethod = next === 'hucs' ? 'type' : inputMethod;
                if (next === 'hucs' && inputMethod !== 'type') {
                  setInputMethod('type');
                }
                setVariation(next);
                startRound(scope, next, nextInput, null);
              }}
            >
              {(Object.keys(VARIATION_LABELS) as Array<Exclude<GameVariation, 'study'>>).map(
                (k) => (
                  <option key={k} value={k}>
                    {VARIATION_LABELS[k]}
                  </option>
                ),
              )}
              <option value="study">Atlas (Explore)</option>
            </select>

            <select
              aria-label="Select region scope"
              className="px-select"
              value={scope}
              onChange={(e) => handleSelectScope(e.target.value as QuizScope)}
            >
              {(Object.keys(SCOPE_LABELS) as QuizScope[]).map((k) => (
                <option key={k} value={k}>
                  {getScopeLabel(k, variation)}
                </option>
              ))}
            </select>

            {variation !== 'study' && (
              <>
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (inputMethod !== 'map') {
                        setInputMethod('map');
                        startRound(scope, variation, 'map', null);
                      }
                    }}
                    className={`px-btn ${inputMethod === 'map' ? 'px-btn-active' : ''}`}
                    title="Answer by clicking on the map"
                  >
                    Click Map
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (inputMethod !== 'type') {
                        setInputMethod('type');
                        startRound(scope, variation, 'type', null);
                      }
                    }}
                    className={`px-btn ${inputMethod === 'type' ? 'px-btn-cyan' : ''}`}
                    title="Answer by typing the province or capital name"
                  >
                    Type Name
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextHard = !hardMode;
                    setHardMode(nextHard);
                    startRound(scope, variation, inputMethod, null);
                  }}
                  className={`px-btn ${hardMode ? 'px-btn-warn' : ''}`}
                  title="Hard Mode: hide map colors until you complete the entire round"
                >
                  {hardMode ? 'Hard: ON' : 'Hard: OFF'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowRecords(true)}
              className="px-btn"
            >
              Records
            </button>

            <button
              type="button"
              onClick={() => startRound(scope, variation, inputMethod, null)}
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

        {/* Left HUD Column: Scoreboard + Compact Target Prompt Dock */}
        <div className="flex flex-col items-stretch gap-1.5 md:gap-2 pointer-events-none w-full md:w-fit max-w-full">
          {/* Mobile Compact 1-Row Score Strip (< md) */}
          <div className="px-box grid md:hidden grid-cols-4 gap-1 px-2 py-1 pointer-events-auto text-center items-center">
            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[7px] text-[#94a3b8] leading-none mb-0.5">
                SCORE
              </span>
              <span className="font-pixel-display text-[10px] text-[#ffcd75] tabular-nums leading-none">
                {variation === 'study' ? '---' : score}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[7px] text-[#94a3b8] leading-none mb-0.5">
                STAGE
              </span>
              <span className="font-pixel-display text-[10px] text-[#f4f4f4] tabular-nums leading-none">
                {variation === 'study'
                  ? `${PROVINCES.length}`
                  : `${questionResults.size}/${queue.length}`}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[7px] text-[#94a3b8] leading-none mb-0.5">
                STREAK
              </span>
              <span className="font-pixel-display text-[10px] text-[#a7f070] tabular-nums leading-none">
                {variation === 'study' ? '-' : `${streak}/${STREAK_STEP}`}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-pixel-display text-[7px] text-[#94a3b8] leading-none mb-0.5">
                TIME
              </span>
              <TimerDisplay
                isRunning={timerRunning}
                startTimeMs={timerStartMs}
                finalMs={finalElapsedMs}
                inactive={variation === 'study'}
                className="text-[10px] leading-none"
              />
            </div>
          </div>

          {/* Desktop Scoreboard (>= md, unchanged) */}
          <div className="px-box hidden md:flex px-3.5 py-2 pointer-events-auto flex-col">
            <div className="flex items-center justify-between gap-4 sm:gap-5">
              <div className="flex flex-col items-center">
                <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                  SCORE
                </span>
                <span className="font-pixel-display text-[13px] text-[#ffcd75] tabular-nums">
                  {variation === 'study' ? '---' : score}
                </span>
              </div>

              <div className="flex flex-col items-center">
                <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                  STAGE
                </span>
                <span className="font-pixel-display text-[13px] text-[#f4f4f4] tabular-nums">
                  {variation === 'study'
                    ? `${PROVINCES.length}`
                    : `${questionResults.size}/${queue.length}`}
                </span>
              </div>

              <div className="flex flex-col items-center">
                <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                  STREAK (+{nextMilestoneBonus})
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-pixel-display text-[13px] text-[#a7f070] tabular-nums">
                    {variation === 'study' ? '-' : streak}
                  </span>
                  {variation !== 'study' && (
                    <div
                      className="flex items-center gap-0.5"
                      title={`${streakProgressInCycle}/${STREAK_STEP} toward +${nextMilestoneBonus} streak bonus`}
                    >
                      {Array.from({ length: STREAK_STEP }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`w-1.5 h-2.5 border border-[#0f0e17] ${
                            idx < streakProgressInCycle
                              ? 'bg-[#ffcd75]'
                              : 'bg-[#333c57]'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center">
                <span className="font-pixel-display text-[8px] text-[#94a3b8] mb-1">
                  TIME
                </span>
                <TimerDisplay
                  isRunning={timerRunning}
                  startTimeMs={timerStartMs}
                  finalMs={finalElapsedMs}
                  inactive={variation === 'study'}
                />
              </div>
            </div>

            <div className="border-t-2 border-dashed border-[#5a6988] mt-1.5 pt-1 text-center text-[15px] text-[#ffcd75] tabular-nums">
              {recordSummaryText}
            </div>
          </div>

          {/* Target Prompt Dock (anchored at top directly below scoreboard on both mobile & desktop) */}
          <div
            ref={promptBoxRef}
            className={`px-box w-full md:w-0 md:min-w-full px-2.5 py-1.5 md:px-3.5 md:py-2 text-center pointer-events-auto ${
              shakePrompt ? 'px-shake' : ''
            }`}
          >
            {variation === 'study' ? (
              <>
                <div className="font-pixel-display text-[8px] text-[#73eff7] mb-0.5 md:mb-1">
                  ATLAS EXPLORE MODE
                </div>
                <div className="font-pixel-display text-[12px] sm:text-[13px] md:text-[14px] text-[#f4f4f4] leading-snug">
                  TAP ANY PROVINCE OR DOT
                </div>
                <div className="text-[16px] md:text-[17px] leading-tight text-[#ffcd75] mt-0.5">
                  Tap to inspect capitals &amp; regions
                </div>
              </>
            ) : roundEnded || !currentQuestion || !promptContent ? (
              <>
                <div className="font-pixel-display text-[8px] text-[#a7f070] mb-0.5 md:mb-1">
                  QUEST CLEARED
                </div>
                <div className="font-pixel-display text-[14px] md:text-[16px] text-[#ffcd75] tabular-nums">
                  {score} PTS
                </div>
                <div className="text-[16px] md:text-[17px] leading-tight text-[#c0cbdc] mt-0.5 tabular-nums">
                  Time: {formatMs(finalElapsedMs)} · 1st-try: {firstTryCount}/{queue.length}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 mb-0.5 md:mb-1">
                  <span
                    className={`font-pixel-display text-[7px] md:text-[8px] tabular-nums text-left leading-tight ${
                      hintUsed ? 'text-[#ffcd75]' : 'text-[#73eff7]'
                    }`}
                  >
                    {awaitingNext
                      ? 'OUT OF TRIES · +0 PTS'
                      : `${promptContent.badge} · +${currentWorth} PTS${
                          hintUsed ? ' (HINT -50%)' : ''
                        }`}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 shrink-0"
                    aria-label={`${triesLeft} tries remaining`}
                  >
                    {Array.from({ length: MAX_TRIES }).map((_, idx) => (
                      <PixelHeart key={idx} filled={idx < triesLeft} />
                    ))}
                  </span>
                </div>

                <div className="font-pixel-display text-[12px] sm:text-[14px] md:text-[16px] leading-snug text-[#f4f4f4] drop-shadow-[2px_2px_0_#0f0e17] break-words">
                  {promptContent.headline}
                </div>

                <div
                  className={`text-[15px] md:text-[17px] leading-tight min-h-[18px] mt-0.5 ${
                    awaitingNext ? 'text-[#ff4f69] font-bold' : 'text-[#ffcd75]'
                  }`}
                >
                  {awaitingNext
                    ? promptContent.answerText
                    : hintUsed
                      ? promptContent.hint
                      : promptContent.sub}
                </div>

                {inputMethod === 'type' && !awaitingNext && (
                  <form
                    onSubmit={handleTypedSubmit}
                    className="mt-1 md:mt-1.5 flex items-center justify-center gap-1.5"
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      value={typedGuess}
                      onChange={(e) => setTypedGuess(e.target.value)}
                      placeholder={promptContent.placeholder}
                      autoComplete="off"
                      autoCapitalize="words"
                      spellCheck={false}
                      className="px-input md:!py-1.5 md:!px-2.5 md:!text-[11px] flex-1 min-w-0"
                    />
                    <button
                      type="submit"
                      className="px-btn px-btn-primary !py-1.5 !px-3 shrink-0"
                    >
                      Submit
                    </button>
                  </form>
                )}

                <div className="mt-1 md:mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                  {!awaitingNext ? (
                    <>
                      <button
                        type="button"
                        onClick={activateHint}
                        disabled={hintUsed}
                        className="px-btn !min-h-[34px] md:!min-h-0 !py-1 !px-2.5"
                        title={
                          hintUsed
                            ? 'Hint already active (-50% pts on this question)'
                            : 'Show clue (-50% points on this question) (H)'
                        }
                      >
                        {hintUsed ? (
                          'Hint Used'
                        ) : (
                          <>
                            Hint (-50%<span className="hidden sm:inline"> pts</span>)
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => revealAnswerAndPause(currentQuestion)}
                        className="px-btn !min-h-[34px] md:!min-h-0 !py-1 !px-2.5"
                        title="Reveal answer for 0 points"
                      >
                        Give Up
                      </button>
                      {inputMethod === 'type' && variation !== 'pairs' && (
                        <button
                          type="button"
                          onClick={() => focusQuestionTarget(currentQuestion)}
                          className="px-btn !min-h-[34px] md:!min-h-0 !py-1 !px-2.5"
                          title="Center map on highlighted target"
                        >
                          Locate
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => proceedNext()}
                      className="px-btn px-btn-warn !min-h-[34px] md:!min-h-0 !py-1 !px-3"
                    >
                      Next (Space)
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Interactive Pixel SVG Map */}
      <PhilippinePixelMap
        ref={mapRef}
        features={features}
        dots={dots}
        mode={variation === 'study' ? 'study' : 'quiz'}
        showDots={showDotsOnMap}
        hoverLinkProvince={variation !== 'hucs'}
        clickTarget={currentClickTarget}
        activeIsland={activeIsland}
        activeProvinceIds={activeProvinceIds}
        activeDotIds={activeDotIds}
        provinceResults={displayProvinceResults}
        dotResults={displayDotResults}
        revealedTarget={revealedTarget}
        targetPromptHighlight={targetPromptHighlight}
        onDotClick={handleDotClick}
        onLandClick={handleLandClick}
      />

      {/* Legend (Desktop only) */}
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
        <div className="border-t border-dashed border-[#5a6988] mt-1 pt-1 text-[15px] text-[#ffcd75]">
          5 Streak = +50/+100...
        </div>
        <div className="text-[15px] text-[#ef7d57]">
          Hint = -50% pts
        </div>
        {hardMode && variation !== 'study' && (
          <div className="text-[15px] text-[#ff4f69]">
            Hard: Colored at clear
          </div>
        )}
      </aside>

      {/* Map Island / Region Play Selector (Desktop bottom bar; on mobile inside Menu) */}
      <div
        className="px-box hidden md:flex absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-2 py-1.5 items-center gap-1.5 overflow-x-auto max-w-[calc(100vw-80px)]"
        role="group"
        aria-label="Play by island region"
      >
        <span className="font-pixel-display text-[8px] text-[#73eff7] px-1 shrink-0">
          PLAY:
        </span>
        {(Object.keys(SCOPE_LABELS) as QuizScope[]).map((scopeKey) => {
          const label = getScopeLabel(scopeKey, variation);
          return (
            <button
              key={scopeKey}
              type="button"
              onClick={() => handleSelectScope(scopeKey)}
              className={`px-btn !px-2.5 !py-1.5 ${
                scope === scopeKey ? 'px-btn-active' : ''
              }`}
              title={`Play ${label}`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Zoom Controls */}
      <div className="absolute right-2.5 bottom-3 md:right-3 md:bottom-4 z-20 flex flex-col gap-2">
        <div className="px-box p-1 md:p-1.5 flex flex-col gap-1 md:gap-1.5">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomBy(1.6)}
            className="px-btn !min-w-[38px] !px-2.5 !py-1.5"
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomBy(1 / 1.6)}
            className="px-btn !min-w-[38px] !px-2.5 !py-1.5"
            aria-label="Zoom out"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomToIsland('all')}
            className="px-btn !min-w-[38px] !px-2 !py-1.5"
            title="Reset Camera (R)"
          >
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
          className={`px-box fixed bottom-3 left-2.5 right-16 md:bottom-[76px] md:left-1/2 md:right-auto md:-translate-x-1/2 z-30 px-3 py-1.5 md:px-3.5 md:py-2 font-pixel-display text-[9px] md:text-[10px] leading-relaxed md:max-w-[calc(100vw-32px)] text-center ${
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
      {showMobileMenu && (
        <MobileMenuModal
          variation={variation}
          scope={scope}
          inputMethod={inputMethod}
          hardMode={hardMode}
          soundEnabled={soundEnabled}
          recordSummary={recordSummaryText}
          onChangeVariation={(next) => {
            const nextInput: InputMethod = next === 'hucs' ? 'type' : inputMethod;
            if (next === 'hucs' && inputMethod !== 'type') {
              setInputMethod('type');
            }
            setVariation(next);
            startRound(scope, next, nextInput, null);
          }}
          onChangeScope={(nextScope) => {
            setScope(nextScope);
            startRound(nextScope, variation, inputMethod, null);
            setShowMobileMenu(false);
          }}
          onChangeInputMethod={(nextInput) => {
            if (inputMethod !== nextInput) {
              setInputMethod(nextInput);
              startRound(scope, variation, nextInput, null);
            }
          }}
          onToggleHardMode={() => {
            const nextHard = !hardMode;
            setHardMode(nextHard);
            startRound(scope, variation, inputMethod, null);
          }}
          onToggleSound={() => setSoundEnabled((s) => !s)}
          onOpenRecords={() => setShowRecords(true)}
          onRestart={() => startRound(scope, variation, inputMethod, null)}
          onClose={() => setShowMobileMenu(false)}
        />
      )}

      {showSummary && (
        <SummaryModal
          score={score}
          streakBonusTotal={streakBonusTotal}
          hintsUsedCount={hintsUsedCount}
          hardMode={hardMode}
          elapsedMs={finalElapsedMs}
          firstTryCount={firstTryCount}
          totalCount={queue.length}
          bestStreak={bestStreak}
          isNewScoreRecord={newRecordFlags.score}
          isNewTimeRecord={newRecordFlags.time}
          reviewItems={reviewItems}
          onRetryMissed={() => {
            const missedQuestions = reviewItems.map((item) => item.question);
            setShowSummary(false);
            if (missedQuestions.length > 0) {
              startRound(scope, variation, inputMethod, null, missedQuestions);
            }
          }}
          onViewMap={() => setShowSummary(false)}
          onPlayAgain={() => {
            setShowSummary(false);
            startRound(scope, variation, inputMethod, null);
          }}
        />
      )}

      {showRecords && (
        <RecordsModal
          records={records}
          activeVariation={activeVariationForRecords}
          activeInput={inputMethod}
          activeHardMode={hardMode}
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
