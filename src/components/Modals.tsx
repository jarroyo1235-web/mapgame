import React from 'react';
import {
  SCOPE_LABELS,
  VARIATION_LABELS,
  formatMs,
  getScopeLabel,
  makeRecordKey,
  type GameVariation,
  type HucInfo,
  type InputMethod,
  type ProvinceInfo,
  type QuizScope,
  type RecordsMap,
  type ResultStatus,
} from '../data/provinces';

export interface SummaryReviewItem {
  key: string;
  province?: ProvinceInfo;
  huc?: HucInfo;
  kind?: 'province' | 'dot' | 'huc';
  status: ResultStatus;
  points: number;
}

interface SummaryModalProps {
  score: number;
  streakBonusTotal: number;
  hintsUsedCount?: number;
  hardMode?: boolean;
  elapsedMs: number;
  firstTryCount: number;
  totalCount: number;
  bestStreak: number;
  isNewScoreRecord: boolean;
  isNewTimeRecord: boolean;
  reviewItems: SummaryReviewItem[];
  onRetryMissed: () => void;
  onViewMap: () => void;
  onPlayAgain: () => void;
}

export const SummaryModal: React.FC<SummaryModalProps> = ({
  score,
  streakBonusTotal,
  hintsUsedCount = 0,
  hardMode = false,
  elapsedMs,
  firstTryCount,
  totalCount,
  bestStreak,
  isNewScoreRecord,
  isNewTimeRecord,
  reviewItems,
  onRetryMissed,
  onViewMap,
  onPlayAgain,
}) => {
  const hasNewRecord = isNewScoreRecord || isNewTimeRecord;
  const recordLabel =
    isNewScoreRecord && isNewTimeRecord
      ? 'NEW HIGH SCORE & FASTEST TIME!'
      : isNewScoreRecord
        ? 'NEW HIGH SCORE!'
        : 'NEW FASTEST TIME!';

  return (
    <div className="fixed inset-0 bg-[#090a14]/88 flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="px-box w-full max-w-[560px] p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
        <h2 className="font-pixel-display text-sm sm:text-base text-[#ffcd75] mb-2 leading-relaxed flex flex-wrap items-center gap-2">
          <span>ROUND COMPLETE!</span>
          {hardMode && (
            <span className="bg-[#ef7d57] text-[#0f0e17] text-[10px] px-2 py-0.5 border border-[#ffcd75]">
              HARD MODE
            </span>
          )}
        </h2>

        {hasNewRecord && (
          <div className="bg-[#14532d] border-2 border-[#a7f070] font-pixel-display text-[10px] py-2 px-3 text-center my-3 px-blink-record">
            {recordLabel}
          </div>
        )}

        <p className="text-[18px] sm:text-[20px] text-[#c0cbdc]">
          Best Streak: <span className="text-[#a7f070]">{bestStreak}</span> in a row
          {streakBonusTotal > 0 && (
            <span>
              {' '}
              · Streak Bonus: <span className="text-[#ffcd75]">+{streakBonusTotal} pts</span>
            </span>
          )}
          {hintsUsedCount > 0 && (
            <span>
              {' '}
              · Hints Used: <span className="text-[#ef7d57]">{hintsUsedCount}</span>
            </span>
          )}
        </p>

        <div className="grid grid-cols-3 gap-2 sm:gap-3 my-4">
          <div className="bg-[#262b44] border-2 border-[#5a6988] p-2 sm:p-3 text-center">
            <div className="font-pixel-display text-xs sm:text-sm text-[#ffcd75] tabular-nums mb-1">
              {score}
            </div>
            <div className="text-[14px] sm:text-[16px] text-[#94a3b8]">TOTAL PTS</div>
          </div>
          <div className="bg-[#262b44] border-2 border-[#5a6988] p-2 sm:p-3 text-center">
            <div className="font-pixel-display text-xs sm:text-sm text-[#73eff7] tabular-nums mb-1">
              {formatMs(elapsedMs)}
            </div>
            <div className="text-[14px] sm:text-[16px] text-[#94a3b8]">CLEAR TIME</div>
          </div>
          <div className="bg-[#262b44] border-2 border-[#5a6988] p-2 sm:p-3 text-center">
            <div className="font-pixel-display text-xs sm:text-sm text-[#a7f070] tabular-nums mb-1">
              {firstTryCount}/{totalCount}
            </div>
            <div className="text-[14px] sm:text-[16px] text-[#94a3b8]">1ST TRIES</div>
          </div>
        </div>

        {reviewItems.length > 0 && (
          <div className="mt-3">
            <p className="text-[19px] text-[#ffcd75] mb-1">
              Items to Review ({reviewItems.length}):
            </p>
            <div className="max-h-[180px] overflow-y-auto border-2 border-[#5a6988] bg-[#0f1220]">
              {reviewItems.map(({ key, province, huc, kind, status, points }) => {
                const colorClass =
                  status === 'try2'
                    ? 'text-[#ffcd75]'
                    : status === 'try3'
                      ? 'text-[#ef7d57]'
                      : 'text-[#ff4f69]';
                const capName = province
                  ? province.promptCapital || province.capital
                  : '';
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between px-3 py-1.5 border-b border-dashed border-[#262b44] last:border-b-0 text-[18px]"
                  >
                    <span>
                      {kind === 'huc' && huc ? (
                        <>
                          <span className="text-[#73eff7] mr-1.5">[HUC]</span>
                          <strong className="text-[#f4f4f4]">{huc.id}</strong>{' '}
                          <span className="text-[#94a3b8]">({huc.area})</span>
                        </>
                      ) : kind === 'province' && province ? (
                        <>
                          <span className="text-[#73eff7] mr-1.5">[PROV]</span>
                          <strong className="text-[#f4f4f4]">{province.id}</strong>
                        </>
                      ) : kind === 'dot' && province ? (
                        <>
                          <span className="text-[#ffcd75] mr-1.5">[CAP]</span>
                          <strong className="text-[#f4f4f4]">{capName}</strong>{' '}
                          <span className="text-[#94a3b8]">({province.id})</span>
                        </>
                      ) : province ? (
                        <>
                          <strong className="text-[#f4f4f4]">{capName}</strong>{' '}
                          <span className="text-[#94a3b8]">-&gt;</span> {province.id}
                        </>
                      ) : null}
                    </span>
                    <span className={`${colorClass} tabular-nums shrink-0 ml-2`}>
                      +{points} pts
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {reviewItems.length > 0 && (
            <button type="button" onClick={onRetryMissed} className="px-btn">
              Practice Missed
            </button>
          )}
          <button type="button" onClick={onViewMap} className="px-btn">
            View Map
          </button>
          <button type="button" onClick={onPlayAgain} className="px-btn px-btn-primary">
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};

interface RecordsModalProps {
  records: RecordsMap;
  activeVariation: Exclude<GameVariation, 'study'>;
  activeInput: InputMethod;
  activeHardMode?: boolean;
  onClear: () => void;
  onClose: () => void;
}

export const RecordsModal: React.FC<RecordsModalProps> = ({
  records,
  activeVariation,
  activeInput,
  activeHardMode = false,
  onClear,
  onClose,
}) => (
  <div className="fixed inset-0 bg-[#090a14]/88 flex items-center justify-center z-50 p-3 sm:p-4">
    <div className="px-box w-full max-w-[580px] p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
      <h2 className="font-pixel-display text-sm sm:text-base text-[#ffcd75] mb-1 leading-relaxed">
        BEST SCORES &amp; TIMES
      </h2>
      <p className="text-[18px] sm:text-[20px] text-[#73eff7] mb-3">
        {VARIATION_LABELS[activeVariation]} · {activeInput === 'map' ? 'Map Click' : 'Type Answer'}
        {activeHardMode ? ' · Hard Mode' : ''}
      </p>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[17px] sm:text-[19px]">
          <thead>
            <tr>
              <th className="border-2 border-[#5a6988] bg-[#262b44] px-2 sm:px-2.5 py-2 text-left font-pixel-display text-[8px] sm:text-[9px] text-[#ffcd75]">
                REGION
              </th>
              <th className="border-2 border-[#5a6988] bg-[#262b44] px-2 sm:px-2.5 py-2 text-left font-pixel-display text-[8px] sm:text-[9px] text-[#ffcd75]">
                BEST SCORE
              </th>
              <th className="border-2 border-[#5a6988] bg-[#262b44] px-2 sm:px-2.5 py-2 text-left font-pixel-display text-[8px] sm:text-[9px] text-[#ffcd75]">
                BEST TIME
              </th>
              <th className="border-2 border-[#5a6988] bg-[#262b44] px-2 sm:px-2.5 py-2 text-left font-pixel-display text-[8px] sm:text-[9px] text-[#ffcd75]">
                RUNS
              </th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(SCOPE_LABELS) as QuizScope[]).map((scopeKey) => {
              const rec =
                records[
                  makeRecordKey(activeVariation, activeInput, scopeKey, activeHardMode)
                ];
              return (
                <tr key={scopeKey}>
                  <td className="border-2 border-[#5a6988] px-2 sm:px-2.5 py-1.5 text-[#f4f4f4]">
                    {getScopeLabel(scopeKey, activeVariation)}
                  </td>
                  <td className="border-2 border-[#5a6988] px-2 sm:px-2.5 py-1.5 text-[#ffcd75] tabular-nums">
                    {rec ? `${rec.bestScore} pts` : '---'}
                  </td>
                  <td className="border-2 border-[#5a6988] px-2 sm:px-2.5 py-1.5 text-[#73eff7] tabular-nums">
                    {rec && rec.bestTimeMs !== null ? formatMs(rec.bestTimeMs) : '--:--.-'}
                  </td>
                  <td className="border-2 border-[#5a6988] px-2 sm:px-2.5 py-1.5 text-[#c0cbdc] tabular-nums">
                    {rec ? rec.runs : 0}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClear} className="px-btn text-[#ff4f69]">
          Clear Records
        </button>
        <button type="button" onClick={onClose} className="px-btn px-btn-primary">
          Close
        </button>
      </div>
    </div>
  </div>
);

interface MobileMenuModalProps {
  variation: GameVariation;
  scope: QuizScope;
  inputMethod: InputMethod;
  hardMode: boolean;
  soundEnabled: boolean;
  recordSummary: string;
  onChangeVariation: (next: GameVariation) => void;
  onChangeScope: (next: QuizScope) => void;
  onChangeInputMethod: (next: InputMethod) => void;
  onToggleHardMode: () => void;
  onToggleSound: () => void;
  onOpenRecords: () => void;
  onRestart: () => void;
  onClose: () => void;
}

export const MobileMenuModal: React.FC<MobileMenuModalProps> = ({
  variation,
  scope,
  inputMethod,
  hardMode,
  soundEnabled,
  recordSummary,
  onChangeVariation,
  onChangeScope,
  onChangeInputMethod,
  onToggleHardMode,
  onToggleSound,
  onOpenRecords,
  onRestart,
  onClose,
}) => (
  <div
    className="fixed inset-0 bg-[#090a14]/88 flex items-start justify-center z-50 p-3 pt-4"
    onClick={onClose}
  >
    <div
      className="px-box w-full max-w-[440px] p-4 max-h-[90dvh] overflow-y-auto flex flex-col gap-3.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b-2 border-dashed border-[#5a6988] pb-2">
        <div>
          <h2 className="font-pixel-display text-[12px] text-[#ffcd75]">
            GAME MENU
          </h2>
          <p className="text-[16px] text-[#73eff7] leading-tight mt-0.5 tabular-nums">
            {recordSummary}
          </p>
        </div>
        <button type="button" onClick={onClose} className="px-btn">
          Close
        </button>
      </div>

      {/* Game Mode */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="mobile-game-mode"
          className="font-pixel-display text-[9px] text-[#94a3b8]"
        >
          GAME MODE
        </label>
        <select
          id="mobile-game-mode"
          className="px-select w-full"
          value={variation}
          onChange={(e) => onChangeVariation(e.target.value as GameVariation)}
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
      </div>

      {/* Region Scope */}
      <div className="flex flex-col gap-1.5">
        <span className="font-pixel-display text-[9px] text-[#94a3b8]">
          REGION / SET
        </span>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(SCOPE_LABELS) as QuizScope[]).map((scopeKey) => {
            const label = getScopeLabel(scopeKey, variation);
            return (
              <button
                key={scopeKey}
                type="button"
                onClick={() => onChangeScope(scopeKey)}
                className={`px-btn w-full ${
                  scope === scopeKey ? 'px-btn-active' : ''
                } ${scopeKey === 'quick15' ? 'col-span-2' : ''}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Input Method & Hard Mode */}
      {variation !== 'study' && (
        <div className="flex flex-col gap-2">
          <span className="font-pixel-display text-[9px] text-[#94a3b8]">
            INPUT &amp; CHALLENGE
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeInputMethod('map')}
              className={`px-btn w-full ${
                inputMethod === 'map' ? 'px-btn-active' : ''
              }`}
            >
              Click Map
            </button>
            <button
              type="button"
              onClick={() => onChangeInputMethod('type')}
              className={`px-btn w-full ${
                inputMethod === 'type' ? 'px-btn-cyan' : ''
              }`}
            >
              Type Name
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleHardMode}
            className={`px-btn w-full ${hardMode ? 'px-btn-warn' : ''}`}
          >
            {hardMode
              ? 'Hard Mode: ON (Color at Clear)'
              : 'Hard Mode: OFF'}
          </button>
        </div>
      )}

      {/* Actions */}
      <div className="grid grid-cols-3 gap-2 pt-1 border-t-2 border-dashed border-[#5a6988]">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenRecords();
          }}
          className="px-btn w-full"
        >
          Records
        </button>
        <button type="button" onClick={onToggleSound} className="px-btn w-full">
          {soundEnabled ? 'SFX: ON' : 'SFX: OFF'}
        </button>
        <button
          type="button"
          onClick={() => {
            onRestart();
            onClose();
          }}
          className="px-btn px-btn-primary w-full"
        >
          Restart
        </button>
      </div>

      <div className="text-[16px] text-[#94a3b8] text-center leading-tight">
        Pinch to zoom · Drag to pan · 5 Streak = Bonus · Hint = -50% pts
      </div>
    </div>
  </div>
);
