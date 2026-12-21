import React, { useEffect } from 'react';
import { Check, Store, X } from 'lucide-react';
import { AvatarId } from '../game/lexEngine';
import { AVATAR_CATALOG, AvatarDefinition } from '../game/storeCatalog';
import { telegramHaptics } from '../services/telegram/telegramApp';
import { PlayerAvatar } from './PlayerAvatar';

export interface ChooseAvatarSheetProps {
  isOpen: boolean;
  ownedAvatars: readonly AvatarId[];
  activeAvatar: AvatarId;
  onSelectAvatar: (avatarId: AvatarId) => boolean | void;
  onOpenStore: () => void;
  onClose: () => void;
}

export function getOwnedAvatarCatalog(
  ownedAvatars: readonly AvatarId[]
): AvatarDefinition[] {
  return AVATAR_CATALOG.filter(
    (avatar) =>
      !avatar.starsLocked &&
      avatar.currency !== 'stars' &&
      ownedAvatars.includes(avatar.id)
  );
}

export function ChooseAvatarSheet({
  isOpen,
  ownedAvatars,
  activeAvatar,
  onSelectAvatar,
  onOpenStore,
  onClose,
}: ChooseAvatarSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const ownedCatalog = getOwnedAvatarCatalog(ownedAvatars);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="choose-avatar-title"
      data-testid="avatar-picker-modal"
      onClick={onClose}
      className="fixed inset-0 z-[56] bg-[#060E20]/75 backdrop-blur-sm flex items-end justify-center px-3 pb-3 sm:px-4 sm:pb-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[406px] p-5 rounded-[24px] bg-[#171F33] border border-[#283044] shadow-2xl shadow-black/60 flex flex-col gap-4 animate-sheet-up"
      >
        <div
          aria-hidden="true"
          className="w-10 h-1 rounded-full bg-[#283044] mx-auto -mt-1.5"
        />

        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              id="choose-avatar-title"
              className="font-home-headline text-[18px] font-bold text-[#EEF0FF]"
            >
              Choose Avatar
            </h2>
            <p className="font-home-body text-[12px] text-[#A3ABC4]">
              Tap an avatar to equip
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close choose avatar"
            data-testid="avatar-picker-close"
            className="inline-flex items-center justify-center w-11 h-11 -mr-1 -mt-1 rounded-full bg-[#222A3D] text-[#A3ABC4] hover:text-[#EEF0FF] active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 max-h-[44dvh] overflow-y-auto no-scrollbar">
          {ownedCatalog.map((avatar) => {
            const isActive = activeAvatar === avatar.id;
            return (
              <button
                key={avatar.id}
                type="button"
                aria-pressed={isActive}
                data-testid={`picker-avatar-${avatar.id}`}
                onClick={() => {
                  telegramHaptics.tap();
                  onSelectAvatar(avatar.id);
                }}
                className={`p-3 min-h-[68px] rounded-[16px] bg-[#131B2E] border flex items-center gap-3 text-left transition-all active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3] ${
                  isActive
                    ? 'border-[#4EDEA3] shadow-[0_0_0_1px_rgba(78,222,163,0.3)]'
                    : 'border-[#283044] hover:bg-[#222A3D]'
                }`}
              >
                <PlayerAvatar
                  avatarId={avatar.id}
                  className="w-11 h-11 rounded-full object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-home-headline text-[14px] font-bold text-[#EEF0FF] truncate">
                    {avatar.name}
                  </p>
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 font-home-mono text-[11px] font-semibold text-[#4EDEA3]">
                      <Check className="w-3 h-3" aria-hidden="true" />
                      Active
                    </span>
                  ) : (
                    <span className="font-home-mono text-[11px] text-[#A3ABC4]">
                      Owned
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="avatar-picker-open-store"
          onClick={() => {
            telegramHaptics.tap();
            onClose();
            onOpenStore();
          }}
          className="w-full min-h-[46px] rounded-[14px] bg-[#222A3D] hover:bg-[#2D3449] border border-[#283044] text-[#4EDEA3] font-home-headline text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4EDEA3]"
        >
          <Store className="w-4 h-4" aria-hidden="true" />
          <span>Unlock More in Store</span>
        </button>
      </div>
    </div>
  );
}
