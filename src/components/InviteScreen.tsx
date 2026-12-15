import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Share2,
  Users,
} from 'lucide-react';
import type { InvitesOverviewResponse } from '../services/supabase/dailylexApi';
import {
  buildTelegramInviteLink,
  shareInviteLinkViaTelegram,
  telegramHaptics,
} from '../services/telegram/telegramApp';
import { CoinIcon } from './CoinIcon';

interface InviteScreenProps {
  inviteCode: string;
  overview: InvitesOverviewResponse | null;
  isLoading: boolean;
  isPreviewMode?: boolean;
  onPreviewBlocked?: () => void;
  onBack: () => void;
}

function formatJoinedDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }
  return false;
}

export function InviteScreen({
  inviteCode,
  overview,
  isLoading,
  isPreviewMode = false,
  onPreviewBlocked,
  onBack,
}: InviteScreenProps) {
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 2200);
  };

  const activeCode = (overview?.inviteCode || inviteCode || '').trim();
  const inviteLink = buildTelegramInviteLink(activeCode);
  const totalInvited = overview?.totalInvited ?? 0;
  const totalCoinsEarned = overview?.totalCoinsEarned ?? 0;
  const friends = overview?.friends ?? [];

  const handleShare = () => {
    telegramHaptics.tap();
    if (isPreviewMode) {
      onPreviewBlocked?.();
      return;
    }
    if (!activeCode) {
      showToast('Invite link is still loading...');
      return;
    }
    shareInviteLinkViaTelegram(inviteLink);
  };

  const handleCopy = async () => {
    telegramHaptics.tap();
    if (isPreviewMode) {
      onPreviewBlocked?.();
      return;
    }
    if (!activeCode) {
      showToast('Invite link is still loading...');
      return;
    }
    const ok = await copyTextSafe(inviteLink);
    if (ok) {
      setCopied(true);
      showToast('Invite link copied!');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast('Could not copy link');
    }
  };

  return (
    <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full bg-[#0B1326] bg-lex-grid text-[#EEF0FF] font-home-body antialiased selection:bg-[#10B981] selection:text-[#002113] flex justify-center overflow-x-hidden">
      <div className="relative min-h-[var(--tg-viewport-stable-height,100dvh)] w-full max-w-[430px] mx-auto flex flex-col gap-4 overflow-hidden px-4 pt-3 pb-8">
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#171F33]/95 backdrop-blur-md border border-[#4EDEA3]/50 text-[#EEF0FF] text-[13px] font-semibold shadow-2xl shadow-black/60 whitespace-nowrap"
          >
            {notice}
          </div>
        )}

        {/* Top Header */}
        <header className="relative z-10 grid grid-cols-3 items-center">
          <div className="justify-self-start">
            <button
              type="button"
              data-testid="invite-back-btn"
              onClick={() => {
                telegramHaptics.tap();
                onBack();
              }}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#171F33]/80 backdrop-blur-md text-[#A3ABC4] border border-[#283044] hover:text-[#EEF0FF] hover:bg-[#222A3D] active:scale-95 transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <h1 className="justify-self-center font-home-headline text-[20px] leading-[26px] font-bold text-[#EEF0FF] whitespace-nowrap">
            Invite Friends
          </h1>

          <div className="justify-self-end w-11 h-11" aria-hidden="true" />
        </header>

        {/* Top Summary Stats */}
        <section
          aria-label="Invite summary"
          className="relative z-10 grid grid-cols-2 gap-2.5"
        >
          <article className="p-3.5 rounded-[16px] bg-[#171F33]/85 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 flex items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span
                data-testid="invite-total-friends"
                className="font-home-mono text-[22px] leading-[28px] font-bold text-[#EEF0FF] tabular-nums"
              >
                {totalInvited}
              </span>
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4] truncate">
                Friends Invited
              </span>
            </div>
            <div className="w-10 h-10 rounded-[12px] bg-[#222A3D] border border-[#283044] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-[#4EDEA3]" aria-hidden="true" />
            </div>
          </article>

          <article className="p-3.5 rounded-[16px] bg-[#171F33]/85 backdrop-blur-md border border-[#283044] shadow-lg shadow-black/30 flex items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span
                data-testid="invite-total-coins"
                className="font-home-mono text-[22px] leading-[28px] font-bold text-[#FFB95F] tabular-nums"
              >
                {totalCoinsEarned.toLocaleString('en-US')}
              </span>
              <span className="font-home-body text-[12px] font-semibold text-[#A3ABC4] truncate">
                Coins Earned
              </span>
            </div>
            <div className="w-10 h-10 rounded-[12px] bg-[#222A3D] border border-[#FFB95F]/35 flex items-center justify-center shrink-0">
              <CoinIcon className="w-5 h-5" />
            </div>
          </article>
        </section>

        {/* Share & Copy Card */}
        <section
          aria-label="Share your invite link"
          className="relative z-10 p-4 rounded-[20px] bg-[#171F33]/85 backdrop-blur-md border border-[#FFB95F]/40 shadow-xl shadow-black/40 flex flex-col gap-3.5"
        >
          <div className="flex flex-col gap-1">
            <h2 className="font-home-headline text-[16px] leading-[22px] font-bold text-[#EEF0FF]">
              Earn 30 coins per friend
            </h2>
            <p className="font-home-body text-[13px] leading-[19px] text-[#A3ABC4]">
              Your friend gets <span className="text-[#FFB95F] font-semibold">25 coins</span> and
              you earn <span className="text-[#4EDEA3] font-semibold">30 coins</span> when they
              finish their first Daily Challenge.
            </p>
          </div>

          <div className="px-3 py-2.5 rounded-[12px] bg-[#0B1326]/75 border border-[#283044] flex items-center justify-between gap-2">
            <span
              data-testid="invite-link-text"
              className="font-home-mono text-[12px] leading-[16px] text-[#A3ABC4] truncate select-all"
            >
              {activeCode ? inviteLink : 'Loading invite link...'}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="invite-share-btn"
              onClick={handleShare}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[52px] px-5 py-3 rounded-[16px] bg-[#10B981] text-[#002113] font-home-display text-[15px] leading-[20px] font-bold shadow-lg shadow-[#10B981]/25 border border-[#4EDEA3]/50 hover:bg-[#4EDEA3] active:scale-[0.98] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Share Invite Link</span>
            </button>

            <button
              type="button"
              data-testid="invite-copy-btn"
              onClick={() => void handleCopy()}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-[16px] bg-[#222A3D] text-[#EEF0FF] font-home-body text-[14px] leading-[18px] font-semibold border border-[#283044] hover:bg-[#2D3449] active:scale-[0.98] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#4EDEA3] shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 text-[#A3ABC4] shrink-0" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied Link' : 'Copy Link'}</span>
            </button>
          </div>
        </section>

        {/* Invited Friends List */}
        <section
          aria-labelledby="invited-friends-heading"
          className="relative z-10 flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between px-0.5">
            <h2
              id="invited-friends-heading"
              className="font-home-headline text-[16px] leading-[22px] font-bold text-[#EEF0FF]"
            >
              Invited Friends
            </h2>
            <span className="font-home-mono text-[12px] font-semibold text-[#A3ABC4] tabular-nums">
              {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
            </span>
          </div>

          {isLoading && friends.length === 0 ? (
            <div className="p-5 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] text-center font-home-body text-[13px] text-[#A3ABC4]">
              Loading invited friends...
            </div>
          ) : friends.length === 0 ? (
            <div
              data-testid="invite-empty-state"
              className="p-5 rounded-[16px] bg-[#131B2E]/90 border border-[#283044] flex flex-col items-center text-center gap-2"
            >
              <div className="w-11 h-11 rounded-full bg-[#222A3D] border border-[#283044] flex items-center justify-center text-[#FFB95F]">
                <Users className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="font-home-headline text-[14px] leading-[20px] font-bold text-[#EEF0FF]">
                No friends invited yet
              </p>
              <p className="font-home-body text-[12px] leading-[18px] text-[#A3ABC4] max-w-[260px]">
                Share your invite link above. You earn 30 coins as soon as a friend finishes their
                first Daily Challenge!
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2" data-testid="invite-friends-list">
              {friends.map((friend, idx) => (
                <article
                  key={`${friend.displayName}-${friend.joinedAt}-${idx}`}
                  data-testid="invite-friend-row"
                  className="px-3.5 py-3 rounded-[14px] bg-[#131B2E]/90 border border-[#283044] flex items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-home-body text-[14px] leading-[18px] font-semibold text-[#EEF0FF] truncate">
                      {friend.displayName}
                    </span>
                    <span className="font-home-body text-[12px] leading-[16px] text-[#A3ABC4]">
                      Joined {formatJoinedDate(friend.joinedAt)}
                    </span>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1.5 shrink-0 font-home-body text-[12px] font-semibold ${
                      friend.rewarded ? 'text-[#4EDEA3]' : 'text-[#FFB95F]'
                    }`}
                  >
                    {friend.rewarded ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{friend.rewarded ? 'Rewarded' : 'Pending'}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
