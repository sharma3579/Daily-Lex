import React from 'react';
import { AvatarId } from '../game/lexEngine';
import { resolveAvatarId } from '../game/storeCatalog';
import headsetBoyImg from '../assets/images/avatar_headset_boy.jpg';
import headsetGirlImg from '../assets/images/avatar_headset_girl.jpg';
import cyberGirlImg from '../assets/images/avatar_cyber_girl.jpg';
import cyberBoyImg from '../assets/images/avatar_cyber_boy.jpg';
import astronautImg from '../assets/images/avatar_astronaut.jpg';
import owlImg from '../assets/images/avatar_owl.jpg';
import dragonKnightImg from '../assets/images/avatar_dragon_knight.jpg';

const AVATAR_IMAGE_MAP: Record<AvatarId, string> = {
  headset_boy: headsetBoyImg,
  headset_girl: headsetGirlImg,
  cyber_girl: cyberGirlImg,
  cyber_boy: cyberBoyImg,
  astronaut: astronautImg,
  owl: owlImg,
  dragon_knight: dragonKnightImg,
};

const AVATAR_LABEL_MAP: Record<AvatarId, string> = {
  headset_boy: 'Headset Boy avatar',
  headset_girl: 'Headset Girl avatar',
  cyber_girl: 'Cyber Girl avatar',
  cyber_boy: 'Cyber Boy avatar',
  astronaut: 'Astronaut avatar',
  owl: 'Owl avatar',
  dragon_knight: 'Dragon Knight avatar',
};

interface PlayerAvatarProps {
  avatarId: AvatarId | string;
  className?: string;
  alt?: string;
}

export function PlayerAvatar({
  avatarId,
  className = 'w-9 h-9 rounded-full object-cover',
  alt,
}: PlayerAvatarProps) {
  const resolvedId = resolveAvatarId(avatarId);
  const src = AVATAR_IMAGE_MAP[resolvedId] ?? AVATAR_IMAGE_MAP.headset_boy;
  const label = alt ?? AVATAR_LABEL_MAP[resolvedId] ?? 'Headset Boy avatar';

  return (
    <img
      src={src}
      alt={label}
      className={className}
      draggable={false}
    />
  );
}
