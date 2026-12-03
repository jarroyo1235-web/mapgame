import React from 'react';
import {
  SCOPE_LABELS,
  VARIATION_LABELS,
  formatMs,
  makeRecordKey,
  type GameVariation,
  type InputMethod,
  type ProvinceInfo,
  type QuizScope,
  type RecordsMap,
  type ResultStatus,
} from '../data/provinces';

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
  reviewItems: Array<{
    province: ProvinceInfo;
    kind?: 'province' | 'dot';
    status: ResultStatus;
    points: number;
  }>;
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
    <div className="fixed inset-0 bg-[#090a14]/88 flex items-center justify-center z-50 p-4">
      <div className="px-box w-full max-w-[560px] p-6 max-h-[90vh] overflow-y-auto">
        <h2 className="font-pixel-display text-base text-[#ffcd75] mb-2 leading-relaxed flex flex-wrap items-center gap-2">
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

        <p className="text-[20px] text-[#c0cbdc]">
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

        <div className="grid grid-cols-3 gap-3 my-4">
          <div className="bg-[#262b44] border-2 border-[#5a6988] p-3 text-center">
            <div className="font-pixel-display text-sm text-[#ffcd75] tabular-nums mb-1">
              {score}
            </div>
            <div className="text-[16px] text-[#94a3b8]">TOTAL PTS</div>
          </div>
          <div className="bg-[#262b44] border-2 border-[#5a6988] p-3 text-center">
            <div className="font-pixel-display text-sm text-[#73eff7] tabular-nums mb-1">
              {formatMs(elapsedMs)}
            </div>
            <div className="text-[16px] text-[#94a3b8]">CLEAR TIME</div>
          </div>
          <div className="bg-[#262b44] border-2 border-[#5a6988] p-3 text-center">
            <div className="font-pixel-display text-sm text-[#a7f070] tabular-nums mb-1">
              {firstTryCount}/{totalCount}
            </div>
            <div className="text-[16px] text-[#94a3b8]">1ST TRIES</div>
          </div>
        </div>

        {reviewItems.length > 0 && (
          <div className="mt-3">
            <p className="text-[19px] text-[#ffcd75] mb-1">
              Items to Review ({reviewItems.length}):
            </p>
            <div className="max-h-[180px] overflow-y-auto border-2 border-[#5a6988] bg-[#0f1220]">
              {reviewItems.map(({ province, kind, status, points }) => {
                const colorClass =
                  status === 'try2'
                    ? 'text-[#ffcd75]'
                    : status === 'try3'
                      ? 'text-[#ef7d57]'
                      : 'text-[#ff4f69]';
                const capName = province.promptCapital || province.capital;
                return (
                  <div
                    key={`${kind ?? 'both'}_${province.id}`}
                    className="flex items-center justify-between px-3 py-1.5 border-b border-dashed border-[#262b44] last:border-b-0 text-[18px]"
                  >
                    <span>
                      {kind === 'province' ? (
                        <>
                          <span className="text-[#73eff7] mr-1.5">[PROV]</span>
                          <strong className="text-[#f4f4f4]">{province.id}</strong>
                        </>
                      ) : kind === 'dot' ? (
                        <>
                          <span className="text-[#ffcd75] mr-1.5">[CAP]</span>
                          <strong className="text-[#f4f4f4]">{capName}</strong>{' '}
                          <span className="text-[#94a3b8]">({province.id})</span>
                        </>
                      ) : (
                        <>
                          <strong className="text-[#f4f4f4]">{capName}</strong>{' '}
                          <span className="text-[#94a3b8]">-&gt;</span> {province.id}
                        </>
                      )}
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
  <div className="fixed inset-0 bg-[#090a14]/88 flex items-center justify-center z-50 p-4">
    <div className="px-box w-full max-w-[580px] p-6 max-h-[90vh] overflow-y-auto">
      <h2 className="font-pixel-display text-base text-[#ffcd75] mb-1 leading-relaxed">
        BEST SCORES &amp; TIMES
      </h2>
      <p className="text-[20px] text-[#73eff7] mb-3">
        {VARIATION_LABELS[activeVariation]} · {activeInput === 'map' ? 'Map Click' : 'Type Answer'}
        {activeHardMode ? ' · Hard Mode' : ''}
      </p>

      <table className="w-full border-collapse text-[19px]">
        <thead>
          <tr>
            <th className="border-2 border-[#5a6988] bg-[#262b44] px-2.5 py-2 text-left font-pixel-display text-[9px] text-[#ffcd75]">
              REGION
            </th>
            <th className="border-2 border-[#5a6988] bg-[#262b44] px-2.5 py-2 text-left font-pixel-display text-[9px] text-[#ffcd75]">
              BEST SCORE
            </th>
            <th className="border-2 border-[#5a6988] bg-[#262b44] px-2.5 py-2 text-left font-pixel-display text-[9px] text-[#ffcd75]">
              BEST TIME
            </th>
            <th className="border-2 border-[#5a6988] bg-[#262b44] px-2.5 py-2 text-left font-pixel-display text-[9px] text-[#ffcd75]">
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
                <td className="border-2 border-[#5a6988] px-2.5 py-1.5 text-[#f4f4f4]">
                  {SCOPE_LABELS[scopeKey]}
                </td>
                <td className="border-2 border-[#5a6988] px-2.5 py-1.5 text-[#ffcd75] tabular-nums">
                  {rec ? `${rec.bestScore} pts` : '---'}
                </td>
                <td className="border-2 border-[#5a6988] px-2.5 py-1.5 text-[#73eff7] tabular-nums">
                  {rec && rec.bestTimeMs !== null ? formatMs(rec.bestTimeMs) : '--:--.-'}
                </td>
                <td className="border-2 border-[#5a6988] px-2.5 py-1.5 text-[#c0cbdc] tabular-nums">
                  {rec ? rec.runs : 0}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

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
