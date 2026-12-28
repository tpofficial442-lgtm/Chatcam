import React, { useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  setDoc,
  serverTimestamp,
  getDocs,
} from 'firebase/firestore';
import {
  Home,
  MessageCircle,
  Camera,
  Compass,
  User as UserIcon,
  Search,
  Plus,
  Bell,
  ArrowLeft,
  Moon,
  Sun,
  Loader2,
  LogIn,
} from 'lucide-react';
import { auth, db, testConnection } from './lib/firebase';
import { BrandMark } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SeoHead } from './components/SeoHead';
import { AuthScreen } from './components/AuthScreen';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { VerifyEmailBanner } from './components/VerifyEmailBanner';
import { HomeView } from './components/HomeView';
import { ExploreView } from './components/ExploreView';
import { ProfileView } from './components/ProfileView';
import { MiniGamesView } from './components/MiniGamesView';
import { UniversalSearchModal } from './components/UniversalSearchModal';
import { QuickActionsSheet } from './components/QuickActionsSheet';
import { CameraView } from './components/CameraView';
import { ChatsView } from './components/ChatsView';
import { StoriesView } from './components/StoriesView';
import { SpotlightView } from './components/SpotlightView';
import { MemoriesView } from './components/MemoriesView';
import { PulseView } from './components/PulseView';
import { AvatarWorldView } from './components/AvatarWorldView';
import { AiAssistantView } from './components/AiAssistantView';
import { FriendsView, Avatar } from './components/FriendsView';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';
import type {
  AppTab,
  UserProfile,
  PendingMediaPayload,
  FriendRecord,
  ActivityVisibility,
  PresenceStatus,
} from './types';

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

type PrimaryTab = 'home' | 'chats' | 'camera' | 'explore' | 'profile';

const VALID_TABS: AppTab[] = [
  'home',
  'chats',
  'camera',
  'explore',
  'profile',
  'stories',
  'spotlight',
  'memories',
  'pulse',
  'avatarWorld',
  'games',
  'ai',
  'friends',
  'notifications',
  'settings',
];

const PRIMARY_TABS: PrimaryTab[] = ['home', 'chats', 'camera', 'explore', 'profile'];

const SUB_TAB_LABELS: Partial<Record<AppTab, string>> = {
  stories: 'Stories',
  spotlight: 'Spotlight',
  memories: 'Memories',
  pulse: 'Pulse Hub',
  avatarWorld: 'Avatar World',
  games: 'Mini Games',
  ai: 'AI Studio',
  friends: 'Friends',
  notifications: 'Notifications',
  settings: 'Settings',
};

function getInitialTab(): AppTab {
  try {
    const param = new URLSearchParams(window.location.search).get('tab') as AppTab | null;
    if (param && VALID_TABS.includes(param)) return param;
  } catch {
    // ignore
  }
  return 'home';
}

function getParentPrimaryTab(tab: AppTab, lastPrimary: PrimaryTab): PrimaryTab {
  if (PRIMARY_TABS.includes(tab as PrimaryTab)) return tab as PrimaryTab;
  if (tab === 'memories' || tab === 'settings') return 'profile';
  if (tab === 'notifications') return lastPrimary;
  return 'explore';
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [guestBrowse, setGuestBrowse] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>(getInitialTab);
  const [lastPrimaryTab, setLastPrimaryTab] = useState<PrimaryTab>('home');
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [openNewChatSignal, setOpenNewChatSignal] = useState(0);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('chatcam_theme');
      if (saved) return saved === 'dark';
    } catch {
      // ignore
    }
    return true;
  });

  const [toast, setToast] = useState<ToastState | null>(null);
  const [pendingMedia, setPendingMedia] = useState<PendingMediaPayload | null>(null);
  const [targetChatId, setTargetChatId] = useState<string | null>(null);
  const [targetRoomId, setTargetRoomId] = useState<string | null>(null);
  const [inspectAvatarUid, setInspectAvatarUid] = useState<string | null>(null);
  const [friendsSearchTarget, setFriendsSearchTarget] = useState<{
    tab: 'friends' | 'requests' | 'discover';
    search: string;
  } | null>(null);
  const [activeWorldRoom, setActiveWorldRoom] = useState<{ id: string; name: string } | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [presencePrefs, setPresencePrefs] = useState<{
    showOnlineStatus: boolean;
    activityVisibility: ActivityVisibility;
    status: PresenceStatus;
    customMessage: string;
  }>(() => {
    try {
      const saved = localStorage.getItem('chatcam_presence_prefs');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      showOnlineStatus: true,
      activityVisibility: 'friends',
      status: 'available',
      customMessage: '',
    };
  });

  // Sync dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('chatcam_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Global Cmd/Ctrl+K shortcut for Universal Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Test Firestore connectivity once on boot
  useEffect(() => {
    testConnection();
  }, []);

  // Load user profile document
  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    setProfileLoading(true);
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        setProfile(null);
      }
    } catch {
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        setGuestBrowse(false);
        loadProfile(user);
      } else {
        setProfile(null);
        setProfileLoading(false);
      }
    });
  }, [loadProfile]);

  // Unread notifications counter
  useEffect(() => {
    if (!authUser || !profile) {
      setUnreadCount(0);
      return;
    }
    const q = query(
      collection(db, 'users', authUser.uid, 'notifications'),
      where('recipientId', '==', authUser.uid),
      where('read', '==', false),
      limit(30)
    );
    return onSnapshot(
      q,
      (snap) => setUnreadCount(snap.size),
      () => {}
    );
  }, [authUser, profile]);

  // Automatic Pulse presence synchronization (respects user privacy controls)
  const pushPresence = useCallback(
    async (online: boolean) => {
      if (!authUser || !profile) return;
      try {
        await setDoc(doc(db, 'presence', profile.uid), {
          ownerId: profile.uid,
          online: online && presencePrefs.showOnlineStatus,
          showOnlineStatus: presencePrefs.showOnlineStatus,
          activityVisibility: presencePrefs.activityVisibility,
          status: presencePrefs.status,
          customMessage: presencePrefs.customMessage.slice(0, 80),
          currentRoomId: online && activeWorldRoom ? activeWorldRoom.id : '',
          currentRoomName: online && activeWorldRoom ? activeWorldRoom.name.slice(0, 60) : '',
          displayName: profile.displayName,
          username: profile.username,
          photoURL: profile.photoURL || '',
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-fatal heartbeat miss
      }
    },
    [authUser, profile, presencePrefs, activeWorldRoom]
  );

  useEffect(() => {
    if (!authUser || !profile) return;
    pushPresence(document.visibilityState === 'visible');
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') pushPresence(true);
    }, 60000);
    const onVis = () => pushPresence(document.visibilityState === 'visible');
    const onHide = () => pushPresence(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
    };
  }, [authUser, profile, pushPresence]);

  const updatePresencePrefs = useCallback(
    (
      patch: Partial<{
        showOnlineStatus: boolean;
        activityVisibility: ActivityVisibility;
        status: PresenceStatus;
        customMessage: string;
      }>
    ) => {
      setPresencePrefs((prev) => {
        const next = { ...prev, ...patch };
        try {
          localStorage.setItem('chatcam_presence_prefs', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }, []);

  const navigate = useCallback((tab: AppTab) => {
    if (PRIMARY_TABS.includes(tab as PrimaryTab)) {
      setLastPrimaryTab(tab as PrimaryTab);
    }
    setActiveTab(tab);
  }, []);

  const handleBackFromSubView = () => {
    const dest = getParentPrimaryTab(activeTab, lastPrimaryTab);
    setActiveTab(dest === activeTab ? 'home' : dest);
  };

  const handleStartChatWithFriend = async (friend: FriendRecord) => {
    if (!profile) return;
    try {
      const q = query(
        collection(db, 'chats'),
        where('participantIds', 'array-contains', profile.uid),
        limit(40)
      );
      const snap = await getDocs(q);
      const existing = snap.docs.find((d) => {
        const data = d.data();
        return (
          data.type === 'direct' &&
          Array.isArray(data.participantIds) &&
          data.participantIds.includes(friend.friendId)
        );
      });
      if (existing) {
        setTargetChatId(existing.id);
      } else {
        const chatRef = doc(collection(db, 'chats'));
        await setDoc(chatRef, {
          type: 'direct',
          name: friend.displayName,
          createdBy: profile.uid,
          participantIds: [profile.uid, friend.friendId],
          lastMessageText: '',
          lastMessageSenderId: '',
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setTargetChatId(chatRef.id);
      }
      navigate('chats');
    } catch {
      notify('Could not open chat right now.', 'error');
    }
  };

  const handleOpenRoom = (roomId: string) => {
    setInspectAvatarUid(null);
    setTargetRoomId(roomId);
    setActiveTab('avatarWorld');
  };

  const handleInspectAvatar = (uid: string) => {
    setTargetRoomId(null);
    setInspectAvatarUid(uid);
    setActiveTab('avatarWorld');
  };

  const handleOpenAvatarStudio = () => {
    setTargetRoomId(null);
    setInspectAvatarUid(null);
    setActiveTab('avatarWorld');
  };

  const requireAuth = () => {
    setGuestBrowse(false);
    notify('Sign in to use this feature.', 'info');
  };

  // Loading state
  if (!authReady || (authUser && profileLoading)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#F7F8FA] dark:bg-[#0A0D12]">
        <BrandMark size="lg" />
        <Loader2 className="w-5 h-5 animate-spin text-[#F25C05]" />
      </div>
    );
  }

  // Signed-out auth screen (with guest Spotlight browsing option)
  if (!authUser && !guestBrowse) {
    return (
      <ErrorBoundary>
        <SeoHead activeTab={activeTab} />
        <AuthScreen
          onBrowseSpotlight={() => {
            setGuestBrowse(true);
            setActiveTab('home');
          }}
        />
      </ErrorBoundary>
    );
  }

  // First-time Google/Email user missing Firestore profile
  if (authUser && !profile) {
    return (
      <ErrorBoundary>
        <SeoHead activeTab={activeTab} />
        <ProfileSetupModal authUser={authUser} onComplete={() => loadProfile(authUser)} />
      </ErrorBoundary>
    );
  }

  const primaryNav: Array<{
    id: PrimaryTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    primary?: boolean;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'chats', label: 'Chat', icon: MessageCircle },
    { id: 'camera', label: 'Camera', icon: Camera, primary: true },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const activePrimaryHighlight = getParentPrimaryTab(activeTab, lastPrimaryTab);
  const isImmersiveTab =
    activeTab === 'camera' || activeTab === 'spotlight' || activeTab === 'avatarWorld';
  const isSubView = !PRIMARY_TABS.includes(activeTab as PrimaryTab);
  const showShellBackBar =
    isSubView && activeTab !== 'settings' && activeTab !== 'games';
  const authRequiredTab = [
    'chats',
    'profile',
    'memories',
    'pulse',
    'avatarWorld',
    'friends',
    'notifications',
    'settings',
  ].includes(activeTab);

  return (
    <ErrorBoundary>
      <SeoHead activeTab={activeTab} />

      <div className="h-[100dvh] w-full flex flex-col lg:flex-row bg-[#F7F8FA] dark:bg-[#0A0D12] text-slate-900 dark:text-slate-100 overflow-hidden overflow-x-hidden">
        {/* Desktop Sidebar Navigation — Clean 5 Primary Destinations */}
        <aside className="hidden lg:flex flex-col w-[232px] shrink-0 bg-white dark:bg-[#10141D] border-r border-slate-200 dark:border-white/10 p-4">
          <div className="px-2 py-2 mb-4">
            <button onClick={() => navigate('home')} className="cursor-pointer">
              <BrandMark size="md" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full min-h-[40px] px-3 mb-3 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-left truncate">Search</span>
            <span className="font-mono-nums text-[10px] opacity-70">⌘K</span>
          </button>

          <nav className="flex-1 space-y-1">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = activePrimaryHighlight === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#F25C05] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
            <button
              type="button"
              onClick={() => setQuickActionsOpen(true)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#0F9D8A] hover:bg-[#0B8272] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Quick Create
            </button>

            <button
              type="button"
              onClick={() => navigate('notifications')}
              className={`w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-2.5 cursor-pointer ${
                activeTab === 'notifications'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <Bell className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#F25C05] text-white text-[10px] font-mono-nums font-bold">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setDarkMode((d) => !d)}
              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2.5 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              {darkMode ? 'Light theme' : 'Dark theme'}
            </button>

            {profile ? (
              <button
                onClick={() => navigate('profile')}
                className="w-full p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2.5 text-left cursor-pointer"
              >
                <Avatar name={profile.displayName} url={profile.photoURL} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{profile.displayName}</p>
                  <p className="text-[11px] text-slate-500 truncate">@{profile.username}</p>
                </div>
              </button>
            ) : (
              <button
                onClick={() => setGuestBrowse(false)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#F25C05] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" /> Sign in
              </button>
            )}
          </div>
        </aside>

        {/* Main Workspace Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Compact Mobile Header (52px) — hidden on immersive camera/spotlight/3D views */}
          {!isImmersiveTab && (
            <header className="lg:hidden min-h-[52px] pt-safe pb-1 shrink-0 px-3.5 bg-white dark:bg-[#10141D] border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 z-30">
              <button onClick={() => navigate('home')} className="cursor-pointer shrink-0">
                <BrandMark size="sm" />
              </button>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Search ChatCam"
                >
                  <Search className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setQuickActionsOpen(true)}
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Quick actions"
                >
                  <Plus className="w-5 h-5 text-[#F25C05]" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('notifications')}
                  className="relative min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Open Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F25C05] text-white text-[10px] font-mono-nums font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>
              </div>
            </header>
          )}

          {/* Clear Back Navigation Bar for Sub-Views */}
          {showShellBackBar && (
            <div className="h-[46px] shrink-0 px-3 bg-white dark:bg-[#10141D] border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 z-20">
              <button
                type="button"
                onClick={handleBackFromSubView}
                className="min-h-[36px] px-2.5 -ml-1 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to {getParentPrimaryTab(activeTab, lastPrimaryTab) === 'profile' ? 'Profile' : getParentPrimaryTab(activeTab, lastPrimaryTab) === 'home' ? 'Home' : 'Explore'}
              </button>
              <span className="font-display text-sm font-bold truncate">
                {SUB_TAB_LABELS[activeTab] || ''}
              </span>
              <span className="w-12" />
            </div>
          )}

          {/* Email verification prompt when signed in with unverified email */}
          {authUser && !authUser.emailVerified && !isImmersiveTab && (
            <VerifyEmailBanner user={authUser} onRefresh={() => setAuthUser({ ...authUser } as User)} />
          )}

          {/* Active View Canvas */}
          <main
            className={`flex-1 min-h-0 min-w-0 ${
              isImmersiveTab || activeTab === 'chats' || activeTab === 'ai'
                ? 'overflow-hidden'
                : 'overflow-y-auto overflow-x-hidden'
            }`}
          >
            {!profile && authRequiredTab ? (
              <div className="h-full flex items-center justify-center p-8 text-center">
                <div className="max-w-sm space-y-4">
                  <BrandMark size="md" />
                  <h2 className="font-display text-2xl font-bold">Sign in required</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Sign in to access your profile, chats, friends, memories, Pulse rooms, 3D Avatar World, and settings.
                  </p>
                  <button
                    onClick={() => setGuestBrowse(false)}
                    className="min-h-[46px] px-6 rounded-xl bg-[#F25C05] hover:bg-[#D94E00] text-white text-sm font-semibold cursor-pointer"
                  >
                    Sign in or create account
                  </button>
                </div>
              </div>
            ) : (
              <>
                {activeTab === 'home' && (
                  <HomeView
                    profile={profile}
                    onNavigate={navigate}
                    onOpenSearch={() => setSearchOpen(true)}
                    onOpenQuickActions={() => setQuickActionsOpen(true)}
                    onStartChat={handleStartChatWithFriend}
                    onOpenRoom={handleOpenRoom}
                    onInspectAvatar={handleInspectAvatar}
                    onRequireAuth={requireAuth}
                  />
                )}
                {activeTab === 'explore' && (
                  <ExploreView
                    profile={profile}
                    onNavigate={navigate}
                    onOpenSearch={() => setSearchOpen(true)}
                    onOpenRoom={handleOpenRoom}
                    onRequireAuth={requireAuth}
                  />
                )}
                {activeTab === 'profile' && profile && (
                  <ProfileView
                    profile={profile}
                    onNavigate={navigate}
                    onOpenAvatarStudio={handleOpenAvatarStudio}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'games' && (
                  <MiniGamesView onBack={() => navigate('explore')} />
                )}
                {activeTab === 'camera' && (
                  <CameraView
                    profile={profile}
                    onSendToChat={(payload) => {
                      setPendingMedia(payload);
                      navigate('chats');
                    }}
                    onRequireAuth={requireAuth}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'chats' && profile && (
                  <ChatsView
                    profile={profile}
                    pendingMedia={pendingMedia}
                    clearPendingMedia={() => setPendingMedia(null)}
                    initialChatId={targetChatId}
                    openNewSignal={openNewChatSignal}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'stories' && (
                  <StoriesView
                    profile={profile}
                    onRequireAuth={requireAuth}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'spotlight' && (
                  <SpotlightView
                    profile={profile}
                    onRequireAuth={requireAuth}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'memories' && profile && (
                  <MemoriesView profile={profile} onNotify={notify} />
                )}
                {activeTab === 'pulse' && profile && (
                  <PulseView
                    profile={profile}
                    myPresence={presencePrefs}
                    onUpdatePresencePrefs={updatePresencePrefs}
                    onStartChat={handleStartChatWithFriend}
                    onEnterAvatarWorldRoom={handleOpenRoom}
                    onInspectAvatar={handleInspectAvatar}
                    onOpenAvatarStudio={handleOpenAvatarStudio}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'avatarWorld' && profile && (
                  <AvatarWorldView
                    profile={profile}
                    initialRoomId={targetRoomId}
                    inspectUserId={inspectAvatarUid}
                    onClearTargets={() => {
                      setTargetRoomId(null);
                      setInspectAvatarUid(null);
                    }}
                    onRoomChange={(id, name) =>
                      setActiveWorldRoom(id && name ? { id, name } : null)
                    }
                    onNotify={notify}
                  />
                )}
                {activeTab === 'ai' && <AiAssistantView />}
                {activeTab === 'friends' && profile && (
                  <FriendsView
                    profile={profile}
                    onStartChat={handleStartChatWithFriend}
                    onViewAvatar={handleInspectAvatar}
                    onNotify={notify}
                    initialSubTab={friendsSearchTarget?.tab}
                    initialSearch={friendsSearchTarget?.search}
                  />
                )}
                {activeTab === 'notifications' && profile && (
                  <NotificationsView
                    profile={profile}
                    onNavigate={navigate}
                    onOpenRoom={handleOpenRoom}
                    onNotify={notify}
                  />
                )}
                {activeTab === 'settings' && authUser && profile && (
                  <SettingsView
                    authUser={authUser}
                    profile={profile}
                    darkMode={darkMode}
                    onToggleDarkMode={() => setDarkMode((d) => !d)}
                    presencePrefs={presencePrefs}
                    onUpdatePresencePrefs={updatePresencePrefs}
                    onBack={() => navigate('profile')}
                    onProfileChange={() => loadProfile(authUser)}
                    onNotify={notify}
                  />
                )}
              </>
            )}
          </main>

          {/* Mobile Fixed Bottom Navigation — EXACTLY 5 Primary Items */}
          <nav
            aria-label="Primary mobile navigation"
            className="lg:hidden shrink-0 bg-white dark:bg-[#10141D] border-t border-slate-200 dark:border-white/10 grid grid-cols-5 items-center h-[60px] pb-safe z-30"
          >
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = activePrimaryHighlight === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer transition-colors ${
                    item.primary
                      ? 'text-white'
                      : active
                      ? 'text-[#F25C05]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.primary ? (
                    <span
                      className={`w-11 h-11 -mt-2 rounded-2xl flex items-center justify-center shadow-lg transition-transform active:scale-95 ${
                        active ? 'bg-[#F25C05]' : 'bg-slate-900 dark:bg-[#F25C05]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                  ) : (
                    <>
                      <Icon className="w-5 h-5" />
                      <span className="text-[10px] font-semibold tracking-tight mt-0.5">
                        {item.label}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Universal Search Modal */}
        <UniversalSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          profile={profile}
          onNavigate={navigate}
          onOpenChat={(chatId) => {
            setTargetChatId(chatId);
            navigate('chats');
          }}
          onStartChatWithFriend={handleStartChatWithFriend}
          onOpenRoom={handleOpenRoom}
          onRequireAuth={requireAuth}
          onOpenFriendsSearch={(searchTerm) => {
            setFriendsSearchTarget({ tab: 'discover', search: searchTerm });
            navigate('friends');
          }}
          onNotify={notify}
        />

        {/* Quick Actions Sheet */}
        <QuickActionsSheet
          open={quickActionsOpen}
          onClose={() => setQuickActionsOpen(false)}
          onCamera={() => navigate('camera')}
          onAddFriends={() => (profile ? navigate('friends') : requireAuth())}
          onCreateStory={() => (profile ? navigate('stories') : requireAuth())}
          onNewChat={() => {
            if (!profile) {
              requireAuth();
              return;
            }
            navigate('chats');
            setOpenNewChatSignal((n) => n + 1);
          }}
        />

        {/* Toast feedback banner */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed top-16 lg:top-4 left-1/2 -translate-x-1/2 z-[700] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg transition-opacity max-w-[90vw] text-center ${
              toast.tone === 'error'
                ? 'bg-red-600 text-white'
                : toast.tone === 'success'
                ? 'bg-[#0F9D8A] text-white'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
            }`}
          >
            {toast.message}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
