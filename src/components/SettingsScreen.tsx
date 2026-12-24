import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  HelpCircle,
  Home,
  MessageSquare,
  Music,
  Palette,
  Settings,
  Share2,
  Store,
  Trophy,
  UserCircle2,
  Vibrate,
  Volume2,
  X,
} from 'lucide-react';
import { AvatarId, BoardThemeId, PlayerProfile } from '../game/lexEngine';
import { getBoardTheme, getOwnedThemeCatalog } from '../game/storeCatalog';
import {
  ABSENT_SWATCHES,
  CORRECT_SWATCHES,
  FEEDBACK_BOT_URL,
  MISPLACED_SWATCHES,
  REMINDER_TIME_OPTIONS,
  SETTINGS_LINKS_CONFIG,
  SettingsPreferences,
  TileColorCategory,
  TileSwatchId,
  applyTileColorSelection,
  isSwatchUsedByOtherCategory,
  resolveTilePalette,
} from '../services/settings/settingsPreferences';
import {
  openTelegramLinkOrWindow,
  openTelegramOrExternalLink,
  telegramHaptics,
} from '../services/telegram/telegramApp';
import { ChooseAvatarSheet } from './ChooseAvatarSheet';
import { HowToPlayGuide } from './HowToPlayGuide';
import { PlayerAvatar } from './PlayerAvatar';
import type { HowToPlayView } from '../game/howToPlayContent';

interface SettingsScreenProps {
  profile: PlayerProfile;
  preferences: SettingsPreferences;
  howToPlayView: HowToPlayView;
  onChangeHowToPlayView: (view: HowToPlayView) => void;
  onUpdatePreferences: (updater: (prev: SettingsPreferences) => SettingsPreferences) => void;
  onEquipAvatar: (avatarId: AvatarId) => boolean;
  onEquipTheme: (themeId: BoardThemeId) => boolean;
  onNavigateHome: () => void;
  onNavigateLeaderboard: () => void;
  onNavigateStore: () => void;
}

type AboutSheetKind = 'privacy' | 'terms' | 'feedback' | null;

function SettingsSwitch({
  checked,
  label,
  testId,
  onToggle,
}: {
  checked: boolean;
  label: string;
  testId: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={onToggle}
      className={`relative inline-flex items-center w-12 h-7 rounded-full p-1 transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
        checked ? 'bg-[#10B981]' : 'bg-[#2D3449]'
      }`}
    >
      <span
        className={`w-5 h-5 rounded-full transition-transform duration-150 ${
          checked
            ? 'bg-[#002113] translate-x-5'
            : 'bg-[#A3ABC4] translate-x-0'
        }`}
      />
    </button>
  );
}

const ABOUT_SHEET_CONTENT: Record<
  Exclude<AboutSheetKind, null>,
  {
    title: string;
    paragraphs: readonly string[];
    ctaLabel: string;
    url: string;
  }
> = {
  privacy: {
    title: 'Privacy Policy',
    paragraphs: [
      'DailyLex stores your puzzle progress, preferences, streaks, and leaderboard scores locally on your device so your game stays fast and works reliably.',
      'Your display name and avatar preference are read from your Telegram Mini App profile when available, and puzzle answers are never exposed on shared scorecards.',
    ],
    ctaLabel: 'Open DailyLex Channel',
    url: SETTINGS_LINKS_CONFIG.privacyUrl,
  },
  terms: {
    title: 'Terms of Use',
    paragraphs: [
      'DailyLex provides one synchronized Daily Challenge per day alongside unlimited Practice Mode rounds for personal entertainment.',
      'Please play fairly without automated solvers so the Daily Leaderboard remains fun and competitive for everyone.',
    ],
    ctaLabel: 'Community Guidelines on Telegram',
    url: SETTINGS_LINKS_CONFIG.termsUrl,
  },
  feedback: {
    title: 'Send Feedback',
    paragraphs: SETTINGS_LINKS_CONFIG.telegramChannelHandle
      ? [
          'Have a word suggestion, bug report, or feature idea? Reach out to the DailyLex team directly on our official Telegram channel.',
          `Channel: ${SETTINGS_LINKS_CONFIG.telegramChannelHandle}`,
        ]
      : [
          'Have a word suggestion, bug report, or feature idea? Reach out to the DailyLex team directly on our official Telegram channel.',
        ],
    ctaLabel: 'Message on Telegram',
    url: SETTINGS_LINKS_CONFIG.feedbackUrl,
  },
};

export function SettingsScreen({
  profile,
  preferences,
  howToPlayView,
  onChangeHowToPlayView,
  onUpdatePreferences,
  onEquipAvatar,
  onEquipTheme,
  onNavigateHome,
  onNavigateLeaderboard,
  onNavigateStore,
}: SettingsScreenProps) {
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [activeAboutSheet, setActiveAboutSheet] = useState<AboutSheetKind>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showThemePicker && !activeAboutSheet && howToPlayView === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showThemePicker || activeAboutSheet) {
          setShowThemePicker(false);
          setActiveAboutSheet(null);
        } else if (howToPlayView === 'list') {
          onChangeHowToPlayView('closed');
        } else if (howToPlayView !== 'closed') {
          onChangeHowToPlayView('list');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showThemePicker, activeAboutSheet, howToPlayView, onChangeHowToPlayView]);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2200);
  };

  const activeTheme = getBoardTheme(profile.activeTheme);
  const resolvedPalette = resolveTilePalette(preferences.tileColors);

  const handleTileSwatchSelect = (category: TileColorCategory, swatchId: TileSwatchId) => {
    telegramHaptics.tap();
    onUpdatePreferences((prev) => ({
      ...prev,
      tileColors: applyTileColorSelection(prev.tileColors, category, swatchId),
    }));
  };

  const handleCycleReminderTime = () => {
    telegramHaptics.tap();
    const currentIndex = REMINDER_TIME_OPTIONS.indexOf(preferences.reminderTime);
    const nextTime =
      REMINDER_TIME_OPTIONS[(currentIndex + 1) % REMINDER_TIME_OPTIONS.length];
    onUpdatePreferences((prev) => ({
      ...prev,
      reminderTime: nextTime,
    }));
    showToast(`Reminder time set to ${nextTime}`);
  };

  const handleToggleShareStyle = () => {
    telegramHaptics.tap();
    const nextStyle =
      preferences.shareStyle === 'emoji_only' ? 'image_and_emoji' : 'emoji_only';
    onUpdatePreferences((prev) => ({
      ...prev,
      shareStyle: nextStyle,
    }));
    showToast(
      nextStyle === 'emoji_only'
        ? 'Share style: Emoji text only'
        : 'Share style: Image plus emoji text'
    );
  };

  const activeAboutContent = activeAboutSheet ? ABOUT_SHEET_CONTENT[activeAboutSheet] : null;

  if (howToPlayView !== 'closed') {
    return (
      <HowToPlayGuide
        view={howToPlayView}
        tilePalette={resolvedPalette}
        onSelectTopic={(topicId) => onChangeHowToPlayView(topicId)}
        onBackToList={() => onChangeHowToPlayView('list')}
        onBackToSettings={() => onChangeHowToPlayView('closed')}
      />
    );
  }

  return (
    <div
      data-testid="settings-screen"
      className="relative h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-hidden"
    >
      <div className="relative h-full w-full max-w-[430px] mx-auto flex flex-col justify-between overflow-hidden px-4 pt-3 pb-3">
        {/* Floating Feedback Toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            data-testid="settings-toast"
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/45 text-[#EEF0FF] font-home-body text-[13px] font-semibold shadow-xl shadow-black/50 whitespace-nowrap"
          >
            {toast}
          </div>
        )}

        {/* Top Bar (No Back Button, Main Tab Screen) */}
        <header className="relative z-10 flex items-center justify-between gap-2 pb-3 shrink-0 animate-card-in">
          <div className="flex items-center gap-2.5">
            <div
              className="grid grid-cols-2 gap-0.5 p-0.5 rounded-[6px] bg-[#171F33] border border-[#283044]"
              aria-hidden="true"
            >
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#10B981]" />
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F59E0B]" />
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#2D3449]" />
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#10B981]/60" />
            </div>
            <h1 className="font-home-headline text-[20px] leading-[26px] tracking-[-0.2px] font-bold text-[#EEF0FF]">
              Settings
            </h1>
          </div>
        </header>

        {/* Smooth Scrollable Settings Body */}
        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-4 pb-5">
          {/* Section 1: Account (Only 2 rows: Avatar & Join our Telegram channel — no Username row) */}
          <section aria-labelledby="account-heading" className="flex flex-col gap-2">
            <h2
              id="account-heading"
              className="font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#A3ABC4] px-1"
            >
              Account
            </h2>
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 divide-y divide-[#283044]/60">
              <button
                type="button"
                data-testid="settings-avatar-row"
                onClick={() => {
                  telegramHaptics.tap();
                  setShowAvatarPicker(true);
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 rounded-t-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3">
                  <UserCircle2 className="w-5 h-5 text-[#FFB95F] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Avatar
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <PlayerAvatar
                    avatarId={profile.activeAvatar}
                    className="w-7 h-7 rounded-full object-cover border border-[#283044]"
                  />
                  <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
                </div>
              </button>

              <button
                type="button"
                data-testid="settings-telegram-answers-channel-row"
                onClick={() => {
                  telegramHaptics.tap();
                  const targetUrl =
                    SETTINGS_LINKS_CONFIG.telegramAnswersChannelUrl || 'https://t.me/dailylexanswer';
                  openTelegramLinkOrWindow(targetUrl);
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 active:bg-[#222A3D]/90 active:scale-[0.98] transition-all duration-150 ease-out cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <svg
                    className="w-5 h-5 text-[#4EDEA3] shrink-0"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.12.02-1.96 1.25-5.54 3.66-.52.36-1 .53-1.42.52-.47-.01-1.37-.26-2.03-.48-.82-.27-1.47-.42-1.42-.88.03-.24.37-.48 1.02-.73 3.99-1.74 6.65-2.89 7.99-3.44 3.81-1.58 4.6-1.85 5.12-1.86.11 0 .37.03.54.17.14.12.18.28.2.45-.01.07-.01.14-.02.21z" />
                  </svg>
                  <div className="flex flex-col text-left min-w-0">
                    <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                      Join Answers channel
                    </span>
                    <span className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
                      Daily Lex Answer
                    </span>
                  </div>
                </div>
                <ExternalLink
                  className="w-[18px] h-[18px] text-[#A3ABC4] shrink-0"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                data-testid="settings-telegram-official-channel-row"
                onClick={() => {
                  telegramHaptics.tap();
                  const targetUrl =
                    SETTINGS_LINKS_CONFIG.telegramOfficialChannelUrl || 'https://t.me/dailylexofficial';
                  openTelegramLinkOrWindow(targetUrl);
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 active:bg-[#222A3D]/90 active:scale-[0.98] rounded-b-[12px] transition-all duration-150 ease-out cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <svg
                    className="w-5 h-5 text-[#4EDEA3] shrink-0"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.12.02-1.96 1.25-5.54 3.66-.52.36-1 .53-1.42.52-.47-.01-1.37-.26-2.03-.48-.82-.27-1.47-.42-1.42-.88.03-.24.37-.48 1.02-.73 3.99-1.74 6.65-2.89 7.99-3.44 3.81-1.58 4.6-1.85 5.12-1.86.11 0 .37.03.54.17.14.12.18.28.2.45-.01.07-.01.14-.02.21z" />
                  </svg>
                  <div className="flex flex-col text-left min-w-0">
                    <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                      Join Official channel
                    </span>
                    <span className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
                      Daily Lex Official
                    </span>
                  </div>
                </div>
                <ExternalLink
                  className="w-[18px] h-[18px] text-[#A3ABC4] shrink-0"
                  aria-hidden="true"
                />
              </button>
            </div>
          </section>

          {/* Section 2: Sound and Feedback */}
          <section aria-labelledby="sound-heading" className="flex flex-col gap-2">
            <h2
              id="sound-heading"
              className="font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#A3ABC4] px-1"
            >
              Sound and Feedback
            </h2>
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 divide-y divide-[#283044]/60">
              <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                <div className="flex items-center gap-3">
                  <Volume2
                    className={`w-5 h-5 shrink-0 ${
                      preferences.soundEffects ? 'text-[#4EDEA3]' : 'text-[#A3ABC4]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Sound effects
                  </span>
                </div>
                <SettingsSwitch
                  checked={preferences.soundEffects}
                  label="Sound effects"
                  testId="toggle-sound-effects"
                  onToggle={() => {
                    telegramHaptics.tap();
                    onUpdatePreferences((prev) => ({
                      ...prev,
                      soundEffects: !prev.soundEffects,
                    }));
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                <div className="flex items-center gap-3">
                  <Music
                    className={`w-5 h-5 shrink-0 ${
                      preferences.music ? 'text-[#4EDEA3]' : 'text-[#A3ABC4]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Music
                  </span>
                </div>
                <SettingsSwitch
                  checked={preferences.music}
                  label="Music"
                  testId="toggle-music"
                  onToggle={() => {
                    telegramHaptics.tap();
                    onUpdatePreferences((prev) => ({
                      ...prev,
                      music: !prev.music,
                    }));
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                <div className="flex items-center gap-3">
                  <Vibrate
                    className={`w-5 h-5 shrink-0 ${
                      preferences.vibration ? 'text-[#4EDEA3]' : 'text-[#A3ABC4]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Vibration
                  </span>
                </div>
                <SettingsSwitch
                  checked={preferences.vibration}
                  label="Vibration"
                  testId="toggle-vibration"
                  onToggle={() => {
                    onUpdatePreferences((prev) => ({
                      ...prev,
                      vibration: !prev.vibration,
                    }));
                  }}
                />
              </div>
            </div>
          </section>

          {/* Section 3: Appearance (Active board theme + Tile colors) */}
          <section aria-labelledby="appearance-heading" className="flex flex-col gap-2">
            <h2
              id="appearance-heading"
              className="font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#A3ABC4] px-1"
            >
              Appearance
            </h2>

            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30">
              <button
                type="button"
                data-testid="settings-board-theme-row"
                onClick={() => {
                  telegramHaptics.tap();
                  setShowThemePicker(true);
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 rounded-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3">
                  <Palette className="w-5 h-5 text-[#FFB95F] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Active board theme
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#222A3D] border border-[#283044]">
                    <span
                      className="w-3 h-3 rounded-full border border-[#EEF0FF]/35"
                      style={{ backgroundColor: activeTheme.previewTile }}
                      aria-hidden="true"
                    />
                    <span className="font-home-body text-[12px] leading-[16px] font-semibold text-[#EEF0FF]">
                      {activeTheme.name}
                    </span>
                  </span>
                  <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
                </div>
              </button>
            </div>

            {/* Tile colors card */}
            <div
              data-testid="tile-colors-card"
              className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 p-4 flex flex-col gap-3"
            >
              <h3 className="font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#EEF0FF]">
                Tile colors
              </h3>

              <div className="flex flex-col gap-3">
                {/* Correct tile */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      data-testid="preview-tile-correct"
                      className="w-9 h-9 rounded-[10px] font-home-headline text-[16px] leading-[22px] font-bold flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: resolvedPalette.correct.bgHex,
                        color: resolvedPalette.correct.textHex,
                      }}
                      aria-hidden="true"
                    >
                      A
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                        Correct tile
                      </span>
                      <span className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
                        Right letter, right place
                      </span>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    role="radiogroup"
                    aria-label="Correct tile color"
                  >
                    {CORRECT_SWATCHES.map((swatch) => {
                      const isSelected = preferences.tileColors.correct === swatch.id;
                      const usedElsewhere = isSwatchUsedByOtherCategory(
                        preferences.tileColors,
                        'correct',
                        swatch.id
                      );
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          role="radio"
                          aria-label={swatch.label}
                          aria-checked={isSelected}
                          disabled={usedElsewhere}
                          data-testid={`swatch-correct-${swatch.id}`}
                          onClick={() => handleTileSwatchSelect('correct', swatch.id)}
                          style={{ backgroundColor: swatch.bgHex }}
                          className={`w-6 h-6 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                            isSelected
                              ? 'ring-2 ring-[#EEF0FF] ring-offset-2 ring-offset-[#171F33]'
                              : usedElsewhere
                              ? 'opacity-30 cursor-not-allowed'
                              : 'hover:scale-110'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Misplaced tile */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      data-testid="preview-tile-misplaced"
                      className="w-9 h-9 rounded-[10px] font-home-headline text-[16px] leading-[22px] font-bold flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: resolvedPalette.misplaced.bgHex,
                        color: resolvedPalette.misplaced.textHex,
                      }}
                      aria-hidden="true"
                    >
                      B
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                        Misplaced tile
                      </span>
                      <span className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
                        Right letter, wrong place
                      </span>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    role="radiogroup"
                    aria-label="Misplaced tile color"
                  >
                    {MISPLACED_SWATCHES.map((swatch) => {
                      const isSelected = preferences.tileColors.misplaced === swatch.id;
                      const usedElsewhere = isSwatchUsedByOtherCategory(
                        preferences.tileColors,
                        'misplaced',
                        swatch.id
                      );
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          role="radio"
                          aria-label={swatch.label}
                          aria-checked={isSelected}
                          disabled={usedElsewhere}
                          data-testid={`swatch-misplaced-${swatch.id}`}
                          onClick={() => handleTileSwatchSelect('misplaced', swatch.id)}
                          style={{ backgroundColor: swatch.bgHex }}
                          className={`w-6 h-6 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                            isSelected
                              ? 'ring-2 ring-[#EEF0FF] ring-offset-2 ring-offset-[#171F33]'
                              : usedElsewhere
                              ? 'opacity-30 cursor-not-allowed'
                              : 'hover:scale-110'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Absent tile */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      data-testid="preview-tile-absent"
                      className="w-9 h-9 rounded-[10px] font-home-headline text-[16px] leading-[22px] font-bold flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: resolvedPalette.absent.bgHex,
                        color: resolvedPalette.absent.textHex,
                      }}
                      aria-hidden="true"
                    >
                      C
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                        Absent tile
                      </span>
                      <span className="font-home-body text-[12px] leading-[16px] font-medium text-[#A3ABC4]">
                        Letter not in the word
                      </span>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    role="radiogroup"
                    aria-label="Absent tile color"
                  >
                    {ABSENT_SWATCHES.map((swatch) => {
                      const isSelected = preferences.tileColors.absent === swatch.id;
                      const usedElsewhere = isSwatchUsedByOtherCategory(
                        preferences.tileColors,
                        'absent',
                        swatch.id
                      );
                      return (
                        <button
                          key={swatch.id}
                          type="button"
                          role="radio"
                          aria-label={swatch.label}
                          aria-checked={isSelected}
                          disabled={usedElsewhere}
                          data-testid={`swatch-absent-${swatch.id}`}
                          onClick={() => handleTileSwatchSelect('absent', swatch.id)}
                          style={{ backgroundColor: swatch.bgHex }}
                          className={`w-6 h-6 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                            isSelected
                              ? 'ring-2 ring-[#EEF0FF] ring-offset-2 ring-offset-[#171F33]'
                              : usedElsewhere
                              ? 'opacity-30 cursor-not-allowed'
                              : 'hover:scale-110'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 4: Notifications */}
          <section aria-labelledby="notif-heading" className="flex flex-col gap-2">
            <h2
              id="notif-heading"
              className="font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#A3ABC4] px-1"
            >
              Notifications
            </h2>
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 divide-y divide-[#283044]/60">
              <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                <div className="flex items-center gap-3">
                  <BellRing
                    className={`w-5 h-5 shrink-0 ${
                      preferences.dailyReminder ? 'text-[#4EDEA3]' : 'text-[#A3ABC4]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Daily reminder
                  </span>
                </div>
                <SettingsSwitch
                  checked={preferences.dailyReminder}
                  label="Daily reminder"
                  testId="toggle-daily-reminder"
                  onToggle={() => {
                    telegramHaptics.tap();
                    onUpdatePreferences((prev) => ({
                      ...prev,
                      dailyReminder: !prev.dailyReminder,
                    }));
                  }}
                />
              </div>

              <button
                type="button"
                data-testid="reminder-time-row"
                onClick={handleCycleReminderTime}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-[#FFB95F] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Reminder time
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    data-testid="reminder-time-value"
                    className="font-home-mono text-[12px] leading-[16px] font-semibold text-[#4EDEA3] tabular-nums"
                  >
                    {preferences.reminderTime}
                  </span>
                  <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
                </div>
              </button>

              <div className="flex items-center justify-between gap-3 px-4 py-3 min-h-[56px]">
                <div className="flex items-center gap-3">
                  <Flame
                    className={`w-5 h-5 shrink-0 ${
                      preferences.streakWarning
                        ? 'text-[#FFB95F] fill-[#FFB95F]'
                        : 'text-[#A3ABC4]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Streak warning
                  </span>
                </div>
                <SettingsSwitch
                  checked={preferences.streakWarning}
                  label="Streak warning"
                  testId="toggle-streak-warning"
                  onToggle={() => {
                    telegramHaptics.tap();
                    onUpdatePreferences((prev) => ({
                      ...prev,
                      streakWarning: !prev.streakWarning,
                    }));
                  }}
                />
              </div>
            </div>
          </section>

          {/* Section 5: Game */}
          <section aria-labelledby="game-heading" className="flex flex-col gap-2">
            <h2
              id="game-heading"
              className="font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#A3ABC4] px-1"
            >
              Game
            </h2>
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 divide-y divide-[#283044]/60">
              <button
                type="button"
                data-testid="settings-how-to-play-row"
                onClick={() => {
                  telegramHaptics.tap();
                  onChangeHowToPlayView('list');
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 rounded-t-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3">
                  <HelpCircle className="w-5 h-5 text-[#4EDEA3] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    How to Play
                  </span>
                </div>
                <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="settings-share-style-row"
                onClick={handleToggleShareStyle}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 rounded-b-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3">
                  <Share2 className="w-5 h-5 text-[#FFB95F] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Share style
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    data-testid="share-style-value"
                    className="font-home-body text-[12px] leading-[16px] font-semibold text-[#4EDEA3]"
                  >
                    {preferences.shareStyle === 'emoji_only'
                      ? 'Emoji text only'
                      : 'Image plus emoji text'}
                  </span>
                  <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
                </div>
              </button>
            </div>
          </section>

          {/* Section 6: About + Version Footer */}
          <section aria-labelledby="about-heading" className="flex flex-col gap-2">
            <h2
              id="about-heading"
              className="font-home-headline text-[13px] leading-[18px] tracking-[0.2px] font-semibold text-[#A3ABC4] px-1"
            >
              About
            </h2>
            <div className="rounded-[12px] bg-[#171F33]/80 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 divide-y divide-[#283044]/60">
              <button
                type="button"
                data-testid="settings-feedback-report-row"
                onClick={() => {
                  telegramHaptics.tap();
                  openTelegramLinkOrWindow(FEEDBACK_BOT_URL);
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] hover:bg-[#222A3D]/60 rounded-t-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <div className="flex items-center gap-3">
                  <MessageSquare className="w-5 h-5 text-[#4EDEA3] shrink-0" aria-hidden="true" />
                  <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                    Feedback / Report
                  </span>
                </div>
                <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="settings-privacy-row"
                onClick={() => {
                  telegramHaptics.tap();
                  setActiveAboutSheet('privacy');
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] hover:bg-[#222A3D]/60 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                  Privacy Policy
                </span>
                <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="settings-terms-row"
                onClick={() => {
                  telegramHaptics.tap();
                  setActiveAboutSheet('terms');
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] hover:bg-[#222A3D]/60 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                  Terms of Use
                </span>
                <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="settings-feedback-row"
                onClick={() => {
                  telegramHaptics.tap();
                  setActiveAboutSheet('feedback');
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] hover:bg-[#222A3D]/60 rounded-b-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <span className="font-home-body text-[14px] leading-[20px] font-medium text-[#EEF0FF]">
                  Send Feedback
                </span>
                <ChevronRight className="w-[18px] h-[18px] text-[#A3ABC4]" aria-hidden="true" />
              </button>
            </div>

            <p
              data-testid="settings-version-footer"
              className="text-center font-home-mono text-[12px] leading-[16px] font-semibold text-[#A3ABC4] pt-2 pb-1"
            >
              {SETTINGS_LINKS_CONFIG.appVersion}
            </p>
          </section>
        </main>

        {/* Bottom Navigation Bar: Home, Leaderboard, Store, Settings (active) */}
        <footer className="relative z-10 pt-2 shrink-0">
          <nav aria-label="Primary navigation">
            <div
              role="tablist"
              aria-label="Bottom navigation"
              className="grid grid-cols-4 gap-1 p-1.5 rounded-[20px] bg-[#131B2E]/95 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/40"
            >
              <button
                type="button"
                role="tab"
                data-testid="settings-nav-home"
                aria-selected="false"
                tabIndex={-1}
                onClick={onNavigateHome}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Home className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Home
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="settings-nav-leaderboard"
                aria-selected="false"
                tabIndex={-1}
                onClick={onNavigateLeaderboard}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Trophy className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Leaderboard
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="settings-nav-store"
                aria-selected="false"
                tabIndex={-1}
                onClick={onNavigateStore}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Store className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-semibold">
                  Store
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="settings-nav-settings"
                aria-selected="true"
                tabIndex={0}
                onClick={() => setToast(null)}
                className="flex flex-col items-center justify-center gap-1 min-h-[48px] rounded-[12px] bg-[#10B981]/15 text-[#4EDEA3] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
                <span className="font-home-body text-[12px] leading-[16px] font-bold">
                  Settings
                </span>
              </button>
            </div>
          </nav>
        </footer>

        {/* Shared Choose Avatar Bottom Sheet */}
        <ChooseAvatarSheet
          isOpen={showAvatarPicker}
          ownedAvatars={profile.ownedAvatars}
          activeAvatar={profile.activeAvatar}
          onSelectAvatar={onEquipAvatar}
          onOpenStore={onNavigateStore}
          onClose={() => setShowAvatarPicker(false)}
        />

        {/* Inline Active Board Theme Picker Modal */}
        {showThemePicker && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="theme-picker-title"
            data-testid="theme-picker-modal"
            onClick={() => setShowThemePicker(false)}
            className="fixed inset-0 z-[56] bg-[#060E20]/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 animate-card-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[390px] p-5 rounded-[24px] bg-[#171F33] border border-[#283044] shadow-2xl shadow-black/60 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2
                    id="theme-picker-title"
                    className="font-home-headline text-[18px] font-bold text-[#EEF0FF]"
                  >
                    Board Theme
                  </h2>
                  <p className="font-home-body text-[12px] text-[#A3ABC4]">
                    Tap an owned theme to apply
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowThemePicker(false)}
                  aria-label="Close board theme picker"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#222A3D] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div
                className="grid grid-cols-2 gap-2.5"
                data-testid="settings-themes-grid"
              >
                {getOwnedThemeCatalog(profile.ownedThemes, profile.activeTheme).map((theme) => {
                  const isActive = profile.activeTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      data-testid={`picker-theme-${theme.id}`}
                      data-active={isActive ? 'true' : 'false'}
                      aria-pressed={isActive}
                      onClick={() => {
                        telegramHaptics.tap();
                        const equipped = onEquipTheme(theme.id);
                        setShowThemePicker(false);
                        if (equipped) {
                          showToast(`${theme.name} theme active`);
                        }
                      }}
                      className={`p-3 rounded-[16px] bg-[#131B2E] border flex flex-col gap-2 text-left transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                        isActive
                          ? 'border-[#4EDEA3] shadow-[0_0_0_1px_rgba(78,222,163,0.3)]'
                          : 'border-[#283044] hover:bg-[#222A3D]'
                      }`}
                    >
                      <div
                        className="p-2 rounded-[10px] border border-[#283044] flex items-center gap-1.5"
                        style={{ backgroundColor: theme.previewBg }}
                      >
                        <span
                          className="w-5 h-5 rounded-[5px]"
                          style={{ backgroundColor: theme.previewTile }}
                        />
                        <span
                          className="w-5 h-5 rounded-[5px]"
                          style={{ backgroundColor: theme.previewKey }}
                        />
                        <span
                          className="w-5 h-5 rounded-[5px]"
                          style={{ backgroundColor: theme.previewTile, opacity: 0.65 }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        <span className="font-home-headline text-[14px] font-bold text-[#EEF0FF]">
                          {theme.name}
                        </span>
                        {isActive && (
                          <Check className="w-4 h-4 text-[#4EDEA3]" aria-label="Active" />
                        )}
                      </div>

                      <span
                        className={`font-home-mono text-[11px] font-semibold ${
                          isActive ? 'text-[#4EDEA3]' : 'text-[#A3ABC4]'
                        }`}
                      >
                        {isActive ? 'Active' : 'Owned'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="theme-picker-open-store"
                onClick={() => {
                  setShowThemePicker(false);
                  onNavigateStore();
                }}
                className="w-full min-h-[46px] rounded-[14px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#4EDEA3] font-home-headline text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Store className="w-4 h-4" aria-hidden="true" />
                <span>Unlock Themes in Store</span>
              </button>
            </div>
          </div>
        )}

        {/* About Info Sheet Modal (Privacy Policy / Terms of Use / Send Feedback) */}
        {activeAboutContent && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-sheet-title"
            data-testid="about-info-sheet"
            onClick={() => setActiveAboutSheet(null)}
            className="fixed inset-0 z-[56] bg-[#060E20]/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 animate-card-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[390px] p-5 rounded-[24px] bg-[#171F33] border border-[#283044] shadow-2xl shadow-black/60 flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="about-sheet-title"
                  className="font-home-headline text-[18px] font-bold text-[#EEF0FF]"
                >
                  {activeAboutContent.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveAboutSheet(null)}
                  aria-label={`Close ${activeAboutContent.title}`}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#222A3D] text-[#A3ABC4] hover:text-[#EEF0FF] cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col gap-2.5">
                {activeAboutContent.paragraphs.map((text, idx) => (
                  <p
                    key={idx}
                    className="font-home-body text-[13px] leading-[19px] text-[#A3ABC4]"
                  >
                    {text}
                  </p>
                ))}
              </div>

              {activeAboutContent.url && (
                <div className="grid grid-cols-1 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openTelegramOrExternalLink(activeAboutContent.url)}
                    className="w-full min-h-[46px] rounded-[14px] bg-[#10B981] hover:bg-[#4EDEA3] text-[#002113] font-home-headline text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>{activeAboutContent.ctaLabel}</span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
