import React from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import {
  HOW_TO_PLAY_COINS_EARN,
  HOW_TO_PLAY_COINS_SPEND,
  HOW_TO_PLAY_HINTS_BULLETS,
  HOW_TO_PLAY_PRACTICE_BULLETS,
  HOW_TO_PLAY_SAMPLE_WORD_TILES,
  HOW_TO_PLAY_STREAK_BULLETS,
  HOW_TO_PLAY_TILE_MEANINGS,
  HOW_TO_PLAY_TOPICS,
  HOW_TO_PLAY_TOPIC_1_BULLETS,
  HowToPlayTopicId,
  HowToPlayView,
  getHowToPlayTopic,
} from '../game/howToPlayContent';
import type { ResolvedTilePalette } from '../services/settings/settingsPreferences';
import { telegramHaptics } from '../services/telegram/telegramApp';

interface HowToPlayGuideProps {
  view: Exclude<HowToPlayView, 'closed'>;
  tilePalette: ResolvedTilePalette;
  onSelectTopic: (topicId: HowToPlayTopicId) => void;
  onBackToList: () => void;
  onBackToSettings: () => void;
}

function BulletList({ items }: { items: readonly string[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((line) => (
        <li
          key={line}
          className="flex items-start gap-3 font-home-body text-[14px] leading-[21px] text-[#EEF0FF]"
        >
          <span
            aria-hidden="true"
            className="mt-[8px] w-1.5 h-1.5 rounded-full bg-[#4EDEA3] shrink-0"
          />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

export function HowToPlayGuide({
  view,
  tilePalette,
  onSelectTopic,
  onBackToList,
  onBackToSettings,
}: HowToPlayGuideProps) {
  const isList = view === 'list';
  const activeTopic = isList ? null : getHowToPlayTopic(view);
  const headerTitle = activeTopic ? activeTopic.title : 'How to Play';

  const handleBack = () => {
    telegramHaptics.tap();
    if (isList) {
      onBackToSettings();
    } else {
      onBackToList();
    }
  };

  return (
    <div
      data-testid={isList ? 'how-to-play-list-screen' : `how-to-play-topic-${view}`}
      className="relative h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-hidden"
    >
      <div className="relative h-full w-full max-w-[430px] mx-auto flex flex-col overflow-hidden px-4 pt-3 pb-4">
        <header className="relative z-10 flex items-center gap-3 pb-4 shrink-0">
          <button
            type="button"
            data-testid="how-to-play-back-button"
            onClick={handleBack}
            aria-label={isList ? 'Back to Settings' : 'Back to How to Play'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[12px] bg-[#171F33]/85 border border-[#283044] text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-home-headline text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#EEF0FF] truncate">
            {headerTitle}
          </h1>
        </header>

        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col pb-2">
          {isList ? (
            <nav
              aria-label="How to Play topics"
              className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 divide-y divide-[#283044]/60"
            >
              {HOW_TO_PLAY_TOPICS.map((topic, index) => {
                const isFirst = index === 0;
                const isLast = index === HOW_TO_PLAY_TOPICS.length - 1;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    data-testid={`how-to-play-item-${topic.id}`}
                    onClick={() => {
                      telegramHaptics.tap();
                      onSelectTopic(topic.id);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 min-h-[58px] hover:bg-[#222A3D]/60 transition-colors duration-150 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                      isFirst ? 'rounded-t-[12px]' : ''
                    } ${isLast ? 'rounded-b-[12px]' : ''}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-[8px] bg-[#222A3D] border border-[#2D3449] text-[#4EDEA3] font-home-headline text-[13px] font-bold flex items-center justify-center shrink-0">
                        {topic.number}
                      </span>
                      <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF] truncate">
                        {topic.title}
                      </span>
                    </div>
                    <ChevronRight
                      className="w-[18px] h-[18px] text-[#A3ABC4] shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </nav>
          ) : view === 'how-to-play' ? (
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-5 flex flex-col gap-5">
              <BulletList items={HOW_TO_PLAY_TOPIC_1_BULLETS} />

              <div
                data-testid="how-to-play-sample-row"
                aria-label="Example guess PLANT"
                className="flex items-center justify-center gap-2 pt-1"
              >
                {HOW_TO_PLAY_SAMPLE_WORD_TILES.map((tile, idx) => {
                  const swatch = tilePalette[tile.state];
                  return (
                    <div
                      key={`${tile.letter}-${idx}`}
                      data-testid={`how-to-play-sample-tile-${idx}`}
                      data-state={tile.state}
                      style={{
                        backgroundColor: swatch.bgHex,
                        borderColor: swatch.borderHex,
                        color: swatch.textHex,
                      }}
                      className="w-12 h-12 rounded-[10px] border-2 font-display text-[22px] font-extrabold flex items-center justify-center select-none shadow-sm"
                    >
                      {tile.letter}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : view === 'tile-colors' ? (
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-5 flex flex-col gap-4">
              {HOW_TO_PLAY_TILE_MEANINGS.map((item) => {
                const swatch = tilePalette[item.state];
                return (
                  <div
                    key={item.state}
                    data-testid={`how-to-play-color-${item.state}`}
                    className="flex items-center gap-3.5"
                  >
                    <div
                      style={{
                        backgroundColor: swatch.bgHex,
                        borderColor: swatch.borderHex,
                        color: swatch.textHex,
                      }}
                      className="w-12 h-12 rounded-[10px] border-2 font-display text-[22px] font-extrabold flex items-center justify-center shrink-0 select-none shadow-sm"
                    >
                      {item.letter}
                    </div>
                    <p className="font-home-body text-[14px] leading-[20px] text-[#A3ABC4]">
                      <strong className="font-semibold text-[#EEF0FF]">{item.label}:</strong>{' '}
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : view === 'hints' ? (
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-5">
              <BulletList items={HOW_TO_PLAY_HINTS_BULLETS} />
            </div>
          ) : view === 'practice-rewards' ? (
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-5">
              <BulletList items={HOW_TO_PLAY_PRACTICE_BULLETS} />
            </div>
          ) : view === 'coins' ? (
            <div className="flex flex-col gap-3.5">
              <section
                aria-labelledby="earn-coins-heading"
                className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-5 flex flex-col gap-3"
              >
                <h2
                  id="earn-coins-heading"
                  className="font-home-headline text-[14px] leading-[20px] font-bold text-[#4EDEA3]"
                >
                  Earn coins by
                </h2>
                <BulletList items={HOW_TO_PLAY_COINS_EARN} />
              </section>

              <section
                aria-labelledby="spend-coins-heading"
                className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-5 flex flex-col gap-3"
              >
                <h2
                  id="spend-coins-heading"
                  className="font-home-headline text-[14px] leading-[20px] font-bold text-[#FFB95F]"
                >
                  Spend coins on
                </h2>
                <BulletList items={HOW_TO_PLAY_COINS_SPEND} />
              </section>
            </div>
          ) : (
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-5">
              <BulletList items={HOW_TO_PLAY_STREAK_BULLETS} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
