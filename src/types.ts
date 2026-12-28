import { Timestamp } from 'firebase/firestore';

export type AppTab =
  | 'home'
  | 'chats'
  | 'camera'
  | 'explore'
  | 'profile'
  | 'stories'
  | 'spotlight'
  | 'memories'
  | 'pulse'
  | 'avatarWorld'
  | 'games'
  | 'ai'
  | 'friends'
  | 'notifications'
  | 'settings';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio?: string;
  city?: string;
  photoURL?: string;
  ghostMode: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserSettings {
  ownerId: string;
  email?: string;
  notifyMessages: boolean;
  notifyStories: boolean;
  notifyFriends: boolean;
  whoCanMessage: 'everyone' | 'friends';
  whoCanViewStory: 'everyone' | 'friends';
  locationVisibility: 'ghost' | 'friends';
  updatedAt?: Timestamp;
}

export type PresenceStatus = 'available' | 'busy' | 'chatting' | 'playing';
export type ActivityVisibility = 'everyone' | 'friends' | 'hidden';
export type AvatarQualityMode = 'high' | 'balanced' | 'low';

export interface UserPresence {
  ownerId: string;
  online: boolean;
  showOnlineStatus: boolean;
  activityVisibility: ActivityVisibility;
  status: PresenceStatus;
  customMessage?: string;
  currentRoomId?: string;
  currentRoomName?: string;
  displayName: string;
  username: string;
  photoURL?: string;
  lastActiveAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FaceShapeType = 'oval' | 'round' | 'square' | 'heart' | 'diamond';
export type EyeShapeType = 'almond' | 'round' | 'hooded' | 'wide';
export type HairStyleType =
  | 'short_crop'
  | 'side_part'
  | 'textured_waves'
  | 'long_straight'
  | 'curly_volume'
  | 'high_bun'
  | 'buzz_fade'
  | 'mid_part';
export type HairTextureType = 'straight' | 'wavy' | 'curly' | 'coily';
export type TopStyleType = 'tshirt' | 'shirt' | 'hoodie' | 'kurta';
export type JacketStyleType = 'none' | 'blazer' | 'bomber' | 'denim';
export type BottomStyleType = 'jeans' | 'trousers' | 'joggers';
export type ShoeStyleType = 'sneakers' | 'boots' | 'loafers';
export type GlassesStyleType = 'none' | 'eyeglasses' | 'sunglasses' | 'aviators';
export type HatStyleType = 'none' | 'cap' | 'beanie' | 'bucket';
export type AvatarActionType = 'idle' | 'smile' | 'talk' | 'wave' | 'walk' | 'dance';

export interface AvatarFaceConfig {
  shape: FaceShapeType;
  skinTone: string;
  eyeShape: EyeShapeType;
  eyeColor: string;
  eyeSpacing: number; // 0..1
  eyeSize: number; // 0..1
  browThickness: number; // 0..1
  browArch: number; // 0..1
  noseWidth: number; // 0..1
  noseLength: number; // 0..1
  lipFullness: number; // 0..1
  lipColor: string;
  jawWidth: number; // 0..1
  chinLength: number; // 0..1
  cheekFullness: number; // 0..1
  blushIntensity: number; // 0..1
  facialHair: 'none' | 'stubble' | 'trimmed_beard' | 'full_beard';
}

export interface AvatarHairConfig {
  style: HairStyleType;
  color: string;
  length: number; // 0..1
  texture: HairTextureType;
}

export interface AvatarOutfitConfig {
  topStyle: TopStyleType;
  topColor: string;
  jacketStyle: JacketStyleType;
  jacketColor: string;
  bottomStyle: BottomStyleType;
  bottomColor: string;
  shoeStyle: ShoeStyleType;
  shoeColor: string;
  glasses: GlassesStyleType;
  glassesColor: string;
  watch: boolean;
  watchColor: string;
  hat: HatStyleType;
  hatColor: string;
  necklace: boolean;
}

export interface AvatarConfig {
  bodyBuild: 'slim' | 'average' | 'athletic' | 'broad';
  height: number; // 0..1
  face: AvatarFaceConfig;
  hair: AvatarHairConfig;
  outfit: AvatarOutfitConfig;
  defaultAction: AvatarActionType;
}

export interface SavedAvatarRecord {
  ownerId: string;
  displayName: string;
  username: string;
  thumbnailUrl?: string;
  config: AvatarConfig;
  updatedAt?: Timestamp;
}

export type RoomEnvironment = 'penthouse' | 'terrace' | 'loft' | 'coastal';
export type RoomTheme = 'sunset' | 'midnight' | 'daylight' | 'emerald';

export interface SocialRoom {
  id: string;
  name: string;
  description?: string;
  hostId: string;
  hostName: string;
  isPublic: boolean;
  inviteCode: string;
  environment: RoomEnvironment;
  theme: RoomTheme;
  decorations: string[];
  memberIds: string[];
  invitedIds: string[];
  maxMembers: number;
  lastJoinCode?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomMemberState {
  uid: string;
  displayName: string;
  username: string;
  photoURL?: string;
  x: number;
  z: number;
  rotationY: number;
  action: AvatarActionType;
  emoji?: string;
  emojiAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderPhotoURL?: string;
  text: string;
  createdAt?: Timestamp;
}

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  bodyBuild: 'average',
  height: 0.55,
  face: {
    shape: 'oval',
    skinTone: '#c68d65',
    eyeShape: 'almond',
    eyeColor: '#3b281c',
    eyeSpacing: 0.5,
    eyeSize: 0.5,
    browThickness: 0.55,
    browArch: 0.45,
    noseWidth: 0.48,
    noseLength: 0.52,
    lipFullness: 0.52,
    lipColor: '#9c5a52',
    jawWidth: 0.5,
    chinLength: 0.5,
    cheekFullness: 0.45,
    blushIntensity: 0.25,
    facialHair: 'none',
  },
  hair: {
    style: 'textured_waves',
    color: '#1b1614',
    length: 0.45,
    texture: 'wavy',
  },
  outfit: {
    topStyle: 'tshirt',
    topColor: '#e8e4dc',
    jacketStyle: 'bomber',
    jacketColor: '#232a36',
    bottomStyle: 'trousers',
    bottomColor: '#1e222b',
    shoeStyle: 'sneakers',
    shoeColor: '#d9d6cf',
    glasses: 'none',
    glassesColor: '#22242a',
    watch: true,
    watchColor: '#c4a46b',
    hat: 'none',
    hatColor: '#1d222c',
    necklace: false,
  },
  defaultAction: 'idle',
};

export interface FriendRecord {
  ownerId: string;
  friendId: string;
  displayName: string;
  username: string;
  photoURL?: string;
  createdAt?: Timestamp;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromUsername: string;
  fromPhotoURL?: string;
  toUid: string;
  toName: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatThread {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  createdBy: string;
  participantIds: string[];
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'snap';
  text?: string;
  mediaUrl?: string;
  reactions?: Record<string, string>;
  readBy?: string[];
  deleted: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoURL?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption?: string;
  filterName?: string;
  viewCount: number;
  createdAt?: Timestamp;
  expiresAt?: Timestamp;
}

export interface StoryReaction {
  id: string;
  storyId: string;
  storyAuthorId: string;
  authorId: string;
  authorName: string;
  emoji: string;
  replyText?: string;
  createdAt?: Timestamp;
}

export interface SpotlightPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoURL?: string;
  title: string;
  caption?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  city?: string;
  soundLabel?: string;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  createdAt?: Timestamp;
  isShowcase?: boolean;
}

export interface SpotlightComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  text: string;
  createdAt?: Timestamp;
}

export interface MemoryItem {
  id: string;
  ownerId: string;
  title: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  album: string;
  tags?: string[];
  caption?: string;
  createdAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  type:
    | 'friend_request'
    | 'friend_accept'
    | 'message'
    | 'story_reaction'
    | 'spotlight_like'
    | 'spotlight_comment'
    | 'room_invite';
  text: string;
  read: boolean;
  refId?: string;
  createdAt?: Timestamp;
}

export interface PendingMediaPayload {
  blob: Blob;
  previewUrl: string;
  mediaType: 'image' | 'video';
  filterName?: string;
  caption?: string;
}
