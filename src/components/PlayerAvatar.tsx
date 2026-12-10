import React from 'react';
import { AvatarId } from '../game/lexEngine';
import headsetImg from '../assets/images/avatar_headset_1796479550860.jpg';
import cyberImg from '../assets/images/avatar_cyber_1796479551079.jpg';
import owlImg from '../assets/images/avatar_owl_1796479550878.jpg';
import astronautImg from '../assets/images/avatar_astronaut_1796479551226.jpg';

const AVATAR_IMAGE_MAP: Record<AvatarId, string> = {
  headset: headsetImg,
  cyber: cyberImg,
  owl: owlImg,
  astronaut: astronautImg,
};

const AVATAR_LABEL_MAP: Record<AvatarId, string> = {
  headset: 'Headset avatar',
  cyber: 'Cyber avatar',
  owl: 'Owl avatar',
  astronaut: 'Astronaut avatar',
};

interface PlayerAvatarProps {
  avatarId: AvatarId;
  className?: string;
  alt?: string;
}

export function PlayerAvatar({
  avatarId,
  className = 'w-9 h-9 rounded-full object-cover',
  alt,
}: PlayerAvatarProps) {
  const src = AVATAR_IMAGE_MAP[avatarId] ?? AVATAR_IMAGE_MAP.headset;
  const label = alt ?? AVATAR_LABEL_MAP[avatarId] ?? 'Player avatar';

  return (
    <img
      src={src}
      alt={label}
      className={className}
      draggable={false}
    />
  );
}
