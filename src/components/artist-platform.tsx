"use client";

import Image from "next/image";
import {
  ArrowLeft,
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Check,
  Compass,
  Heart,
  ImagePlus,
  Link2,
  LockKeyhole,
  LogOut,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  Palette,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Settings2,
  Shapes,
  Sparkles,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getSession, signIn } from "next-auth/react";
import { normalizePostTags } from "@/lib/content-validation";

type Section =
  | "home"
  | "explore"
  | "jobs"
  | "messages"
  | "market"
  | "profile"
  | "moderation";
type FeedTab = "For you" | "Following" | "Latest" | "Saved";
type ExploreContent = "all" | "artwork" | "artists";
type ExploreSort = "popular" | "latest";
type ReportReason = "spam" | "inappropriate" | "harassment" | "copyright" | "other";

type Post = {
  id: string;
  artistId?: string;
  userId: string;
  name: string;
  handle: string;
  avatar: string;
  role: string;
  time: string;
  caption: string;
  image: string;
  tags: string[];
  likes: number;
  comments: number;
  shape: "tall" | "wide" | "square";
  verified?: boolean;
  mediaUrl?: string;
  liked?: boolean;
  saved?: boolean;
  isOwn?: boolean;
};

type Job = {
  id: string;
  userId: string;
  title: string;
  client: string;
  budget: string;
  type: string;
  posted: string;
  skills: string[];
  description?: string;
  isOwn?: boolean;
  applicationCount?: number;
  applied?: boolean;
};

type Conversation = {
  id: string | null;
  artistId: string;
  name: string;
  handle: string;
  avatar: string;
  lastMessage: string;
  updatedAt: string;
  unread: boolean;
};

type ActivityNotification = {
  id: string;
  type: "like" | "comment" | "follow" | "job_application";
  actorId: string;
  actorArtistId: string;
  actorName: string;
  actorHandle: string;
  actorAvatar: string;
  postId: string;
  jobId: string;
  message: string;
  createdAt: string;
  read: boolean;
};

type DirectMessage = {
  id: string;
  senderId: string;
  senderName: string;
  senderHandle: string;
  senderImage: string;
  text: string;
  createdAt: string;
  isOwn: boolean;
  sharedArtwork?: {
    id: string;
    image: string;
    caption: string;
    artistName: string;
    artistHandle: string;
    artistAvatar: string;
    likes: number;
    comments: number;
  };
};

type MarketListing = {
  id: string;
  postId: string;
  image: string;
  artworkCaption: string;
  title: string;
  price: string;
  kind: string;
  description: string;
  createdAt: string;
  isOwn: boolean;
  seller: {
    id: string;
    name: string;
    handle: string;
    avatar: string;
  };
};

type Artist = {
  id: string;
  name: string;
  handle: string;
  role: string;
  avatar: string;
  following?: boolean;
  bio?: string;
  headline?: string;
  pronouns?: string;
  website?: string;
  location?: string;
  skills?: string[];
  availableForWork?: boolean;
  followerCount?: number;
  isOwn?: boolean;
  blockedByMe?: boolean;
};

type Profile = {
  id: string;
  name: string;
  handle: string;
  email: string;
  avatar: string;
  googleAvatar: string;
  headline: string;
  pronouns: string;
  bio: string;
  location: string;
  website: string;
  skills: string[];
  availableForWork: boolean;
  followerCount: number;
  isNewUser?: boolean;
  isAdmin?: boolean;
};

type BlockedArtist = {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  role: string;
  blockedByMe: true;
};

type ModerationReport = {
  id: string;
  postId: string;
  reason: string;
  createdAt: string;
  reporter: string;
  artist: string;
  artistHandle: string;
  image: string;
  caption: string;
  postAvailable: boolean;
};

type Comment = {
  id: string;
  userId: string;
  name: string;
  handle: string;
  avatar: string;
  text: string;
  createdAt: string;
};

type Application = {
  id: string;
  userId: string;
  artistId: string;
  name: string;
  email: string;
  handle: string;
  avatar: string;
  createdAt: string;
};

type AppStatus = {
  database: boolean;
  databaseConfigured: boolean;
  googleAuth: boolean;
  cloudinary: boolean;
};

const initialStatus: AppStatus = {
  database: false,
  databaseConfigured: false,
  googleAuth: false,
  cloudinary: false,
};

const exploreCategories = [
  { name: "Digital illustration", query: "illustration" },
  { name: "Painting", query: "painting" },
  { name: "3D & motion", query: "3d" },
  { name: "Color studies", query: "color" },
  { name: "Portraits", query: "portrait" },
  { name: "Creative process", query: "process" },
];
const postTagSuggestions = [
  "illustration",
  "digital-art",
  "painting",
  "character-design",
  "concept-art",
  "portrait",
  "3d",
  "animation",
  "watercolor",
  "typography",
  "sketchbook",
  "landscape",
];

const navigation: { id: Section; label: string; icon: typeof Compass }[] = [
  { id: "home", label: "Home feed", icon: Shapes },
  { id: "explore", label: "Explore", icon: Compass },
  { id: "jobs", label: "Jobs & hiring", icon: BriefcaseBusiness },
  { id: "messages", label: "Messages", icon: MessageCircle },
  { id: "market", label: "Art market", icon: Palette },
  { id: "profile", label: "My portfolio", icon: UserRound },
  { id: "moderation", label: "Moderation", icon: ShieldAlert },
];

function Avatar({
  src,
  name,
  size = "normal",
}: {
  src?: string;
  name: string;
  size?: "small" | "normal" | "large";
}) {
  return (
    <span className={`avatar ${size}`} aria-label={`${name}'s profile picture`}>
      {src ? (
        <Image src={src} alt="" width={48} height={48} unoptimized />
      ) : (
        name
          .split(" ")
          .map((part) => part[0])
          .slice(0, 2)
          .join("")
      )}
    </span>
  );
}

function SignInForm({
  status,
  showToast,
  secondary = false,
  compact = false,
}: {
  status: AppStatus;
  showToast: (message: string, error?: boolean) => void;
  secondary?: boolean;
  compact?: boolean;
}) {
  async function submitSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status.googleAuth) {
      showToast(
        "Google sign-in is not configured. Follow the setup guide in README.md.",
        true,
      );
      return;
    }

    try {
      await signIn("google", { redirectTo: "/" });
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not start Google sign-in.",
        true,
      );
    }
  }

  return (
    <form
      className="sign-in-form"
      onSubmit={(event) => void submitSignIn(event)}
    >
      <input type="hidden" name="callbackUrl" value="/" />
      <button
        className={secondary ? "secondary-button" : "sign-in-button"}
        type="submit"
        aria-label="Sign in with Google"
      >
        <UserRound size={15} />
        <span>{compact ? "Sign in" : "Sign in with Google"}</span>
      </button>
    </form>
  );
}

function getDeliveryImageUrl(url: string) {
  return url.includes("res.cloudinary.com")
    ? url.replace("/upload/", "/upload/f_auto,q_auto:best/")
    : url;
}

export function ArtistPlatform() {
  const [section, setSection] = useState<Section>("home");
  const [feedTab, setFeedTab] = useState<FeedTab>("For you");
  const [exploreContent, setExploreContent] = useState<ExploreContent>("all");
  const [exploreSort, setExploreSort] = useState<ExploreSort>("latest");
  const [availableArtistsOnly, setAvailableArtistsOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [blockedArtists, setBlockedArtists] = useState<BlockedArtist[]>([]);
  const [moderationReports, setModerationReports] = useState<ModerationReport[]>([]);
  const [moderationLoading, setModerationLoading] = useState(false);
  const [moderationError, setModerationError] = useState("");
  const [marketListings, setMarketListings] = useState<MarketListing[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activityNotifications, setActivityNotifications] = useState<ActivityNotification[]>([]);
  const [unreadActivityCount, setUnreadActivityCount] = useState(0);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ownPosts, setOwnPosts] = useState<Post[]>([]);
  const [artworkPreview, setArtworkPreview] = useState<Post | null>(null);
  const [artworkDimensions, setArtworkDimensions] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [selectedArtist, setSelectedArtist] = useState<Artist | null>(null);
  const [selectedArtistPosts, setSelectedArtistPosts] = useState<Post[]>([]);
  const [selectedArtistLoading, setSelectedArtistLoading] = useState(false);
  const selectedArtistRequestIdRef = useRef(0);
  const [avatarPreview, setAvatarPreview] = useState<{ src: string; name: string } | null>(null);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const messageThreadRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollMessagesRef = useRef(true);
  const [directMessageText, setDirectMessageText] = useState("");
  const [pendingSharedPost, setPendingSharedPost] = useState<Post | null>(null);
  const [sharePostFor, setSharePostFor] = useState<Post | null>(null);
  const [commentsFor, setCommentsFor] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [profileFormOpen, setProfileFormOpen] = useState(false);
  const [profileAvatarFile, setProfileAvatarFile] = useState<File | null>(null);
  const [profileAvatarPreview, setProfileAvatarPreview] = useState("");
  const [applicationsFor, setApplicationsFor] = useState<Job | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [ownPostsLoading, setOwnPostsLoading] = useState(false);
  const [marketLoading, setMarketLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageSending, setMessageSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [status, setStatus] = useState<AppStatus>(initialStatus);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [postActionsFor, setPostActionsFor] = useState<Post | null>(null);
  const [reportingPost, setReportingPost] = useState<Post | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>("inappropriate");
  const [jobFormOpen, setJobFormOpen] = useState(false);
  const [marketListingOpen, setMarketListingOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [infoDialog, setInfoDialog] = useState<
    "about" | "guidelines" | null
  >(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState("");
  const [caption, setCaption] = useState("");
  const [tags, setTags] = useState("");
  const [videoLink, setVideoLink] = useState("");

  useEffect(() => {
    let active = true;
    async function loadPlatformData() {
      try {
        const statusResponse = await fetch("/api/status", { cache: "no-store" });
        if (!statusResponse.ok) throw new Error("Could not read app configuration.");
        const currentStatus = (await statusResponse.json()) as AppStatus;
        if (!active) return;
        setStatus(currentStatus);
        setStatusLoaded(true);

        if (currentStatus.database) {
          const [jobsResponse, artistsResponse] = await Promise.all([
            fetch("/api/jobs", { cache: "no-store" }),
            fetch("/api/artists", { cache: "no-store" }),
          ]);
          if (!jobsResponse.ok || !artistsResponse.ok) {
            throw new Error("Could not load community data. Check your database connection.");
          }
          const savedJobs = (await jobsResponse.json()) as Job[];
          const savedArtists = (await artistsResponse.json()) as Artist[];
          if (!active) return;
          setJobs(savedJobs);
          setArtists(savedArtists);

          if (currentStatus.googleAuth) {
            const session = await getSession();
            if (!active) return;
            if (session?.user) {
              const profileResponse = await fetch("/api/profile", {
                cache: "no-store",
              });
              if (profileResponse.ok) {
                setProfile((await profileResponse.json()) as Profile);
              } else {
                const result = (await profileResponse.json()) as { error?: string };
                throw new Error(result.error ?? "Could not load your profile.");
              }
            }
          }
        }
      } catch (error) {
        if (!active) return;
        setToast({
          message:
            error instanceof Error ? error.message : "Could not load community data.",
          error: true,
        });
      } finally {
        if (active) {
          setStatusLoaded(true);
          setLoading(false);
        }
      }
    }

    void loadPlatformData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      !statusLoaded ||
      !status.database ||
      (section !== "home" && section !== "explore")
    ) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      const mode =
        section === "explore"
          ? exploreSort === "popular"
            ? "For you"
            : "Latest"
          : feedTab;
      const params = new URLSearchParams({ mode });
      if (search.trim()) params.set("q", search.trim());
      try {
        const response = await fetch(`/api/posts?${params.toString()}`, {
          cache: "no-store",
        });
        const result = (await response.json()) as Post[] | { error?: string };
        if (!response.ok) {
          if (mode === "Following" || mode === "Saved") {
            setPosts([]);
            showToast("Sign in to see your personal feed.", true);
            return;
          }
          throw new Error(
            !Array.isArray(result) ? result.error ?? "Could not load artwork." : "Could not load artwork.",
          );
        }
        if (active && Array.isArray(result)) setPosts(result);
      } catch (error) {
        if (active) {
          showToast(
            error instanceof Error ? error.message : "Could not load artwork.",
            true,
          );
        }
      }
    }, search.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    artists,
    blockedArtists,
    exploreSort,
    feedTab,
    profile,
    search,
    section,
    status.database,
    statusLoaded,
  ]);

  useEffect(() => {
    if (!statusLoaded || !status.database || section !== "explore") return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const query = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
        const response = await fetch(`/api/artists${query}`, { cache: "no-store" });
        const result = (await response.json()) as Artist[] | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result)
              ? result.error ?? "Could not search artists."
              : "Could not search artists.",
          );
        }
        if (active) setArtists(result);
      } catch (error) {
        if (active) {
          showToast(error instanceof Error ? error.message : "Could not search artists.", true);
        }
      }
    }, search.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [blockedArtists, search, section, status.database, statusLoaded]);

  const profileId = profile?.id;

  useEffect(() => {
    if (!profileId) return;
    let active = true;
    void fetch("/api/blocks", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as
          | Omit<BlockedArtist, "role" | "blockedByMe">[]
          | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result)
              ? result.error ?? "Could not load blocked artists."
              : "Could not load blocked artists.",
          );
        }
        if (active) {
          setBlockedArtists(
            result.map((artist) => ({
              ...artist,
              role: "Artist",
              blockedByMe: true,
            })),
          );
        }
      })
      .catch((error: unknown) => {
        if (active) {
          showToast(
            error instanceof Error ? error.message : "Could not load blocked artists.",
            true,
          );
        }
      });
    return () => {
      active = false;
    };
  }, [profileId]);

  useEffect(() => {
    if (section !== "moderation" || !profile?.isAdmin) return;
    let active = true;
    void fetch("/api/admin/reports", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as
          | ModerationReport[]
          | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result)
              ? result.error ?? "Could not load reports."
              : "Could not load reports.",
          );
        }
        if (active) setModerationReports(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setModerationError(
            error instanceof Error ? error.message : "Could not load reports.",
          );
        }
      })
      .finally(() => {
        if (active) setModerationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.isAdmin, section]);

  useEffect(() => {
    if (!statusLoaded || !status.database || section !== "jobs") return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const query = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
        const response = await fetch(`/api/jobs${query}`, { cache: "no-store" });
        const result = (await response.json()) as Job[] | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result) ? result.error ?? "Could not search jobs." : "Could not search jobs.",
          );
        }
        if (active) setJobs(result);
      } catch (error) {
        if (active) {
          showToast(error instanceof Error ? error.message : "Could not search jobs.", true);
        }
      }
    }, search.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, section, status.database, statusLoaded]);

  useEffect(() => {
    if (!statusLoaded || !status.database || section !== "market") return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setMarketLoading(true);
      try {
        const query = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
        const response = await fetch(`/api/market${query}`, { cache: "no-store" });
        const result = (await response.json()) as MarketListing[] | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result) ? result.error ?? "Could not load the art market." : "Could not load the art market.",
          );
        }
        if (active) setMarketListings(result);
      } catch (error) {
        if (active) {
          showToast(
            error instanceof Error ? error.message : "Could not load the art market.",
            true,
          );
        }
      } finally {
        if (active) setMarketLoading(false);
      }
    }, search.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, section, status.database, statusLoaded]);

  useEffect(() => {
    if (!statusLoaded || !status.database || !profile) return;
    let active = true;
    let requestInFlight = false;
    let hasReportedError = false;

    async function refreshInbox() {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const response = await fetch("/api/messages", { cache: "no-store" });
        const result = (await response.json()) as Conversation[] | { error?: string };
        if (!response.ok || !Array.isArray(result)) {
          throw new Error(
            !Array.isArray(result) ? result.error ?? "Could not load your messages." : "Could not load your messages.",
          );
        }
        if (active) {
          setConversations(result);
          setActiveConversation((current) => {
            if (!current || current.id) return current;
            return result.find((item) => item.artistId === current.artistId) ?? current;
          });
          hasReportedError = false;
        }
      } catch (error) {
        if (active && !hasReportedError) {
          showToast(
            error instanceof Error ? error.message : "Could not load your messages.",
            true,
          );
          hasReportedError = true;
        }
      } finally {
        requestInFlight = false;
        if (active) setMessagesLoading(false);
      }
    }

    const pollInbox = () => {
      if (document.visibilityState === "visible") void refreshInbox();
    };
    void refreshInbox();
    const interval = window.setInterval(pollInbox, 5000);
    document.addEventListener("visibilitychange", pollInbox);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", pollInbox);
    };
  }, [profile, section, status.database, statusLoaded]);

  useEffect(() => {
    if (!statusLoaded || !status.database || !profile) return;
    let active = true;
    let requestInFlight = false;
    let hasReportedError = false;

    async function refreshActivityNotifications() {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" });
        const result = (await response.json()) as
          | { notifications: ActivityNotification[]; unreadCount: number }
          | { error?: string };
        if (
          !response.ok ||
          !("notifications" in result) ||
          !Array.isArray(result.notifications)
        ) {
          throw new Error(
            !("notifications" in result)
              ? result.error ?? "Could not load notifications."
              : "Could not load notifications.",
          );
        }
        if (active) {
          setActivityNotifications(result.notifications);
          setUnreadActivityCount(result.unreadCount);
          hasReportedError = false;
        }
      } catch (error) {
        if (active && !hasReportedError) {
          showToast(
            error instanceof Error ? error.message : "Could not load notifications.",
            true,
          );
          hasReportedError = true;
        }
      } finally {
        requestInFlight = false;
      }
    }

    const pollNotifications = () => {
      if (document.visibilityState === "visible") {
        void refreshActivityNotifications();
      }
    };
    void refreshActivityNotifications();
    const interval = window.setInterval(pollNotifications, 15000);
    document.addEventListener("visibilitychange", pollNotifications);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", pollNotifications);
    };
  }, [profile, status.database, statusLoaded]);

  useEffect(() => {
    if (
      !statusLoaded ||
      !status.database ||
      !profile ||
      section !== "messages" ||
      !activeConversation?.id
    ) {
      return;
    }
    const activeConversationId = activeConversation.id;
    let active = true;
    let requestInFlight = false;
    let hasReportedError = false;

    async function refreshActiveConversation() {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const response = await fetch(`/api/messages/${activeConversationId}`, {
          cache: "no-store",
        });
        const result = (await response.json()) as
          | { conversation: Conversation; messages: DirectMessage[] }
          | { error?: string };
        if (!response.ok || !("messages" in result)) {
          throw new Error(
            "error" in result
              ? result.error ?? "Could not load this conversation."
              : "Could not load this conversation.",
          );
        }
        if (active) {
          setDirectMessages(result.messages);
          setConversations((current) =>
            current.map((conversation) =>
              conversation.id === result.conversation.id
                ? result.conversation
                : conversation,
            ),
          );
          setUnreadActivityCount((count) => count + 1);
          setActiveConversation((current) =>
            current?.id === result.conversation.id ? result.conversation : current,
          );
          hasReportedError = false;
        }
      } catch (error) {
        if (active && !hasReportedError) {
          showToast(
            error instanceof Error ? error.message : "Could not load this conversation.",
            true,
          );
          hasReportedError = true;
        }
      } finally {
        requestInFlight = false;
      }
    }

    const pollConversation = () => {
      if (document.visibilityState === "visible") void refreshActiveConversation();
    };
    void refreshActiveConversation();
    const interval = window.setInterval(pollConversation, 3000);
    document.addEventListener("visibilitychange", pollConversation);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", pollConversation);
    };
  }, [activeConversation?.id, profile, section, status.database, statusLoaded]);

  useEffect(() => {
    if (!directMessages.length || !shouldAutoScrollMessagesRef.current) return;
    messageThreadRef.current?.scrollTo({
      top: messageThreadRef.current.scrollHeight,
      behavior: directMessages.length > 1 ? "smooth" : "auto",
    });
  }, [activeConversation?.id, directMessages.length]);

  useEffect(() => {
    if (
      (section !== "profile" && section !== "market") ||
      !profile ||
      !status.database
    ) {
      return;
    }
    let active = true;
    fetch("/api/posts?mode=Mine", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as Post[] | { error?: string };
        if (!response.ok) {
          throw new Error(
            !Array.isArray(result) ? result.error ?? "Could not load your portfolio." : "Could not load your portfolio.",
          );
        }
        if (active && Array.isArray(result)) setOwnPosts(result);
      })
      .catch((error: unknown) => {
        if (active) {
          showToast(
            error instanceof Error ? error.message : "Could not load your portfolio.",
            true,
          );
        }
      })
      .finally(() => {
        if (active) setOwnPostsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile, section, status.database]);

  useEffect(() => {
    const postId = new URLSearchParams(window.location.search).get("artwork");
    if (!postId) return;
    let active = true;
    fetch(`/api/posts?postId=${encodeURIComponent(postId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as Post | { error?: string };
        if (!response.ok || !("id" in result)) {
          throw new Error(
            "error" in result ? result.error ?? "Could not open this artwork." : "Could not open this artwork.",
          );
        }
        if (active) {
          setPosts((current) => [
            result,
            ...current.filter((post) => post.id !== result.id),
          ]);
          if (result.image) {
            setArtworkPreview(result);
          } else {
            window.setTimeout(
              () => document.getElementById(`post-${result.id}`)?.scrollIntoView({ behavior: "smooth" }),
              100,
            );
          }
        }
      })
      .catch((error: unknown) => {
        if (active) {
          showToast(
            error instanceof Error ? error.message : "Could not open this artwork.",
            true,
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (uploadPreview.startsWith("blob:")) URL.revokeObjectURL(uploadPreview);
    };
  }, [uploadPreview]);

  useEffect(() => {
    return () => {
      if (profileAvatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(profileAvatarPreview);
      }
    };
  }, [profileAvatarPreview]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!artworkPreview) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (commentsFor || sharePostFor) return;
      setArtworkPreview(null);
      const url = new URL(window.location.href);
      if (url.searchParams.has("artwork")) {
        url.searchParams.delete("artwork");
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [artworkPreview, commentsFor, sharePostFor]);

  useEffect(() => {
    if (!commentsFor && !sharePostFor) return;
    const closeTopModalOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (commentsFor) setCommentsFor(null);
      else setSharePostFor(null);
    };
    window.addEventListener("keydown", closeTopModalOnEscape);
    return () => window.removeEventListener("keydown", closeTopModalOnEscape);
  }, [commentsFor, sharePostFor]);

  useEffect(() => {
    if (!avatarPreview) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAvatarPreview(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [avatarPreview]);

  function rememberArtworkDimensions(postId: string, image: HTMLImageElement) {
    const { naturalWidth, naturalHeight } = image;
    setArtworkDimensions((current) => {
      if (
        current[postId]?.width === naturalWidth &&
        current[postId]?.height === naturalHeight
      ) {
        return current;
      }
      return {
        ...current,
        [postId]: { width: naturalWidth, height: naturalHeight },
      };
    });
  }

  const filteredPosts = useMemo(() => {
    const query = search.trim().replace(/^#+/, "").toLowerCase();
    return posts.filter((post) => {
      const matchesSearch =
        !query ||
        [post.name, post.handle, post.caption, ...post.tags]
          .join(" ")
          .toLowerCase()
          .includes(query);
      return matchesSearch;
    });
  }, [posts, search]);

  const selectedPostTags = useMemo(
    () => normalizePostTags(tags.split(",")),
    [tags],
  );

  const filteredExploreArtists = useMemo(() => {
    const query = search.trim().replace(/^#+/, "").toLowerCase();
    return artists.filter((artist) => {
      const matchesSearch =
        !query ||
        [
          artist.name,
          artist.handle,
          artist.role,
          artist.headline,
          artist.bio,
          artist.location,
          ...(artist.skills ?? []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);
      return (
        matchesSearch &&
        (!availableArtistsOnly || artist.availableForWork)
      );
    });
  }, [artists, availableArtistsOnly, search]);

  const unreadConversations = useMemo(
    () => conversations.filter((conversation) => conversation.unread),
    [conversations],
  );
  const unreadConversationCount = unreadConversations.length;
  const unreadNotificationCount = unreadConversationCount + unreadActivityCount;

  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs.filter((job) =>
      [job.title, job.client, job.type, ...job.skills]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [jobs, search]);

  function showToast(message: string, error = false) {
    setToast({ message, error });
  }

  function togglePostTag(tag: string) {
    const selected = normalizePostTags(tags.split(","));
    if (selected.includes(tag)) {
      setTags(selected.filter((item) => item !== tag).join(", "));
      return;
    }
    if (selected.length >= 8) {
      showToast("Choose up to 8 tags for a post.", true);
      return;
    }
    setTags([...selected, tag].join(", "));
  }

  function chooseArtwork(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      showToast("Choose a JPG, PNG, WebP, or AVIF image.", true);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast("Artwork images must be 15 MB or smaller.", true);
      return;
    }
    setUploadFile(file);
    setUploadPreview(URL.createObjectURL(file));
  }

  function chooseProfileAvatar(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      showToast("Choose a JPG, PNG, WebP, or AVIF profile image.", true);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast("Profile images must be 5 MB or smaller.", true);
      return;
    }
    setProfileAvatarFile(file);
    setProfileAvatarPreview(URL.createObjectURL(file));
  }

  function clearArtwork() {
    setUploadFile(null);
    setUploadPreview("");
  }

  function openPostComposer() {
    setEditingPost(null);
    setCaption("");
    setTags("");
    setVideoLink("");
    clearArtwork();
    setComposerOpen(true);
  }

  function openPostEditor(post: Post) {
    setEditingPost(post);
    setCaption(post.caption);
    setTags(post.tags.join(", "));
    setVideoLink("");
    clearArtwork();
    setPostActionsFor(null);
    setComposerOpen(true);
  }

  function closePostComposer() {
    setComposerOpen(false);
    setEditingPost(null);
    setCaption("");
    setTags("");
    setVideoLink("");
    clearArtwork();
  }

  function toggleFeedSort() {
    setFeedTab((current) => (current === "Latest" ? "For you" : "Latest"));
  }

  function navigate(nextSection: Section) {
    setNotificationsOpen(false);
    if (nextSection === "moderation") {
      setModerationLoading(true);
      setModerationError("");
    }
    setSection(nextSection);
    setSearch("");
    setMessagesLoading(Boolean(profile && status.database && nextSection === "messages"));
    setOwnPostsLoading(
      Boolean(
        profile &&
          status.database &&
          (nextSection === "profile" || nextSection === "market"),
      ),
    );
  }

  function closeArtworkPreview() {
    setArtworkPreview(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("artwork")) {
      url.searchParams.delete("artwork");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }

  function closeArtistProfile() {
    selectedArtistRequestIdRef.current += 1;
    setSelectedArtist(null);
    setSelectedArtistPosts([]);
    setSelectedArtistLoading(false);
  }

  function updatePostViews(postId: string, update: (post: Post) => Post) {
    setPosts((current) =>
      current.map((post) => (post.id === postId ? update(post) : post)),
    );
    setOwnPosts((current) =>
      current.map((post) => (post.id === postId ? update(post) : post)),
    );
    setSelectedArtistPosts((current) =>
      current.map((post) => (post.id === postId ? update(post) : post)),
    );
    setArtworkPreview((current) =>
      current?.id === postId ? update(current) : current,
    );
  }

  async function handleLike(post: Post) {
    if (!profile) {
      showToast("Sign in to like artwork.", true);
      return;
    }
    try {
      const response = await fetch(`/api/posts/${post.id}/like`, {
        method: "POST",
      });
      const result = (await response.json()) as {
        liked?: boolean;
        error?: string;
      };
      if (!response.ok || typeof result.liked !== "boolean") {
        throw new Error(result.error ?? "Could not update your reaction.");
      }
      updatePostViews(post.id, (item) => ({
        ...item,
        liked: result.liked,
        likes:
          item.likes +
          (result.liked === item.liked ? 0 : result.liked ? 1 : -1),
      }));
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not update your reaction.",
        true,
      );
    }
  }

  function getArtworkLink(post: Post) {
    const url = new URL("/", window.location.origin);
    url.searchParams.set("artwork", post.id);
    return url.toString();
  }

  async function openSharedArtwork(postId: string) {
    try {
      const response = await fetch(
        `/api/posts?postId=${encodeURIComponent(postId)}`,
        { cache: "no-store" },
      );
      const result = (await response.json()) as Post | { error?: string };
      if (!response.ok || !("id" in result)) {
        throw new Error(
          "error" in result ? result.error ?? "Could not open this artwork." : "Could not open this artwork.",
        );
      }
      setArtworkPreview(result);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not open this artwork.",
        true,
      );
    }
  }

  async function copyArtworkLink(post: Post) {
    try {
      await navigator.clipboard.writeText(getArtworkLink(post));
      showToast("Artwork link copied.");
    } catch {
      showToast("Could not copy the artwork link. Check clipboard permissions.", true);
    }
  }

  async function shareArtwork(post: Post) {
    const url = getArtworkLink(post);
    if (!navigator.share) {
      await copyArtworkLink(post);
      return;
    }
    try {
      await navigator.share({
        title: `Artwork by ${post.name} on Atelier`,
        text: post.caption || "Take a look at this artwork on Atelier.",
        url,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      showToast(
        error instanceof Error ? error.message : "Could not share this artwork.",
        true,
      );
    }
  }

  function openConversation(artist: Artist, sharedPost: Post | null = null) {
    if (!profile) {
      showToast("Sign in to message artists.", true);
      return;
    }
    if (sharedPost) closeArtworkPreview();
    const existing = conversations.find(
      (conversation) => conversation.artistId === artist.id,
    );
    shouldAutoScrollMessagesRef.current = true;
    setActiveConversation(
      existing ?? {
        id: null,
        artistId: artist.id,
        name: artist.name,
        handle: artist.handle,
        avatar: artist.avatar,
        lastMessage: "",
        updatedAt: new Date().toISOString(),
        unread: false,
      },
    );
    setDirectMessages([]);
    setDirectMessageText("");
    setMessagesLoading(true);
    setPendingSharedPost(sharedPost);
    setSharePostFor(null);
    closeArtistProfile();
    setSection("messages");
    setSearch("");
  }

  function openInboxConversation(conversation: Conversation) {
    setNotificationsOpen(false);
    if (section === "messages" && activeConversation?.id === conversation.id) return;
    shouldAutoScrollMessagesRef.current = true;
    setActiveConversation(conversation);
    setConversations((current) =>
      current.map((item) =>
        item.id === conversation.id ? { ...item, unread: false } : item,
      ),
    );
    setDirectMessages([]);
    setDirectMessageText("");
    setPendingSharedPost(null);
    navigate("messages");
  }

  function returnToInbox() {
    shouldAutoScrollMessagesRef.current = true;
    setActiveConversation(null);
    setDirectMessages([]);
    setDirectMessageText("");
    setPendingSharedPost(null);
    setMessagesLoading(false);
  }

  async function openActivityNotification(notification: ActivityNotification) {
    setNotificationsOpen(false);
    if (!notification.read) {
      setActivityNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, read: true } : item,
        ),
      );
      try {
        const response = await fetch(
          `/api/notifications/${encodeURIComponent(notification.id)}`,
          { method: "PATCH" },
        );
        const result = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(result.error ?? "Could not update this notification.");
        }
      } catch (error) {
        setActivityNotifications((current) =>
          current.map((item) =>
            item.id === notification.id ? { ...item, read: false } : item,
          ),
        );
        showToast(
          error instanceof Error ? error.message : "Could not update this notification.",
          true,
        );
      }
    }

    if ((notification.type === "like" || notification.type === "comment") && notification.postId) {
      await openSharedArtwork(notification.postId);
      return;
    }
    if (notification.type === "follow" && notification.actorArtistId) {
      void openArtistProfile({
        id: notification.actorArtistId,
        name: notification.actorName,
        handle: notification.actorHandle,
        avatar: notification.actorAvatar,
        role: "Artist",
      });
      return;
    }
    if (notification.type === "job_application" && notification.jobId) {
      navigate("jobs");
      const job = jobs.find((item) => item.id === notification.jobId) ?? {
        id: notification.jobId,
        userId: profile?.id ?? "",
        title: notification.message.replace(/^applied to your job: /, ""),
        client: "",
        budget: "",
        type: "Freelance",
        posted: "",
        skills: [],
        isOwn: true,
      };
      void openApplications(job);
    }
  }

  async function sendDirectMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || !activeConversation) return;
    const text = directMessageText.trim();
    if (!text && !pendingSharedPost) {
      showToast("Write a message before sending.", true);
      return;
    }
    setMessageSending(true);
    setUnreadActivityCount((count) => Math.max(0, count - 1));
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(activeConversation.id
            ? { threadId: activeConversation.id }
            : { recipientId: activeConversation.artistId }),
          text: text || "Shared an artwork with you.",
          ...(pendingSharedPost ? { sharedPostId: pendingSharedPost.id } : {}),
        }),
      });
      const result = (await response.json()) as
        | { threadId: string; message: DirectMessage }
        | { error?: string };
      if (!response.ok || !("threadId" in result)) {
        throw new Error(
          "error" in result ? result.error ?? "Could not send this message." : "Could not send this message.",
        );
      }

      const updatedConversation: Conversation = {
        ...activeConversation,
        id: result.threadId,
        lastMessage: result.message.text,
        updatedAt: result.message.createdAt,
        unread: false,
      };
      shouldAutoScrollMessagesRef.current = true;
      setActiveConversation(updatedConversation);
      setConversations((current) => [
        updatedConversation,
        ...current.filter((conversation) => conversation.id !== result.threadId),
      ]);
      setDirectMessages((current) => [...current, result.message]);
      setDirectMessageText("");
      setPendingSharedPost(null);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not send this message.",
        true,
      );
    } finally {
      setMessageSending(false);
    }
  }

  async function handleSave(post: Post) {
    if (!profile) {
      showToast("Sign in to save artwork.", true);
      return;
    }
    try {
      const response = await fetch(`/api/posts/${post.id}/save`, {
        method: "POST",
      });
      const result = (await response.json()) as {
        saved?: boolean;
        error?: string;
      };
      if (!response.ok || typeof result.saved !== "boolean") {
        throw new Error(result.error ?? "Could not update your saved collection.");
      }
      updatePostViews(post.id, (item) => ({ ...item, saved: result.saved }));
      showToast(result.saved ? "Saved to your collection." : "Removed from saved work.");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not update your saved work.",
        true,
      );
    }
  }

  async function deletePost(post: Post) {
    if (!window.confirm("Delete this artwork? Its comments and saved copies will also be removed.")) {
      return;
    }
    try {
      const response = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
      const result = (await response.json()) as { deleted?: boolean; error?: string };
      if (!response.ok || !result.deleted) {
        throw new Error(result.error ?? "Could not delete this artwork.");
      }
      setPosts((current) => current.filter((item) => item.id !== post.id));
      setOwnPosts((current) => current.filter((item) => item.id !== post.id));
      setSelectedArtistPosts((current) =>
        current.filter((item) => item.id !== post.id),
      );
      setMarketListings((current) =>
        current.filter((item) => item.postId !== post.id),
      );
      if (artworkPreview?.id === post.id) closeArtworkPreview();
      if (commentsFor?.id === post.id) {
        setCommentsFor(null);
        setComments([]);
      }
      setPostActionsFor(null);
      showToast("Your artwork has been deleted.");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not delete this artwork.",
        true,
      );
    }
  }

  async function submitPostReport() {
    if (!reportingPost) return;
    try {
      const response = await fetch(`/api/posts/${reportingPost.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reportReason }),
      });
      const result = (await response.json()) as { reported?: boolean; error?: string };
      if (!response.ok || !result.reported) {
        throw new Error(result.error ?? "Could not submit this report.");
      }
      setReportingPost(null);
      setPostActionsFor(null);
      showToast("Thank you. Your report has been recorded.");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not submit this report.",
        true,
      );
    }
  }

  async function closeJobListing(job: Job) {
    if (!window.confirm(`Close the listing for “${job.title}”?`)) return;
    try {
      const response = await fetch(`/api/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "closed" }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Could not close this job.");
      }
      setJobs((current) => current.filter((item) => item.id !== job.id));
      showToast("Job listing closed.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not close this job.", true);
    }
  }

  async function toggleFollow(artist: Artist) {
    if (!profile) {
      showToast("Sign in to follow artists.", true);
      return;
    }
    try {
      const response = await fetch(`/api/artists/${artist.id}/follow`, {
        method: "POST",
      });
      const result = (await response.json()) as {
        following?: boolean;
        error?: string;
      };
      if (!response.ok || typeof result.following !== "boolean") {
        throw new Error(result.error ?? "Could not update your following list.");
      }
      setArtists((current) =>
        current.map((item) =>
          item.id === artist.id
            ? {
                ...item,
                following: result.following,
                followerCount:
                  (item.followerCount ?? 0) +
                  (result.following ? 1 : -1),
              }
            : item,
        ),
      );
      setSelectedArtist((current) =>
        current?.id === artist.id
          ? {
              ...current,
              following: result.following,
              followerCount:
                (current.followerCount ?? 0) + (result.following ? 1 : -1),
            }
          : current,
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not follow this artist.",
        true,
      );
    }
  }

  async function toggleBlock(artist: Artist) {
    if (!profile) {
      showToast("Sign in to block artists.", true);
      return;
    }
    const unblock = Boolean(artist.blockedByMe);
    if (
      !unblock &&
      !window.confirm(
        `Block ${artist.name}? Their profile and posts will be hidden from you, and neither of you can send messages.`,
      )
    ) {
      return;
    }
    try {
      const response = await fetch(`/api/artists/${artist.id}/block`, {
        method: unblock ? "DELETE" : "POST",
      });
      const result = (await response.json()) as {
        blocked?: boolean;
        error?: string;
      };
      if (!response.ok || result.blocked === undefined) {
        throw new Error(result.error ?? "Could not update your block list.");
      }

      setBlockedArtists((current) =>
        result.blocked
          ? [
              ...current.filter((item) => item.id !== artist.id),
              {
                id: artist.id,
                name: artist.name,
                handle: artist.handle,
                avatar: artist.avatar,
                role: artist.role,
                blockedByMe: true,
              },
            ]
          : current.filter((item) => item.id !== artist.id),
      );
      if (result.blocked) {
        const isCurrentConversation =
          activeConversation?.artistId === artist.id;
        setPosts((current) =>
          current.filter((post) => post.artistId !== artist.id),
        );
        setOwnPosts((current) =>
          current.filter((post) => post.artistId !== artist.id),
        );
        setSelectedArtistPosts([]);
        setArtists((current) => current.filter((item) => item.id !== artist.id));
        setConversations((current) =>
          current.filter((item) => item.artistId !== artist.id),
        );
        if (isCurrentConversation) {
          setActiveConversation(null);
          setDirectMessages([]);
        }
        closeArtistProfile();
        showToast("Artist blocked. Their profile, posts, and messages are hidden.");
      } else {
        if (selectedArtist?.id === artist.id) {
          void openArtistProfile({ ...artist, blockedByMe: false });
        }
        showToast("Artist unblocked.");
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not update your block list.",
        true,
      );
    }
  }

  async function resolveModerationReport(
    report: ModerationReport,
    action: "dismiss" | "remove",
  ) {
    const confirmation =
      action === "remove"
        ? `Remove ${report.artist}'s artwork and related content?`
        : "Dismiss this report without removing the artwork?";
    if (!window.confirm(confirmation)) return;
    try {
      const response = await fetch(`/api/admin/reports/${encodeURIComponent(report.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = (await response.json()) as { status?: string; error?: string };
      if (!response.ok || !result.status) {
        throw new Error(result.error ?? "Could not resolve this report.");
      }
      setModerationReports((current) =>
        current.filter((item) => item.id !== report.id),
      );
      if (action === "remove") {
        setPosts((current) => current.filter((post) => post.id !== report.postId));
        setOwnPosts((current) =>
          current.filter((post) => post.id !== report.postId),
        );
        setSelectedArtistPosts((current) =>
          current.filter((post) => post.id !== report.postId),
        );
        setMarketListings((current) =>
          current.filter((listing) => listing.postId !== report.postId),
        );
      }
      showToast(action === "remove" ? "Artwork removed." : "Report dismissed.");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not resolve this report.",
        true,
      );
    }
  }

  function renderModeration() {
    if (!profile?.isAdmin) {
      return (
        <section className="section-page">
          <div className="empty-state">
            <ShieldAlert size={25} />
            <h1 className="serif">Moderator access required</h1>
            <p>This area is only available to configured moderators.</p>
          </div>
        </section>
      );
    }
    return (
      <section className="section-page">
        <div className="section-intro">
          <div className="eyebrow">Community safety</div>
          <h1 className="serif">Report queue</h1>
          <p>Review reports, dismiss them, or remove content that violates the guidelines.</p>
        </div>
        {moderationError ? (
          <div className="setup-banner" role="alert">
            <ShieldAlert size={17} />
            <div><strong>Could not load reports.</strong><span>{moderationError}</span></div>
          </div>
        ) : moderationLoading ? (
          <div className="empty-state" role="status"><p>Loading reports…</p></div>
        ) : moderationReports.length ? (
          <div className="moderation-report-list">
            {moderationReports.map((report) => (
              <article className="moderation-report" key={report.id}>
                {report.image && (
                  <Image
                    className="moderation-report-image"
                    src={getDeliveryImageUrl(report.image)}
                    alt={`Reported artwork by ${report.artist}`}
                    width={240}
                    height={180}
                    unoptimized
                  />
                )}
                <div className="moderation-report-content">
                  <div className="eyebrow">
                    {report.reason.replace(/_/g, " ")} · reported by {report.reporter}
                  </div>
                  <h2>{report.artist} <span>{report.artistHandle}</span></h2>
                  <p>{report.postAvailable ? report.caption || "No caption." : "The reported artwork is no longer available."}</p>
                  <small>
                    {new Date(report.createdAt).toLocaleString()}
                  </small>
                  <div className="modal-actions">
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => void resolveModerationReport(report, "dismiss")}
                    >
                      Dismiss report
                    </button>
                    {report.postAvailable && (
                      <button
                        className="primary-button"
                        type="button"
                        onClick={() => void resolveModerationReport(report, "remove")}
                      >
                        Remove artwork
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <ShieldAlert size={25} />
            <h2 className="serif">No open reports</h2>
            <p>New community reports will appear here.</p>
          </div>
        )}
      </section>
    );
  }

  async function uploadImage(
    file: File,
    purpose: "artwork" | "profile",
  ): Promise<string> {
    const signatureResponse = await fetch("/api/cloudinary/signature", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose }),
    });
    const signature = (await signatureResponse.json()) as {
      error?: string;
      cloudName?: string;
      apiKey?: string;
      timestamp?: number;
      signature?: string;
      folder?: string;
      uploadPreset?: string;
    };
    if (!signatureResponse.ok) {
      throw new Error(signature.error ?? "Could not prepare the artwork upload.");
    }
    if (
      !signature.cloudName ||
      !signature.apiKey ||
      !signature.timestamp ||
      !signature.signature ||
      !signature.uploadPreset
    ) {
      throw new Error("Cloudinary returned incomplete upload settings.");
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", signature.apiKey);
    formData.append("timestamp", String(signature.timestamp));
    formData.append("signature", signature.signature);
    formData.append("upload_preset", signature.uploadPreset);
    if (signature.folder) formData.append("folder", signature.folder);

    const uploadResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`,
      { method: "POST", body: formData },
    );
    const uploaded = (await uploadResponse.json()) as {
      secure_url?: string;
      error?: { message?: string };
    };
    if (!uploadResponse.ok || !uploaded.secure_url) {
      throw new Error(uploaded.error?.message ?? "Image upload failed.");
    }
    return uploaded.secure_url;
  }

  async function submitPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) {
      showToast("Sign in before publishing. Your work must be attached to an artist profile.", true);
      return;
    }
    if (!editingPost && !caption.trim() && !uploadFile && !videoLink.trim()) {
      showToast("Add artwork, a video link, or a caption before posting.", true);
      return;
    }
    setBusy(true);
    try {
      let imageUrl = "";
      if (uploadFile && !status.cloudinary) {
        throw new Error(
          "Add Cloudinary credentials and a signed upload preset before uploading artwork.",
        );
      }
      if (uploadFile) {
        imageUrl = await uploadImage(uploadFile, "artwork");
      }
      const postTags = normalizePostTags(tags.split(","));

      const response = await fetch(
        editingPost ? `/api/posts/${editingPost.id}` : "/api/posts",
        {
        method: editingPost ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingPost
            ? { caption: caption.trim(), tags: postTags }
            : {
                caption: caption.trim(),
                imageUrl,
                mediaUrl: videoLink.trim(),
                tags: postTags,
              },
        ),
      });
      const result = (await response.json()) as
        | Post
        | { caption: string; tags: string[]; error?: string }
        | { error?: string };
      if (!response.ok) {
        throw new Error(
          "error" in result
            ? result.error ?? "Could not publish your post."
            : "Could not publish your post.",
        );
      }
      if (editingPost) {
        if (!("caption" in result) || !Array.isArray(result.tags)) {
          throw new Error("The updated artwork response was incomplete.");
        }
        const updatedPost = {
          ...editingPost,
          caption: result.caption,
          tags: result.tags,
        };
        updatePostViews(editingPost.id, () => updatedPost);
        showToast("Your artwork has been updated.");
      } else {
        if (!("id" in result)) {
          throw new Error("The published artwork response was incomplete.");
        }
        setPosts((current) => [result, ...current]);
        setOwnPosts((current) => [result, ...current]);
        showToast("Your artwork is published.");
      }
      closePostComposer();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not publish your post.",
        true,
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) {
      showToast("Sign in before posting a job.", true);
      return;
    }
    const formData = new FormData(event.currentTarget);
    const jobInput = {
      title: String(formData.get("title") ?? "").trim(),
      client: String(formData.get("client") ?? "").trim(),
      budget: String(formData.get("budget") ?? "").trim(),
      type: String(formData.get("type") ?? "Freelance"),
      skills: String(formData.get("skills") ?? "")
        .split(",")
        .map((skill) => skill.trim())
        .filter(Boolean)
        .slice(0, 6),
      description: String(formData.get("description") ?? "").trim(),
    };
    if (!jobInput.title || !jobInput.client || !jobInput.budget) {
      showToast("Add a project title, client, and budget.", true);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(jobInput),
      });
      const result = (await response.json()) as Job | { error?: string };
      if (!response.ok) {
        throw new Error(
          "error" in result ? result.error ?? "Could not post this job." : "Could not post this job.",
        );
      }
      setJobs((current) => [result as Job, ...current]);
      showToast("Your opportunity is published.");
      setJobFormOpen(false);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not post this job.",
        true,
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitMarketListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) {
      showToast("Sign in to list your artwork.", true);
      return;
    }
    const formData = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch("/api/market", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: String(formData.get("postId") ?? ""),
          title: String(formData.get("title") ?? "").trim(),
          price: String(formData.get("price") ?? "").trim(),
          kind: String(formData.get("kind") ?? ""),
          description: String(formData.get("description") ?? "").trim(),
        }),
      });
      const result = (await response.json()) as MarketListing | { error?: string };
      if (!response.ok || !("id" in result)) {
        throw new Error(
          "error" in result ? result.error ?? "Could not publish this listing." : "Could not publish this listing.",
        );
      }
      setMarketListings((current) => [
        result,
        ...current.filter((listing) => listing.postId !== result.postId),
      ]);
      setMarketListingOpen(false);
      showToast("Your artwork is now listed in the market.");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not publish this listing.",
        true,
      );
    } finally {
      setBusy(false);
    }
  }

  async function closeMarketListing(listing: MarketListing) {
    if (!window.confirm(`Close the market listing “${listing.title}”?`)) return;
    try {
      const response = await fetch(`/api/market/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "closed" }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Could not close this listing.");
      }
      setMarketListings((current) =>
        current.filter((item) => item.id !== listing.id),
      );
      showToast("Market listing closed.");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not close this listing.",
        true,
      );
    }
  }

  function postFromListing(listing: MarketListing): Post {
    return {
      id: listing.postId,
      userId: "",
      name: listing.seller.name,
      handle: listing.seller.handle,
      avatar: listing.seller.avatar,
      role: "Artist",
      time: "Listed in the art market",
      caption: listing.artworkCaption,
      image: listing.image,
      tags: [],
      likes: 0,
      comments: 0,
      shape: "square",
    };
  }

  async function applyForJob(job: Job) {
    if (!profile) {
      showToast("Sign in to apply for artist opportunities.", true);
      return;
    }
    try {
      const response = await fetch(`/api/jobs/${job.id}/apply`, { method: "POST" });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        showToast(result.error ?? "Could not apply for this job.", true);
        return;
      }
      setJobs((current) =>
        current.map((item) =>
          item.id === job.id ? { ...item, applied: true } : item,
        ),
      );
      showToast(result.message ?? "Application sent.");
    } catch {
      showToast("Could not send your application. Check your connection.", true);
    }
  }

  async function openComments(post: Post) {
    setCommentsFor(post);
    setComments([]);
    try {
      const response = await fetch(`/api/posts/${post.id}/comments`, {
        cache: "no-store",
      });
      const result = (await response.json()) as Comment[] | { error?: string };
      if (!response.ok || !Array.isArray(result)) {
        throw new Error(
          !Array.isArray(result) ? result.error ?? "Could not load comments." : "Could not load comments.",
        );
      }
      setComments(result);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not load comments.", true);
    }
  }

  async function openArtistProfile(artist: Artist) {
    const requestId = ++selectedArtistRequestIdRef.current;
    setSelectedArtist(artist);
    setSelectedArtistPosts([]);
    setSelectedArtistLoading(true);
    try {
      const response = await fetch(`/api/artists/${artist.id}`, {
        cache: "no-store",
      });
      const result = (await response.json()) as
        | { profile: Artist; posts: Post[] }
        | { error?: string };
      if (!response.ok || !("profile" in result)) {
        throw new Error(
          "error" in result ? result.error ?? "Could not load artist." : "Could not load artist.",
        );
      }
      if (requestId !== selectedArtistRequestIdRef.current) return;
      setSelectedArtist(result.profile);
      setSelectedArtistPosts(result.posts);
    } catch (error) {
      if (requestId !== selectedArtistRequestIdRef.current) return;
      closeArtistProfile();
      showToast(error instanceof Error ? error.message : "Could not load artist.", true);
    } finally {
      if (requestId === selectedArtistRequestIdRef.current) {
        setSelectedArtistLoading(false);
      }
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!commentsFor || !commentText.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/posts/${commentsFor.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: commentText.trim() }),
      });
      const result = (await response.json()) as Comment | { error?: string };
      if (!response.ok) {
        throw new Error(
          "error" in result ? result.error ?? "Could not add comment." : "Could not add comment.",
        );
      }
      setComments((current) => [result as Comment, ...current]);
      updatePostViews(commentsFor.id, (post) => ({
        ...post,
        comments: post.comments + 1,
      }));
      setCommentText("");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not add comment.", true);
    } finally {
      setBusy(false);
    }
  }

  async function openApplications(job: Job) {
    setApplicationsFor(job);
    setApplications([]);
    try {
      const response = await fetch(`/api/jobs/${job.id}/applications`, {
        cache: "no-store",
      });
      const result = (await response.json()) as Application[] | { error?: string };
      if (!response.ok || !Array.isArray(result)) {
        throw new Error(
          !Array.isArray(result)
            ? result.error ?? "Could not load applications."
            : "Could not load applications.",
        );
      }
      setApplications(result);
    } catch (error) {
      setApplicationsFor(null);
      showToast(error instanceof Error ? error.message : "Could not load applications.", true);
    }
  }

  function openProfileEditor() {
    if (!profile) return;
    setProfileAvatarFile(null);
    setProfileAvatarPreview(profile.avatar || profile.googleAvatar);
    setProfileFormOpen(true);
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const profileUpdate = {
      name: String(formData.get("name") ?? ""),
      handle: String(formData.get("handle") ?? ""),
      headline: String(formData.get("headline") ?? ""),
      pronouns: String(formData.get("pronouns") ?? ""),
      bio: String(formData.get("bio") ?? ""),
      location: String(formData.get("location") ?? ""),
      website: String(formData.get("website") ?? ""),
      skills: String(formData.get("skills") ?? "")
        .split(",")
        .map((skill) => skill.trim())
        .filter(Boolean),
      availableForWork: formData.get("availableForWork") === "on",
    };
    setBusy(true);
    try {
      const avatar = profileAvatarFile
        ? await uploadImage(profileAvatarFile, "profile")
        : profileAvatarPreview || profile?.avatar || "";
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...profileUpdate, avatar }),
      });
      const result = (await response.json()) as Profile | { error?: string };
      if (!response.ok) {
        throw new Error(
          "error" in result ? result.error ?? "Could not update your profile." : "Could not update your profile.",
        );
      }
      const updatedProfile = result as Profile;
      const updatePostIdentity = (post: Post): Post => ({
        ...post,
        name: updatedProfile.name,
        handle: `@${updatedProfile.handle}`,
        avatar: updatedProfile.avatar,
        role: updatedProfile.headline || post.role,
      });
      setProfile(updatedProfile);
      setProfileAvatarFile(null);
      setProfileAvatarPreview(updatedProfile.avatar);
      setPosts((current) => current.map(updatePostIdentity));
      setOwnPosts((current) => current.map(updatePostIdentity));
      setSelectedArtistPosts((current) => current.map(updatePostIdentity));
      setSelectedArtist((current) =>
        current?.id === updatedProfile.id
          ? {
              ...current,
              name: updatedProfile.name,
              handle: `@${updatedProfile.handle}`,
              avatar: updatedProfile.avatar,
              headline: updatedProfile.headline,
              pronouns: updatedProfile.pronouns,
              bio: updatedProfile.bio,
              location: updatedProfile.location,
              website: updatedProfile.website,
              skills: updatedProfile.skills,
            }
          : current,
      );
      setConversations((current) =>
        current.map((conversation) =>
          conversation.artistId === updatedProfile.id
            ? {
                ...conversation,
                name: updatedProfile.name,
                handle: `@${updatedProfile.handle}`,
                avatar: updatedProfile.avatar,
              }
            : conversation,
        ),
      );
      setDirectMessages((current) =>
        current.map((message) =>
          message.senderId === profile?.id
            ? {
                ...message,
                senderName: updatedProfile.name,
                senderHandle: `@${updatedProfile.handle}`,
                senderImage: updatedProfile.avatar,
              }
            : message,
        ),
      );
      setProfileFormOpen(false);
      showToast("Your artist profile is updated.");
      const artistsResponse = await fetch("/api/artists", { cache: "no-store" });
      if (artistsResponse.ok) setArtists((await artistsResponse.json()) as Artist[]);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update your profile.", true);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      const csrf = (await csrfResponse.json()) as { csrfToken?: string };
      if (!csrfResponse.ok || !csrf.csrfToken) {
        throw new Error("Could not start sign out. Refresh and try again.");
      }
      const response = await fetch("/api/auth/signout", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken: csrf.csrfToken, callbackUrl: "/" }),
      });
      if (!response.ok) throw new Error("Could not sign out.");
      window.location.reload();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not sign out.", true);
    }
  }

  function openPostArtistProfile(post: Post) {
    if (!post.artistId) return;
    void openArtistProfile({
      id: post.artistId,
      name: post.name,
      handle: post.handle,
      role: post.role,
      avatar: post.avatar,
    });
  }

  function renderPost(post: Post, index: number) {
    const dimensions = artworkDimensions[post.id];
    return (
      <article
        className="post-card"
        key={post.id}
        id={`post-${post.id}`}
        style={{ "--delay": `${Math.min(index, 4) * 55}ms` } as React.CSSProperties}
      >
        <div className="post-head">
          {post.artistId ? (
            <button
              className="post-avatar-link"
              type="button"
              aria-label={`View ${post.name}'s profile`}
              onClick={() => openPostArtistProfile(post)}
            >
              <Avatar src={post.avatar || undefined} name={post.name} />
            </button>
          ) : (
            <Avatar src={post.avatar || undefined} name={post.name} />
          )}
          <div className="post-author">
            <strong>
              {post.artistId ? (
                <button
                  className="artist-post-link"
                  type="button"
                  onClick={() => openPostArtistProfile(post)}
                >
                  {post.name}
                </button>
              ) : (
                post.name
              )}
              {post.verified && (
                <span className="verified" aria-label="Verified artist">
                  <Check size={9} strokeWidth={3} />
                </span>
              )}
            </strong>
            <span>
              {post.role} · {post.time}
            </span>
          </div>
          <button
            className="post-more"
            type="button"
            aria-label={`More options for ${post.name}'s post`}
            onClick={() => setPostActionsFor(post)}
          >
            <MoreHorizontal size={19} />
          </button>
        </div>

        {post.image ? (
          <button
            className={`post-art ${post.shape}`}
            type="button"
            onClick={() => setArtworkPreview(post)}
            aria-label={`View ${post.name}'s artwork full size`}
          >
            <Image
              src={getDeliveryImageUrl(post.image)}
              alt={`${post.name}'s artwork`}
              width={dimensions?.width ?? 1400}
              height={dimensions?.height ?? 1100}
              unoptimized
              priority={index === 0}
              onLoad={(event) =>
                rememberArtworkDimensions(post.id, event.currentTarget)
              }
            />
            <span className="artwork-view-hint" aria-hidden="true">
              <Maximize2 size={13} />
              <span>View full size</span>
            </span>
          </button>
        ) : post.mediaUrl ? (
          <a
            className="video-link-card"
            href={post.mediaUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Open the artist's external video"
          >
            <span className="brand-mark">
              <ArrowUpRight size={20} />
            </span>
            <span>{post.mediaUrl}</span>
          </a>
        ) : null}

        <div className="post-body">
          <div className="post-actions">
            <button
              className={`action-button ${post.liked ? "liked" : ""}`}
              type="button"
              onClick={() => void handleLike(post)}
              aria-label={post.liked ? "Unlike artwork" : "Like artwork"}
            >
              <Heart size={17} fill={post.liked ? "currentColor" : "none"} />
              {post.likes}
            </button>
            <button
              className="action-button"
              type="button"
              onClick={() => void openComments(post)}
              aria-label={`${post.comments} comments`}
            >
              <MessageCircle size={17} />
              {post.comments}
            </button>
            <button
              className="action-button"
              type="button"
              onClick={() => setSharePostFor(post)}
              aria-label={`Share ${post.name}'s artwork`}
            >
              <Send size={16} />
            </button>
            <button
              className={`action-button save-action ${post.saved ? "saved" : ""}`}
              type="button"
              onClick={() => void handleSave(post)}
              aria-label={post.saved ? "Unsave artwork" : "Save artwork"}
            >
              <Bookmark size={17} fill={post.saved ? "currentColor" : "none"} />
            </button>
          </div>
          <p className="post-caption">
            <strong>{post.handle}</strong>
            {post.caption}
          </p>
          {!!post.tags.length && (
            <div className="post-tags">
              {post.tags.map((tag) => (
                <button
                  type="button"
                  className="tag"
                  key={tag}
                  onClick={() => setSearch(tag)}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
          <button
            className="comment-link"
            type="button"
            onClick={() => void openComments(post)}
          >
            View all {post.comments} comments
          </button>
        </div>
      </article>
    );
  }

  function renderHome() {
    return (
      <>
        <div className="welcome-row">
          <div>
            <div className="eyebrow">A little inspiration for today</div>
            <h1 className="serif">
              {profile
                ? `${profile.isNewUser ? "Welcome" : "Welcome back"}, ${profile.name.split(" ")[0]}.`
                : "A space for artists."}
            </h1>
            <p>
              Your creative corner is ready. <span>✦</span> What will you make?
            </p>
          </div>
          <span className={`mode-label ${profile ? "live" : ""}`}>
            <i />
            {!statusLoaded
              ? "Connecting"
              : profile
                ? "Your account"
                : status.database
                  ? "Sign in to begin"
                : status.databaseConfigured
                  ? "Database offline"
                  : "Setup needed"}
          </span>
        </div>

        <div className="feed-heading">
          <div className="feed-tabs" role="tablist" aria-label="Choose your feed">
            {(["For you", "Following", "Latest", "Saved"] as FeedTab[]).map((tab) => (
              <button
                className={`feed-tab ${feedTab === tab ? "active" : ""}`}
                key={tab}
                onClick={() => {
                  if ((tab === "Following" || tab === "Saved") && !profile) {
                    showToast(`Sign in to view your ${tab.toLowerCase()} feed.`, true);
                    return;
                  }
                  setFeedTab(tab);
                }}
                role="tab"
                aria-selected={feedTab === tab}
                type="button"
              >
                {tab}
              </button>
            ))}
          </div>
          <button
            className="feed-sort"
            type="button"
            onClick={toggleFeedSort}
            aria-label={`Switch feed sort from ${feedTab === "Latest" ? "latest" : "for you"}`}
          >
            <ArrowDownWideNarrow size={14} /> {feedTab === "Latest" ? "Latest" : "For you"}
          </button>
        </div>

        <div className="feed-list">
          {loading ? (
            <div className="empty-state">
              <Sparkles size={25} />
              <h2 className="serif">Loading the community</h2>
              <p>Connecting to the artwork feed…</p>
            </div>
          ) : filteredPosts.length ? (
            filteredPosts.map(renderPost)
          ) : (
            <div className="empty-state">
              <UsersRound size={25} />
              <h2 className="serif">
                {feedTab === "Saved"
                  ? "No saved artwork yet"
                  : feedTab === "Following"
                    ? "Follow artists to fill your feed"
                    : "The community is just getting started"}
              </h2>
              <p>
                {feedTab === "Saved"
                  ? "Use the bookmark button on artwork to keep it here."
                  : feedTab === "Following"
                    ? "Explore artists and follow the ones whose work you enjoy."
                    : status.database
                      ? "Be the first to publish a piece of art for the community."
                          : status.databaseConfigured
                            ? "MongoDB is configured but not reachable. Check its connection settings and refresh."
                            : "Connect MongoDB and Google sign-in using the setup guide to begin."}
              </p>
              {feedTab !== "Saved" && profile && (
                <button
                  className="primary-button"
                  type="button"
                  style={{ marginTop: 16 }}
                  onClick={openPostComposer}
                >
                  <Plus size={15} /> Share your first artwork
                </button>
              )}
            </div>
          )}
        </div>
      </>
    );
  }

  function renderExplore() {
    return (
      <section className="section-page">
        <div className="section-intro">
          <div className="eyebrow">Find your next inspiration</div>
          <h1 className="serif">Explore the community</h1>
          <p>
            Wander through styles, mediums, and ideas from artists around the
            world.
          </p>
        </div>
        {search.trim() ? (
          <div className="explore-search-summary">
            <span>
              Search results for <strong>{search.trim()}</strong>
            </span>
            <button
              className="explore-search-clear"
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear Explore search"
            >
              <X size={13} />
              Clear
            </button>
          </div>
        ) : (
          <div className="explore-grid">
            {exploreCategories.map((category, index) => (
              <button
                className={`explore-tile explore-tone-${index % 6}`}
                type="button"
                key={category.name}
                onClick={() => {
                  setSearch(category.query);
                  setExploreContent("all");
                }}
              >
                <Shapes size={21} />
                <span>{category.name}</span>
              </button>
            ))}
          </div>
        )}
        <div className="explore-controls">
          <div className="feed-tabs" role="tablist" aria-label="Explore results">
            {(
              [
                ["all", "All"],
                ["artwork", "Artwork"],
                ["artists", "Artists"],
              ] as const
            ).map(([value, label]) => (
              <button
                className={`feed-tab ${exploreContent === value ? "active" : ""}`}
                key={value}
                type="button"
                role="tab"
                aria-selected={exploreContent === value}
                onClick={() => setExploreContent(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="explore-filter-row">
            {exploreContent !== "artists" && (
              <div className="explore-sort">
                <span>Sort artwork</span>
                <button
                  className={exploreSort === "latest" ? "active" : ""}
                  type="button"
                  aria-pressed={exploreSort === "latest"}
                  onClick={() => setExploreSort("latest")}
                >
                  Latest
                </button>
                <button
                  className={exploreSort === "popular" ? "active" : ""}
                  type="button"
                  aria-pressed={exploreSort === "popular"}
                  onClick={() => setExploreSort("popular")}
                >
                  Popular
                </button>
              </div>
            )}
            {exploreContent !== "artwork" && (
              <label className="available-filter">
                <input
                  type="checkbox"
                  checked={availableArtistsOnly}
                  onChange={(event) =>
                    setAvailableArtistsOnly(event.target.checked)
                  }
                />
                Available for work
              </label>
            )}
          </div>
        </div>

        {exploreContent !== "artists" && (
          <section className="explore-results-section" aria-labelledby="explore-artwork-title">
            <div className="feed-heading explore-artists-heading">
              <div className="eyebrow" id="explore-artwork-title">Artwork</div>
              <span className="mode-label">{filteredPosts.length} found</span>
            </div>
            <div className="feed-list">
              {filteredPosts.length ? (
                filteredPosts.map(renderPost)
              ) : (
                <div className="empty-state">
                  <Palette size={25} />
                  <h2 className="serif">No artwork matches yet</h2>
                  <p>Try another phrase or choose a different style above.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {exploreContent !== "artwork" && (
          <>
            <div className="feed-heading explore-artists-heading">
              <div className="eyebrow">Artist profiles</div>
              <span className="mode-label">{filteredExploreArtists.length} found</span>
            </div>
            <div className="artist-directory">
              {filteredExploreArtists.map((artist) => (
            <article className="artist-directory-card" key={artist.id}>
              <button
                className="artist-directory-open"
                type="button"
                onClick={() => void openArtistProfile(artist)}
              >
                <Avatar src={artist.avatar || undefined} name={artist.name} size="large" />
                <span className="artist-directory-copy">
                  <strong>{artist.name}</strong>
                  <span>{artist.handle}{artist.location ? ` · ${artist.location}` : ""}</span>
                  {artist.bio && <span>{artist.bio}</span>}
                </span>
              </button>
              <button
                className={`follow-button ${artist.following ? "following" : ""}`}
                type="button"
                onClick={() => void toggleFollow(artist)}
              >
                {artist.following ? "Following" : "Follow"}
              </button>
              <button
                className="artist-message-button"
                type="button"
                onClick={() => openConversation(artist)}
                aria-label={`Message ${artist.name}`}
                title="Message artist"
              >
                <MessageCircle size={16} />
              </button>
            </article>
          ))}
              {!filteredExploreArtists.length && (
                <div className="empty-state">
                  <UsersRound size={25} />
                  <h2 className="serif">No artists match yet</h2>
                  <p>
                    {availableArtistsOnly
                      ? "Try another search or turn off the availability filter."
                      : "Try a different search, or join the community and be among the first."}
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    );
  }

  function renderJobs() {
    return (
      <section className="section-page">
        <div className="section-intro">
          <div className="eyebrow">Make your next creative move</div>
          <h1 className="serif">Good work, good people.</h1>
          <p>
            Thoughtful opportunities for illustrators, designers, makers, and
            visual artists.
          </p>
        </div>
        <div className="feed-heading">
          <div className="eyebrow">Opportunities for artists</div>
          <button
            className="primary-button"
            type="button"
            onClick={() =>
              profile
                ? setJobFormOpen(true)
                : showToast("Sign in to post an opportunity.", true)
            }
          >
            <Plus size={15} /> Post a job
          </button>
        </div>
        <div className="job-board-list">
          {filteredJobs.length ? (
            filteredJobs.map((job) => (
              <article className="job-board-card" key={job.id}>
                <span className="job-company-mark">
                  <BriefcaseBusiness size={19} />
                </span>
                <div className="job-board-info">
                  <h3>{job.title}</h3>
                  <p>
                    {job.client} · {job.posted}
                  </p>
                  {job.description && (
                    <p className="job-description">{job.description}</p>
                  )}
                  <div className="job-board-meta">
                    <span>{job.type}</span>
                    <span>{job.budget}</span>
                    {job.skills.slice(0, 2).map((skill) => (
                      <span key={skill}>{skill}</span>
                    ))}
                  </div>
                </div>
                {job.isOwn ? (
                  <div className="job-owner-actions">
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => void openApplications(job)}
                    >
                      Applicants ({job.applicationCount ?? 0})
                    </button>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => void closeJobListing(job)}
                    >
                      Close listing
                    </button>
                  </div>
                ) : (
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={job.applied}
                    onClick={() => void applyForJob(job)}
                  >
                    {job.applied ? "Applied" : "Apply"} <ArrowUpRight size={14} />
                  </button>
                )}
              </article>
            ))
          ) : (
            <div className="empty-state">
              <BriefcaseBusiness size={25} />
              <h2 className="serif">No matching jobs yet</h2>
              <p>Try a different search, or be the first to share an opportunity.</p>
            </div>
          )}
        </div>
      </section>
    );
  }

  function renderMarket() {
    const artworkPosts = ownPosts.filter((post) => post.image);
    return (
      <section className="section-page">
        <div className="section-intro">
          <div className="eyebrow">A space for artist-led goods</div>
          <h1 className="serif">The art market</h1>
          <p>Discover originals, prints, commissions, downloads, and licensing directly from artists.</p>
        </div>
        <div className="market-toolbar">
          <p>Contact the artist to discuss details and arrange a purchase.</p>
          <button
            className="primary-button"
            type="button"
            onClick={() => {
              if (!profile) {
                showToast("Sign in to list your artwork.", true);
              } else if (ownPostsLoading) {
                showToast("Loading your portfolio artwork. Try again in a moment.");
              } else if (!artworkPosts.length) {
                setSection("home");
                openPostComposer();
                showToast("Publish an artwork image first, then you can list it here.");
              } else {
                setMarketListingOpen(true);
              }
            }}
          >
            <Plus size={15} /> {ownPostsLoading ? "Loading portfolio…" : "List your artwork"}
          </button>
        </div>
        <p className="market-checkout-note">
          Atelier does not process payments yet. Listings help buyers contact artists directly.
        </p>
        {marketLoading ? (
          <div className="empty-state"><p>Loading available artwork…</p></div>
        ) : marketListings.length ? (
          <div className="market-listing-grid">
            {marketListings.map((listing) => (
              <article className="market-listing-card" key={listing.id}>
                <button
                  className="market-listing-art"
                  type="button"
                  onClick={() => setArtworkPreview(postFromListing(listing))}
                  aria-label={`View ${listing.title} artwork`}
                >
                  <Image
                    src={getDeliveryImageUrl(listing.image)}
                    alt={listing.title}
                    fill
                    unoptimized
                    sizes="(max-width: 760px) 90vw, 360px"
                  />
                </button>
                <div className="market-listing-copy">
                  <div className="market-listing-topline">
                    <span className="tag">{listing.kind}</span>
                    <strong>{listing.price}</strong>
                  </div>
                  <h2>{listing.title}</h2>
                  {listing.description && <p>{listing.description}</p>}
                  <button
                    className="market-seller"
                    type="button"
                    onClick={() =>
                      openConversation({
                        id: listing.seller.id,
                        name: listing.seller.name,
                        handle: listing.seller.handle,
                        avatar: listing.seller.avatar,
                        role: "Artist",
                      })
                    }
                  >
                    <Avatar src={listing.seller.avatar || undefined} name={listing.seller.name} size="small" />
                    <span><strong>{listing.seller.name}</strong><small>{listing.seller.handle}</small></span>
                  </button>
                  <div className="market-listing-actions">
                    {listing.isOwn ? (
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() => void closeMarketListing(listing)}
                      >
                        Close listing
                      </button>
                    ) : (
                      <button
                        className="secondary-button"
                        type="button"
                        onClick={() =>
                          openConversation({
                            id: listing.seller.id,
                            name: listing.seller.name,
                            handle: listing.seller.handle,
                            avatar: listing.seller.avatar,
                            role: "Artist",
                          })
                        }
                      >
                        <MessageCircle size={14} /> Contact artist
                      </button>
                    )}
                    <button
                      className="market-share-button"
                      type="button"
                      onClick={() => setSharePostFor(postFromListing(listing))}
                      aria-label={`Share ${listing.title}`}
                    >
                      <Send size={15} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Palette size={25} />
            <h2 className="serif">No artwork listed yet</h2>
            <p>Search for a style above or list one of your portfolio pieces to start the market.</p>
          </div>
        )}
      </section>
    );
  }

  function renderMessages() {
    if (!profile) {
      return (
        <section className="section-page">
          <div className="section-intro">
            <div className="eyebrow">Good conversations make good work</div>
            <h1 className="serif">Your messages</h1>
            <p>Sign in to message artists and keep project conversations together.</p>
          </div>
          <div className="market-note">
            <MessageCircle size={26} />
            <h2 className="serif">Connect with artists</h2>
            <SignInForm status={status} showToast={showToast} />
          </div>
        </section>
      );
    }

    const visibleConversations = conversations.filter((conversation) =>
      [conversation.name, conversation.handle, conversation.lastMessage]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    );
    return (
      <section
        className={`section-page messages-page ${activeConversation ? "conversation-open" : ""}`}
      >
        <div className="section-intro">
          <div className="eyebrow">Good conversations make good work</div>
          <h1 className="serif">Your messages</h1>
          <p>Message artists, discuss opportunities, and share artwork privately.</p>
        </div>
        <div
          className={`messages-layout ${activeConversation ? "has-active-conversation" : ""}`}
        >
          <aside className="conversation-list" aria-label="Conversations">
            <div className="conversation-list-heading">
              <strong>Inbox</strong>
              <button
                className="text-button"
                type="button"
                onClick={() => navigate("explore")}
              >
                Find artists
              </button>
            </div>
            {messagesLoading && !conversations.length ? (
              <p className="conversation-empty">Loading your inbox…</p>
            ) : visibleConversations.length ? (
              visibleConversations.map((conversation) => (
                <button
                  className={`conversation-row ${activeConversation?.id === conversation.id ? "active" : ""}`}
                  key={conversation.id}
                  type="button"
                  onClick={() => openInboxConversation(conversation)}
                >
                  <Avatar src={conversation.avatar || undefined} name={conversation.name} size="small" />
                  <span className="conversation-row-copy">
                    <strong>{conversation.name}</strong>
                    <small>{conversation.lastMessage || conversation.handle}</small>
                  </span>
                  {conversation.unread && <span className="conversation-unread" aria-label="Unread" />}
                </button>
              ))
            ) : (
              <p className="conversation-empty">
                No conversations yet. Open an artist profile or find someone to start a conversation.
              </p>
            )}
          </aside>

          <div className="message-panel">
            {activeConversation ? (
              <>
                <header className="message-panel-header">
                  <button
                    className="message-back-button"
                    type="button"
                    onClick={returnToInbox}
                    aria-label="Back to inbox"
                  >
                    <ArrowLeft size={16} />
                    <span>Inbox</span>
                  </button>
                  <Avatar src={activeConversation.avatar || undefined} name={activeConversation.name} size="small" />
                  <span className="message-panel-artist-copy">
                    <strong>{activeConversation.name}</strong>
                    <small>{activeConversation.handle}</small>
                  </span>
                  {activeConversation.id && (
                    <span className="message-live-status" aria-label="Messages update automatically">
                      <i aria-hidden="true" />
                      Live
                    </span>
                  )}
                </header>
                <div
                  className="message-thread"
                  aria-live="polite"
                  ref={messageThreadRef}
                  onScroll={(event) => {
                    const thread = event.currentTarget;
                    shouldAutoScrollMessagesRef.current =
                      thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
                  }}
                >
                  {!directMessages.length && !pendingSharedPost && (
                    <p className="conversation-empty">Start the conversation with a thoughtful message.</p>
                  )}
                  {directMessages.map((message) => {
                    const sharedArtwork = message.sharedArtwork;
                    return (
                      <article
                        className={`message-bubble ${message.isOwn ? "own" : ""}`}
                        key={message.id}
                      >
                        {!message.isOwn && <strong>{message.senderName}</strong>}
                        <p>{message.text}</p>
                        {sharedArtwork && (
                          <button
                            className="shared-artwork-link"
                            type="button"
                            aria-label={`Open artwork by ${sharedArtwork.artistName}: ${sharedArtwork.caption || "Shared artwork"}`}
                            onClick={() => void openSharedArtwork(sharedArtwork.id)}
                          >
                            {sharedArtwork.image ? (
                              <span className="shared-artwork-media">
                              <Image
                                src={getDeliveryImageUrl(sharedArtwork.image)}
                                alt={`Artwork by ${sharedArtwork.artistName}`}
                                width={640}
                                height={480}
                                unoptimized
                              />
                              </span>
                            ) : (
                              <span className="shared-artwork-media shared-artwork-media-empty" aria-hidden="true">
                                <ImagePlus size={26} />
                                <span>No image preview</span>
                              </span>
                            )}
                            <span className="shared-artwork-copy">
                              <span className="shared-artwork-artist">
                                <Avatar
                                  src={sharedArtwork.artistAvatar || undefined}
                                  name={sharedArtwork.artistName}
                                  size="small"
                                />
                                <span className="shared-artwork-identity">
                                  <strong>{sharedArtwork.artistName}</strong>
                                  <small>{sharedArtwork.artistHandle}</small>
                                </span>
                              </span>
                              <strong className="shared-artwork-caption">
                                {sharedArtwork.caption || "Shared artwork"}
                              </strong>
                              <span className="shared-artwork-footer">
                                <small>
                                  {sharedArtwork.likes} likes · {sharedArtwork.comments} comments
                                </small>
                                <span>
                                  View artwork <ArrowUpRight size={13} />
                                </span>
                              </span>
                            </span>
                          </button>
                        )}
                        <time dateTime={message.createdAt}>
                          {new Date(message.createdAt).toLocaleTimeString([], {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>
                      </article>
                    );
                  })}
                </div>
                {pendingSharedPost && (
                  <div className="pending-shared-artwork">
                    <span>Artwork will be included with your message.</span>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setPendingSharedPost(null)}
                    >
                      Remove
                    </button>
                  </div>
                )}
                <form className="direct-message-form" onSubmit={sendDirectMessage}>
                  <textarea
                    aria-label="Write a direct message"
                    maxLength={2000}
                    placeholder="Write a message…"
                    value={directMessageText}
                    onChange={(event) => setDirectMessageText(event.target.value)}
                  />
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={messageSending || (!directMessageText.trim() && !pendingSharedPost)}
                  >
                    <Send size={14} /> {messageSending ? "Sending…" : "Send"}
                  </button>
                </form>
              </>
            ) : (
              <div className="conversation-empty message-empty-state">
                <MessageCircle size={26} />
                <strong>Select a conversation</strong>
                <span>Or explore artists to send your first message.</span>
                <button className="secondary-button" type="button" onClick={() => navigate("explore")}>
                  Explore artists
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  function renderOtherSection() {
    if (section === "market") return renderMarket();
    if (section === "messages") return renderMessages();
    if (section === "moderation") return renderModeration();
    if (!profile) {
      return (
        <section className="section-page">
          <div className="section-intro">
            <div className="eyebrow">Your work, your story</div>
            <h1 className="serif">Your portfolio</h1>
            <p>Sign in to create your artist profile and manage your work.</p>
          </div>
          <div className="market-note">
            <UserRound size={26} />
            <h2 className="serif">Your artist space begins with you</h2>
            <p>
              Your profile, artwork, saved pieces, and job activity will appear
              here after you sign in.
            </p>
            <SignInForm status={status} showToast={showToast} />
          </div>
        </section>
      );
    }

    return (
      <section className="section-page">
        <div className="profile-card">
          <button
            className="profile-avatar-button profile-card-avatar"
            type="button"
            aria-label="View your profile photo"
            disabled={!profile.avatar && !profile.googleAvatar}
            onClick={() =>
              setAvatarPreview({
                src: profile.avatar || profile.googleAvatar,
                name: profile.name,
              })
            }
          >
            <Avatar
              src={profile.avatar || profile.googleAvatar || undefined}
              name={profile.name}
              size="large"
            />
          </button>
          <div className="profile-card-copy">
            <div className="eyebrow">Artist portfolio</div>
            <h1 className="serif">{profile.name}</h1>
            <p className="profile-handle">
              @{profile.handle}
              {profile.location ? ` · ${profile.location}` : ""}
            </p>
            {profile.headline && <p className="profile-headline">{profile.headline}</p>}
            {profile.pronouns && <p className="profile-pronouns">{profile.pronouns}</p>}
            {profile.bio && <p className="profile-bio">{profile.bio}</p>}
            <div className="profile-stats">
              <span><strong>{ownPosts.length}</strong> posts</span>
              <span><strong>{profile.followerCount}</strong> followers</span>
              {profile.availableForWork && <span className="availability">Available for work</span>}
            </div>
            {!!profile.skills.length && (
              <div className="post-tags">
                {profile.skills.map((skill) => (
                  <span className="tag" key={skill}>{skill}</span>
                ))}
              </div>
            )}
            {profile.website && (
              <a className="profile-website" href={profile.website} target="_blank" rel="noreferrer">
                {profile.website} <ArrowUpRight size={13} />
              </a>
            )}
          </div>
          <div className="profile-account-actions">
            <button
              className="secondary-button profile-edit"
              type="button"
              onClick={openProfileEditor}
            >
              <Settings2 size={14} /> Edit profile
            </button>
            {profile.isAdmin && (
              <button
                className="secondary-button"
                type="button"
                onClick={() => navigate("moderation")}
              >
                <ShieldAlert size={14} /> Review reports
              </button>
            )}
            <button
              className="secondary-button profile-sign-out"
              type="button"
              onClick={() => void signOut()}
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
        {!!blockedArtists.length && (
          <section className="blocked-artists-panel">
            <div className="feed-heading">
              <div>
                <div className="eyebrow">Your safety settings</div>
                <h2 className="serif">Blocked artists</h2>
              </div>
            </div>
            {blockedArtists.map((artist) => (
              <div className="blocked-artist-row" key={artist.id}>
                <Avatar src={artist.avatar || undefined} name={artist.name} size="small" />
                <div>
                  <strong>{artist.name}</strong>
                  <span>{artist.handle}</span>
                </div>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => void toggleBlock(artist)}
                >
                  Unblock
                </button>
              </div>
            ))}
          </section>
        )}
        <div className="feed-heading">
          <div className="eyebrow">Your published artwork</div>
          <button className="primary-button" type="button" onClick={openPostComposer}>
            <Plus size={15} /> New post
          </button>
        </div>
        <div className="feed-list">
          {ownPosts.length ? (
            ownPosts.map(renderPost)
          ) : (
            <div className="empty-state">
              <ImagePlus size={25} />
              <h2 className="serif">Your portfolio is ready</h2>
              <p>Publish your first artwork and it will appear here.</p>
              <button className="primary-button" style={{ marginTop: 16 }} type="button" onClick={openPostComposer}>
                <Plus size={15} /> Create a post
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  const headerLabel =
    section === "home"
      ? "Home feed"
      : navigation.find((item) => item.id === section)?.label ?? "Home feed";

  return (
    <div className="app-shell">
      <div className="layout">
        <aside className="sidebar">
          <button
            className="brand"
            type="button"
            onClick={() => navigate("home")}
            aria-label="Atelier home"
          >
            <span className="brand-mark">
              <Sparkles size={18} />
            </span>
            <span>atelier</span>
          </button>
          <p className="brand-note">A home for creative people</p>

          <nav className="side-nav" aria-label="Main navigation">
            {navigation
              .filter((item) => item.id !== "moderation" || profile?.isAdmin)
              .map((item) => {
              const Icon = item.icon;
              const isMessages = item.id === "messages";
              return (
                <button
                  className={`nav-link ${section === item.id ? "active" : ""}`}
                  key={item.id}
                  type="button"
                  aria-label={
                    isMessages && unreadConversationCount
                      ? `${item.label}, ${unreadConversationCount} unread conversations`
                      : item.label
                  }
                  onClick={() => navigate(item.id)}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{item.label}</span>
                  {item.id === "jobs" && <span className="nav-pill">New</span>}
                  {isMessages && unreadConversationCount > 0 && (
                    <span className="nav-unread-badge" aria-hidden="true">
                      {unreadConversationCount > 9 ? "9+" : unreadConversationCount}
                    </span>
                  )}
                </button>
              );
              })}
          </nav>

          <div className="side-spacer" />
          <div className="user-mini">
            <Avatar
              src={profile?.avatar || undefined}
              name={profile?.name ?? "Your profile"}
              size="small"
            />
            <div className="user-mini-copy">
              <strong>{profile?.name ?? "Your profile"}</strong>
              <span>{profile ? `@${profile.handle}` : "Not signed in"}</span>
            </div>
            <button
              className="sidebar-more"
              type="button"
              onClick={() => (profile ? navigate("profile") : showToast("Sign in to open your profile."))}
              aria-label="Open profile settings"
            >
              <MoreHorizontal size={18} />
            </button>
          </div>
        </aside>

        <main className="main-column">
          <header className="topbar">
            <div className="mobile-brand">
              <button className="brand" type="button" onClick={() => navigate("home")}>
                <span className="brand-mark">
                  <Sparkles size={16} />
                </span>
                <span>atelier</span>
              </button>
            </div>
            <label className="search-wrap">
              <Search size={17} />
              <input
                className="search-input"
                type="search"
                placeholder={`Search ${
                  section === "jobs"
                    ? "jobs"
                    : section === "market"
                      ? "market listings"
                      : section === "messages"
                        ? "conversations"
                          : section === "explore"
                            ? "artworks, artists, captions, tags"
                            : "artists, art, tags"
                }...`}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={`Search ${headerLabel}`}
              />
            </label>
            <div className="top-actions">
              <div className="relative">
                <button
                  className="icon-button"
                  type="button"
                  aria-label={
                    unreadNotificationCount
                      ? `Notifications, ${unreadNotificationCount} unread items`
                      : "Notifications"
                  }
                  aria-expanded={notificationsOpen}
                  aria-controls="message-notification-panel"
                  onClick={() => {
                    if (!profile) {
                      showToast("Sign in to see message notifications.", true);
                      return;
                    }
                    setNotificationsOpen((open) => !open);
                  }}
                >
                  <Bell size={17} />
                  {unreadNotificationCount > 0 && (
                    <span className="notification-dot" aria-hidden="true" />
                  )}
                </button>
                {notificationsOpen && profile && (
                  <div
                    className="notification-panel"
                    id="message-notification-panel"
                    role="region"
                    aria-label="Notifications"
                  >
                    <strong>Notifications</strong>
                    <p className="notification-panel-note">
                      Likes, comments, follows, job applications, and messages.
                    </p>
                    {unreadConversations.length > 0 && (
                      <div className="notification-group">
                        <div className="notification-group-heading">Messages</div>
                        {unreadConversations.slice(0, 5).map((conversation) => (
                          <button
                            className="notification-message"
                            key={conversation.id}
                            type="button"
                            onClick={() => openInboxConversation(conversation)}
                          >
                            <Avatar
                              src={conversation.avatar || undefined}
                              name={conversation.name}
                              size="small"
                            />
                            <span>
                              <b>{conversation.name}</b>
                              <small>{conversation.lastMessage || "Sent you a message"}</small>
                            </span>
                            <i aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                    {activityNotifications.length > 0 && (
                      <div className="notification-group">
                        <div className="notification-group-heading">Activity</div>
                        {activityNotifications.slice(0, 8).map((notification) => (
                          <button
                            className={`notification-message activity-notification-row ${notification.read ? "is-read" : ""}`}
                            key={notification.id}
                            type="button"
                            onClick={() => void openActivityNotification(notification)}
                          >
                            <span className={`activity-notification-icon ${notification.type}`} aria-hidden="true">
                              {notification.type === "like" ? (
                                <Heart size={14} />
                              ) : notification.type === "comment" ? (
                                <MessageCircle size={14} />
                              ) : notification.type === "follow" ? (
                                <UsersRound size={14} />
                              ) : (
                                <BriefcaseBusiness size={14} />
                              )}
                            </span>
                            <span>
                              <b>{notification.actorName}</b>
                              <small>{notification.message}</small>
                              <small className="notification-time">
                                {new Date(notification.createdAt).toLocaleString([], {
                                  dateStyle: "short",
                                  timeStyle: "short",
                                })}
                              </small>
                            </span>
                            {!notification.read && <i aria-label="Unread" />}
                          </button>
                        ))}
                      </div>
                    )}
                    {!unreadConversations.length && !activityNotifications.length && (
                      <p className="notification-empty">
                        You’re all caught up. New activity will appear here.
                      </p>
                    )}
                    <button
                      className="notification-open-inbox"
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        returnToInbox();
                        navigate("messages");
                      }}
                    >
                      Open messages
                    </button>
                  </div>
                )}
              </div>
              {profile ? (
                <div className="top-auth-actions">
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Open ${profile.name}'s portfolio`}
                    onClick={() => navigate("profile")}
                  >
                    <Avatar src={profile.avatar || undefined} name={profile.name} size="small" />
                  </button>
                  <button className="secondary-button sign-out-button" type="button" onClick={() => void signOut()}>
                    <LogOut size={14} /> <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <SignInForm status={status} showToast={showToast} compact />
              )}
            </div>
          </header>

          {statusLoaded && !status.database && (
            <div className="setup-banner" role="status">
              <Sparkles size={17} />
              <div>
                <strong>
                  {status.databaseConfigured
                    ? "Atelier can't reach MongoDB."
                    : "Connect MongoDB to make Atelier live."}
                </strong>
                <span>
                  {status.databaseConfigured
                    ? "Check the connection string, database user, and Atlas network access, then refresh."
                    : <>Add your credentials in <code>.env.local</code>, then follow the setup guide in README.md.</>}
                </span>
              </div>
            </div>
          )}
          {statusLoaded && status.database && !status.googleAuth && (
            <div className="setup-banner" role="status">
              <LockKeyhole size={17} />
              <div>
                <strong>Finish Google sign-in setup.</strong>
                <span>Add the OAuth client ID, secret, and AUTH_SECRET to <code>.env.local</code>.</span>
              </div>
            </div>
          )}
          {statusLoaded && status.googleAuth && !status.cloudinary && (
            <div className="setup-banner" role="status">
              <ImagePlus size={17} />
              <div>
                <strong>Image uploads need Cloudinary.</strong>
                <span>Connect your Cloudinary credentials and signed upload preset to publish artwork images.</span>
              </div>
            </div>
          )}

          {section === "home"
            ? renderHome()
            : section === "explore"
              ? renderExplore()
              : section === "jobs"
                ? renderJobs()
                : renderOtherSection()}

          <footer className="rail-footer">
            <button type="button" onClick={() => setInfoDialog("about")}>About</button>
            <button type="button" onClick={() => setInfoDialog("guidelines")}>
              Community guidelines
            </button>
            <a href="/privacy">Privacy</a>
            <span>© 2026 Atelier</span>
          </footer>
        </main>

        {section === "home" && (
          <aside className="right-rail">
            <div className="rail-top">
              <span className="eyebrow">Your creative circle</span>
              <button
                className="icon-button"
                type="button"
                onClick={toggleFeedSort}
                aria-label={`Switch feed sort from ${feedTab === "Latest" ? "latest" : "for you"}`}
              >
                <Settings2 size={16} />
              </button>
            </div>
            <section>
              <div className="rail-heading">
                <h2>Artists to know</h2>
                <button type="button" onClick={() => navigate("explore")}>
                  See all
                </button>
              </div>
              <div className="artist-list">
                {artists.length ? artists.map((artist) => (
                  <div className="artist-row" key={artist.handle}>
                    <Avatar src={artist.avatar} name={artist.name} size="small" />
                    <div className="artist-row-info">
                      <button
                        className="artist-row-name"
                        type="button"
                        onClick={() => void openArtistProfile(artist)}
                      >
                        {artist.name}
                      </button>
                      <span>{artist.role}</span>
                    </div>
                    <button
                      className={`follow-button ${artist.following ? "following" : ""}`}
                      type="button"
                      onClick={() => void toggleFollow(artist)}
                    >
                      {artist.following ? "Following" : "Follow"}
                    </button>
                  </div>
                )) : <p className="rail-empty">Artist profiles will appear here as people join.</p>}
              </div>
            </section>

            <div className="rail-divider" />
            <section>
              <div className="rail-heading">
                <h2>Fresh opportunities</h2>
                <button type="button" onClick={() => navigate("jobs")}>
                  Browse
                </button>
              </div>
              <div className="job-list">
                {jobs.length ? jobs.slice(0, 3).map((job) => (
                  <button
                    className="job-card"
                    type="button"
                    key={job.id}
                    onClick={() => navigate("jobs")}
                    style={{ textAlign: "left" }}
                  >
                    <div className="job-card-top">
                      <h3>{job.title}</h3>
                      <span className="job-budget">{job.budget}</span>
                    </div>
                    <p>{job.client}</p>
                    <div className="job-meta">
                      <BriefcaseBusiness size={12} />
                      {job.type} <span>·</span> {job.posted}
                    </div>
                  </button>
                )) : <p className="rail-empty">No open opportunities yet.</p>}
              </div>
            </section>

            <div className="rail-footer">
              <button type="button" onClick={() => setInfoDialog("about")}>About</button>
              <button type="button" onClick={() => setInfoDialog("guidelines")}>
                Guidelines
              </button>
              <a href="/privacy">Privacy</a>
              <span>© 2026 Atelier</span>
            </div>
          </aside>
        )}
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button
          className={`mobile-nav-button ${section === "home" ? "active" : ""}`}
          type="button"
          onClick={() => navigate("home")}
        >
          <Shapes size={18} />
          Home
        </button>
        <button
          className={`mobile-nav-button ${section === "explore" ? "active" : ""}`}
          type="button"
          onClick={() => navigate("explore")}
        >
          <Compass size={18} />
          Explore
        </button>
        <button
          className={`mobile-nav-button ${section === "jobs" ? "active" : ""}`}
          type="button"
          onClick={() => navigate("jobs")}
        >
          <BriefcaseBusiness size={18} />
          Jobs
        </button>
        <button
          className="mobile-nav-button create"
          type="button"
          onClick={openPostComposer}
          aria-label="Create a post"
        >
          <Plus size={19} />
          Create
        </button>
        <button
          className={`mobile-nav-button ${section === "messages" ? "active" : ""}`}
          type="button"
          aria-label={
            unreadConversationCount
              ? `Messages, ${unreadConversationCount} unread conversations`
              : "Messages"
          }
          onClick={() => navigate("messages")}
        >
          <MessageCircle size={18} />
          Messages
          {unreadConversationCount > 0 && (
            <span className="mobile-unread-badge" aria-hidden="true">
              {unreadConversationCount > 9 ? "9+" : unreadConversationCount}
            </span>
          )}
        </button>
        <button
          className={`mobile-nav-button ${section === "market" ? "active" : ""}`}
          type="button"
          onClick={() => navigate("market")}
        >
          <Palette size={18} />
          Market
        </button>
        <button
          className={`mobile-nav-button ${section === "profile" ? "active" : ""}`}
          type="button"
          onClick={() => navigate("profile")}
        >
          <UserRound size={18} />
          Profile
        </button>
      </nav>

      {infoDialog && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setInfoDialog(null);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-dialog-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Atelier community</div>
                <h2 id="info-dialog-title">
                  {infoDialog === "about"
                    ? "About Atelier"
                    : "Community guidelines"}
                </h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setInfoDialog(null)}
                aria-label="Close information dialog"
              >
                <X size={17} />
              </button>
            </div>
            <p className="info-dialog-copy">
              {infoDialog === "about"
                ? "Atelier is a space for artists to share work, discover creative peers, connect through messages and jobs, and list artwork. Checkout, advertising, and creator payouts are not currently active."
                : "Share artwork you created or have permission to post. Treat artists respectfully, and do not post harassment, spam, or unlawful content. Use Report artwork when something needs review."}
            </p>
            <div className="modal-actions">
              <button
                className="primary-button"
                type="button"
                onClick={() => setInfoDialog(null)}
              >
                Close <X size={14} />
              </button>
            </div>
          </section>
        </div>
      )}

      {postActionsFor && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPostActionsFor(null);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="post-actions-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Artwork options</div>
                <h2 id="post-actions-title">
                  {postActionsFor.isOwn ? "Manage your post" : "Report artwork"}
                </h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setPostActionsFor(null)}
                aria-label="Close artwork options"
              >
                <X size={17} />
              </button>
            </div>
            <div className="modal-actions">
              {postActionsFor.isOwn ? (
                <>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => openPostEditor(postActionsFor)}
                  >
                    Edit caption and tags
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => void deletePost(postActionsFor)}
                  >
                    Delete artwork
                  </button>
                </>
              ) : (
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => {
                    if (!profile) {
                      setPostActionsFor(null);
                      showToast("Sign in to report artwork.", true);
                      return;
                    }
                    setReportReason("inappropriate");
                    setReportingPost(postActionsFor);
                    setPostActionsFor(null);
                  }}
                >
                  Report artwork
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {reportingPost && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReportingPost(null);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-post-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Help keep Atelier welcoming</div>
                <h2 id="report-post-title">Report artwork</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setReportingPost(null)}
                aria-label="Close report dialog"
              >
                <X size={17} />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submitPostReport();
              }}
            >
              <div className="form-field">
                <label htmlFor="report-reason">Why are you reporting this?</label>
                <select
                  id="report-reason"
                  value={reportReason}
                  onChange={(event) =>
                    setReportReason(event.target.value as ReportReason)
                  }
                >
                  <option value="inappropriate">Inappropriate content</option>
                  <option value="spam">Spam or misleading</option>
                  <option value="harassment">Harassment</option>
                  <option value="copyright">Copyright concern</option>
                  <option value="other">Something else</option>
                </select>
              </div>
              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setReportingPost(null)}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit">
                  Submit report <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {composerOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePostComposer();
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="composer-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">
                  {editingPost ? "Update your artwork details" : "Share something you made"}
                </div>
                <h2 id="composer-title">{editingPost ? "Edit post" : "Create a post"}</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={closePostComposer}
                aria-label="Close post dialog"
              >
                <X size={17} />
              </button>
            </div>
            <form onSubmit={submitPost}>
              {!editingPost && <div className="upload-box">
                {uploadPreview ? (
                  <Image
                    className="upload-preview"
                    src={uploadPreview}
                    alt="Artwork upload preview"
                    width={800}
                    height={600}
                    unoptimized
                  />
                ) : (
                  <label>
                    <ImagePlus size={21} />
                    <strong>Add artwork</strong>
                    <span>Choose an image, or share a YouTube or Instagram link below.</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={(event) =>
                        chooseArtwork(event.currentTarget.files?.[0])
                      }
                    />
                  </label>
                )}
              </div>}
              {!editingPost && uploadPreview && (
                <button
                  className="text-button"
                  type="button"
                  style={{ marginTop: 8 }}
                  onClick={clearArtwork}
                >
                  Remove image <X size={12} />
                </button>
              )}
              <div className="form-field">
                <label htmlFor="post-caption">Caption</label>
                <textarea
                  id="post-caption"
                  maxLength={700}
                  placeholder="Tell us a little about this piece, your process, or what inspired it..."
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="post-tags">Tags <span>Up to 8</span></label>
                <input
                  id="post-tags"
                  maxLength={180}
                  placeholder="Add your own tags, separated by commas"
                  value={tags}
                  onChange={(event) => setTags(event.target.value)}
                />
                <div className="post-tag-suggestions" aria-label="Suggested tags">
                  {postTagSuggestions.map((tag) => (
                    <button
                      className={selectedPostTags.includes(tag) ? "selected" : ""}
                      type="button"
                      key={tag}
                      aria-pressed={selectedPostTags.includes(tag)}
                      onClick={() => togglePostTag(tag)}
                    >
                      {selectedPostTags.includes(tag) ? "✓ " : "+"}#{tag}
                    </button>
                  ))}
                </div>
              </div>
              {!editingPost && <div className="form-field">
                <label htmlFor="video-link">Link to a video or process (optional)</label>
                <div style={{ position: "relative" }}>
                  <Link2
                    size={15}
                    style={{
                      position: "absolute",
                      top: 13,
                      left: 12,
                      color: "#85877f",
                    }}
                  />
                  <input
                    id="video-link"
                    type="url"
                    style={{ paddingLeft: 35 }}
                    placeholder="Paste a YouTube or Instagram link"
                    value={videoLink}
                    onChange={(event) => setVideoLink(event.target.value)}
                  />
                </div>
                <span className="form-hint">
                  Keep sharing videos on the platforms you already use.
                </span>
              </div>}
              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={closePostComposer}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit" disabled={busy}>
                  {busy
                    ? editingPost
                      ? "Saving…"
                      : "Publishing…"
                    : editingPost
                      ? "Save changes"
                      : "Share post"}{" "}
                  <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {jobFormOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setJobFormOpen(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="job-form-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Invite great artists to work with you</div>
                <h2 id="job-form-title">Post an opportunity</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setJobFormOpen(false)}
                aria-label="Close job form"
              >
                <X size={17} />
              </button>
            </div>
            <form onSubmit={submitJob}>
              <div className="form-field">
                <label htmlFor="job-title">Project title</label>
                <input
                  id="job-title"
                  name="title"
                  maxLength={100}
                  required
                  placeholder="e.g. Illustrator for a children's book"
                />
              </div>
              <div className="form-field">
                <label htmlFor="job-client">Studio or client</label>
                <input
                  id="job-client"
                  name="client"
                  maxLength={80}
                  required
                  placeholder="Your studio name"
                />
              </div>
              <div className="form-field">
                <label htmlFor="job-budget">Budget</label>
                <input
                  id="job-budget"
                  name="budget"
                  maxLength={40}
                  required
                  placeholder="e.g. $500 fixed or $40–60/hour"
                />
              </div>
              <div className="form-field">
                <label htmlFor="job-type">Opportunity type</label>
                <select id="job-type" name="type" defaultValue="Freelance">
                  <option>Freelance</option>
                  <option>Part-time</option>
                  <option>Full-time</option>
                  <option>Remote</option>
                  <option>Collaboration</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="job-skills">Skills (separate with commas)</label>
                <input
                  id="job-skills"
                  name="skills"
                  maxLength={160}
                  placeholder="Illustration, editorial, Procreate"
                />
              </div>
              <div className="form-field">
                <label htmlFor="job-description">Project details (optional)</label>
                <textarea
                  id="job-description"
                  name="description"
                  maxLength={1200}
                  placeholder="Share the scope, timeline, and what the artist will create."
                />
              </div>
              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setJobFormOpen(false)}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit" disabled={busy}>
                  {busy ? "Posting…" : "Post opportunity"} <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {profileFormOpen && profile && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setProfileFormOpen(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-form-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Help people find and hire you</div>
                <h2 id="profile-form-title">Edit your profile</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setProfileFormOpen(false)}
                aria-label="Close profile editor"
              >
                <X size={17} />
              </button>
            </div>
            <form onSubmit={submitProfile}>
              <div className="profile-image-editor">
                <button
                  className="profile-avatar-button"
                  type="button"
                  aria-label="View profile photo"
                  disabled={!profileAvatarPreview && !profile.avatar && !profile.googleAvatar}
                  onClick={() =>
                    setAvatarPreview({
                      src: profileAvatarPreview || profile.avatar || profile.googleAvatar,
                      name: profile.name,
                    })
                  }
                >
                  <Avatar
                    src={profileAvatarPreview || profile.avatar || profile.googleAvatar || undefined}
                    name={profile.name}
                    size="large"
                  />
                </button>
                <div className="profile-image-controls">
                  <label
                    className="profile-photo-change"
                    htmlFor="profile-avatar-file"
                  >
                    <ImagePlus size={14} /> Change photo
                  </label>
                  <input
                    id="profile-avatar-file"
                    className="visually-hidden-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={(event) => {
                      chooseProfileAvatar(event.currentTarget.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                  />
                  {profile.googleAvatar && profile.avatar !== profile.googleAvatar && (
                    <button
                      className="text-button profile-google-photo"
                      type="button"
                      onClick={() => {
                        setProfileAvatarFile(null);
                        setProfileAvatarPreview(profile.googleAvatar);
                      }}
                    >
                      Restore original photo
                    </button>
                  )}
                </div>
              </div>
              <div className="form-field">
                <label htmlFor="profile-name">Display name</label>
                <input
                  id="profile-name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={60}
                  defaultValue={profile.name}
                />
              </div>
              <div className="form-field">
                <label htmlFor="profile-handle">Artist handle</label>
                <input
                  id="profile-handle"
                  name="handle"
                  required
                  minLength={3}
                  maxLength={24}
                  defaultValue={profile.handle}
                />
              </div>
              <div className="form-field">
                <label htmlFor="profile-headline">Creative title</label>
                <input
                  id="profile-headline"
                  name="headline"
                  maxLength={100}
                  defaultValue={profile.headline}
                  placeholder="Digital illustrator and character designer"
                />
              </div>
              <div className="form-field">
                <label htmlFor="profile-pronouns">Pronouns (optional)</label>
                <input
                  id="profile-pronouns"
                  name="pronouns"
                  maxLength={40}
                  defaultValue={profile.pronouns}
                  placeholder="e.g. she/her"
                />
              </div>
              <div className="form-field">
                <label htmlFor="profile-bio">Short bio</label>
                <textarea
                  id="profile-bio"
                  name="bio"
                  maxLength={280}
                  defaultValue={profile.bio}
                  placeholder="What do you make, and what inspires you?"
                />
              </div>
              <div className="form-field">
                <label htmlFor="profile-location">Location</label>
                <input
                  id="profile-location"
                  name="location"
                  maxLength={80}
                  defaultValue={profile.location}
                  placeholder="City, country or remote"
                />
              </div>
              <div className="form-field">
                <label htmlFor="profile-website">Website</label>
                <input
                  id="profile-website"
                  name="website"
                  type="url"
                  maxLength={200}
                  defaultValue={profile.website}
                  placeholder="https://your-portfolio.example"
                />
              </div>
              <div className="form-field">
                <label htmlFor="profile-skills">Skills and styles</label>
                <input
                  id="profile-skills"
                  name="skills"
                  maxLength={240}
                  defaultValue={profile.skills.join(", ")}
                  placeholder="Illustration, concept art, Procreate"
                />
              </div>
              <label className="checkbox-field">
                <input
                  name="availableForWork"
                  type="checkbox"
                  defaultChecked={profile.availableForWork}
                />
                <span>Show that I’m available for work</span>
              </label>
              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setProfileFormOpen(false)}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Save profile"} <Check size={14} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {marketListingOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMarketListingOpen(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="market-listing-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">From your artist portfolio</div>
                <h2 id="market-listing-title">List artwork</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setMarketListingOpen(false)}
                aria-label="Close market listing form"
              >
                <X size={17} />
              </button>
            </div>
            <form onSubmit={submitMarketListing}>
              <div className="form-field">
                <label htmlFor="market-post">Artwork</label>
                <select id="market-post" name="postId" required defaultValue={ownPosts.find((post) => post.image)?.id ?? ""}>
                  {ownPosts.filter((post) => post.image).map((post) => (
                    <option key={post.id} value={post.id}>
                      {post.caption.slice(0, 70) || "Untitled artwork"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="market-title">Listing title</label>
                <input id="market-title" name="title" maxLength={100} required placeholder="e.g. Moonlit Garden print" />
              </div>
              <div className="form-field">
                <label htmlFor="market-price">Price or quote</label>
                <input id="market-price" name="price" maxLength={40} required placeholder="e.g. $35 USD or contact for quote" />
              </div>
              <div className="form-field">
                <label htmlFor="market-kind">Listing type</label>
                <select id="market-kind" name="kind" defaultValue="Print">
                  <option>Original</option>
                  <option>Print</option>
                  <option>Digital download</option>
                  <option>Commission</option>
                  <option>License</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="market-description">Details</label>
                <textarea id="market-description" name="description" maxLength={500} placeholder="Size, materials, delivery notes, or what you need for a commission." />
              </div>
              <p className="market-checkout-note">
                Buyers will contact you directly. Payments and checkout are not handled by Atelier.
              </p>
              <div className="modal-actions">
                <button className="secondary-button" type="button" onClick={() => setMarketListingOpen(false)}>
                  Cancel
                </button>
                <button className="primary-button" type="submit" disabled={busy}>
                  {busy ? "Publishing…" : "Publish listing"} <ArrowRight size={14} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {commentsFor && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCommentsFor(null);
          }}
        >
          <section
            className="modal comments-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="comments-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Artist conversation</div>
                <h2 id="comments-title">Comments</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setCommentsFor(null)}
                aria-label="Close comments"
              >
                <X size={17} />
              </button>
            </div>
            <div className="comments-list">
              {comments.map((comment) => (
                <article className="comment-row" key={comment.id}>
                  <Avatar src={comment.avatar || undefined} name={comment.name} size="small" />
                  <div>
                    <strong>{comment.name} <span>{comment.handle}</span></strong>
                    <p>{comment.text}</p>
                  </div>
                </article>
              ))}
              {!comments.length && (
                <div className="comment-empty">
                  Be the first to leave a thoughtful comment on {commentsFor.name}&apos;s work.
                </div>
              )}
            </div>
            {profile ? (
              <form className="comment-form" onSubmit={submitComment}>
                <textarea
                  aria-label="Write a comment"
                  maxLength={500}
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  placeholder="Add to the conversation…"
                />
                <button className="primary-button" type="submit" disabled={busy || !commentText.trim()}>
                  <Send size={14} /> Comment
                </button>
              </form>
            ) : (
              <SignInForm status={status} showToast={showToast} secondary />
            )}
          </section>
        </div>
      )}

      {selectedArtist && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeArtistProfile();
          }}
        >
          <section
            className="modal artist-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="artist-profile-title"
            aria-busy={selectedArtistLoading}
          >
            <div className="modal-header artist-profile-hero">
              <div className="artist-profile-heading">
                <button
                  className="profile-avatar-button"
                  type="button"
                  aria-label={`View ${selectedArtist.name}'s profile photo`}
                  disabled={!selectedArtist.avatar}
                  onClick={() =>
                    setAvatarPreview({
                      src: selectedArtist.avatar,
                      name: selectedArtist.name,
                    })
                  }
                >
                  <Avatar
                    src={selectedArtist.avatar || undefined}
                    name={selectedArtist.name}
                    size="large"
                  />
                </button>
                <div>
                  <div className="eyebrow">Artist profile</div>
                  <h2 id="artist-profile-title">{selectedArtist.name}</h2>
                  <span className="artist-profile-handle">
                    {selectedArtist.handle}
                    {selectedArtist.location ? ` · ${selectedArtist.location}` : ""}
                  </span>
                  {selectedArtist.headline && (
                    <span className="artist-profile-headline">{selectedArtist.headline}</span>
                  )}
                  {selectedArtist.pronouns && (
                    <span className="artist-profile-pronouns">{selectedArtist.pronouns}</span>
                  )}
                </div>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={closeArtistProfile}
                aria-label="Close artist profile"
              >
                <X size={17} />
              </button>
            </div>
            {selectedArtist.bio && <p className="profile-bio">{selectedArtist.bio}</p>}
            {(selectedArtist.availableForWork || selectedArtist.website) && (
              <div className="artist-profile-details">
                {selectedArtist.availableForWork && (
                  <span className="availability">Available for work</span>
                )}
                {selectedArtist.website && (
                  <a
                    className="profile-website"
                    href={selectedArtist.website}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Visit website <ArrowUpRight size={13} />
                  </a>
                )}
              </div>
            )}
            {!!selectedArtist.skills?.length && (
              <div className="post-tags">
                {selectedArtist.skills.map((skill) => <span className="tag" key={skill}>{skill}</span>)}
              </div>
            )}
            <div className="artist-profile-stats" aria-live="polite">
              <span>
                <strong>{selectedArtistLoading ? "—" : selectedArtist.followerCount ?? 0}</strong>
                Followers
              </span>
              <span>
                <strong>{selectedArtistLoading ? "—" : selectedArtistPosts.length}</strong>
                Artworks
              </span>
            </div>
            {profile && !selectedArtist.isOwn && (
              <div className="artist-profile-actions">
                <div className="artist-profile-actions-buttons">
                  {selectedArtist.blockedByMe ? (
                    <button
                      className="secondary-button"
                      type="button"
                      disabled={selectedArtistLoading}
                      onClick={() => void toggleBlock(selectedArtist)}
                    >
                      Unblock artist
                    </button>
                  ) : (
                    <>
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={selectedArtistLoading}
                        onClick={() => openConversation(selectedArtist)}
                      >
                        <MessageCircle size={14} /> Message
                      </button>
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={selectedArtistLoading}
                        onClick={() => void toggleFollow(selectedArtist)}
                      >
                        {selectedArtist.following ? "Following" : "Follow artist"}
                      </button>
                      <button
                        className="secondary-button"
                        type="button"
                        disabled={selectedArtistLoading}
                        onClick={() => void toggleBlock(selectedArtist)}
                      >
                        Block
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            <div className="artist-profile-gallery-heading">
              <h3>Portfolio</h3>
              {!selectedArtistLoading && (
                <span>
                  {selectedArtistPosts.length}{" "}
                  {selectedArtistPosts.length === 1 ? "artwork" : "artworks"}
                </span>
              )}
            </div>
            <div
              className="feed-list artist-profile-posts"
              aria-busy={selectedArtistLoading}
            >
              {selectedArtistLoading ? (
                <div className="artist-profile-loading" role="status">
                  <span>Loading profile and artwork…</span>
                </div>
              ) : selectedArtistPosts.length ? (
                selectedArtistPosts.map(renderPost)
              ) : (
                <p className="comment-empty">This artist hasn’t published artwork yet.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {applicationsFor && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setApplicationsFor(null);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="applications-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">{applicationsFor.title}</div>
                <h2 id="applications-title">Applications</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setApplicationsFor(null)}
                aria-label="Close applications"
              >
                <X size={17} />
              </button>
            </div>
            <div className="applications-list">
              {applications.map((application) => (
                <article className="application-row" key={application.id}>
                  <Avatar src={application.avatar || undefined} name={application.name} size="small" />
                  <div className="application-row-copy">
                    <strong>{application.name}</strong>
                    <span>{application.handle ? `@${application.handle}` : "Artist"}</span>
                  </div>
                  {application.artistId && (
                    <button
                      className="application-message-button"
                      type="button"
                      aria-label={`Message ${application.name}`}
                      onClick={() =>
                        openConversation({
                          id: application.artistId,
                          name: application.name,
                          handle: application.handle ? `@${application.handle}` : "Artist",
                          avatar: application.avatar,
                          role: "Artist",
                        })
                      }
                    >
                      <MessageCircle size={15} />
                    </button>
                  )}
                  <a className="secondary-button" href={`mailto:${application.email}`}>
                    Contact
                  </a>
                </article>
              ))}
              {!applications.length && (
                <p className="comment-empty">No applications have arrived for this job yet.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {sharePostFor && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSharePostFor(null);
          }}
        >
          <section
            className="modal share-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-artwork-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Pass the inspiration along</div>
                <h2 id="share-artwork-title">Share artwork</h2>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setSharePostFor(null)}
                aria-label="Close share options"
              >
                <X size={17} />
              </button>
            </div>
            <div className="share-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => void copyArtworkLink(sharePostFor)}
              >
                <Link2 size={15} /> Copy artwork link
              </button>
              <button
                className="secondary-button"
                type="button"
                onClick={() => void shareArtwork(sharePostFor)}
              >
                <Send size={15} /> Share with an app
              </button>
              <a
                className="secondary-button"
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Artwork by ${sharePostFor.name} on Atelier: ${getArtworkLink(sharePostFor)}`,
                )}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ArrowUpRight size={15} /> WhatsApp
              </a>
            </div>
            {profile ? (
              <div className="share-message-section">
                <h3>Send privately in Atelier</h3>
                {artists.length ? (
                  <div className="share-recipient-list">
                    {artists.map((artist) => (
                      <button
                        className="share-recipient"
                        type="button"
                        key={artist.id}
                        onClick={() => openConversation(artist, sharePostFor)}
                      >
                        <Avatar src={artist.avatar || undefined} name={artist.name} size="small" />
                        <span>{artist.name}<small>{artist.handle}</small></span>
                        <Send size={14} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="comment-empty">Find artists in Explore before sending a private share.</p>
                )}
              </div>
            ) : (
              <SignInForm status={status} showToast={showToast} secondary />
            )}
          </section>
        </div>
      )}

      {avatarPreview && (
        <div
          className="avatar-preview-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setAvatarPreview(null);
          }}
        >
          <section
            className="avatar-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`${avatarPreview.name}'s profile photo`}
          >
            <button
              className="artwork-viewer-close"
              type="button"
              onClick={() => setAvatarPreview(null)}
              aria-label="Close profile photo"
              autoFocus
            >
              <X size={20} />
            </button>
            <Image
              className="avatar-preview-image"
              src={avatarPreview.src}
              alt={`${avatarPreview.name}'s profile photo`}
              width={900}
              height={900}
              unoptimized
              priority
            />
            <strong>{avatarPreview.name}</strong>
          </section>
        </div>
      )}

      {artworkPreview && (
        <div
          className="artwork-viewer-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeArtworkPreview();
          }}
        >
          <section
            className="artwork-viewer"
            role="dialog"
            aria-modal="true"
            aria-label={`${artworkPreview.name}'s artwork`}
          >
            <button
              className="artwork-viewer-close"
              type="button"
              onClick={closeArtworkPreview}
              aria-label="Close artwork viewer"
              autoFocus
            >
              <X size={20} />
            </button>
            {artworkPreview.image ? (
              <Image
                className="artwork-viewer-image"
                src={getDeliveryImageUrl(artworkPreview.image)}
                alt={`${artworkPreview.name}'s artwork, full size`}
                width={artworkDimensions[artworkPreview.id]?.width ?? 1400}
                height={artworkDimensions[artworkPreview.id]?.height ?? 1100}
                unoptimized
                priority
                onLoad={(event) =>
                  rememberArtworkDimensions(artworkPreview.id, event.currentTarget)
                }
              />
            ) : artworkPreview.mediaUrl ? (
              <a
                className="artwork-viewer-external"
                href={artworkPreview.mediaUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ArrowUpRight size={20} />
                Open the artist&apos;s external video
              </a>
            ) : (
              <div className="artwork-viewer-no-image">
                This post has no attached image.
              </div>
            )}
            <div className="artwork-viewer-details">
              <div className="artwork-viewer-caption">
                <Avatar
                  src={artworkPreview.avatar || undefined}
                  name={artworkPreview.name}
                  size="small"
                />
                <strong>{artworkPreview.name}</strong>
                <span>{artworkPreview.handle}</span>
              </div>
              <p className="artwork-viewer-description">
                {artworkPreview.caption || "Shared artwork"}
              </p>
              {!!artworkPreview.tags.length && (
                <div className="artwork-viewer-tags">
                  {artworkPreview.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}
              <div className="artwork-viewer-actions">
                <button
                  className={artworkPreview.liked ? "liked" : ""}
                  type="button"
                  onClick={() => void handleLike(artworkPreview)}
                  aria-label={artworkPreview.liked ? "Unlike artwork" : "Like artwork"}
                >
                  <Heart size={17} fill={artworkPreview.liked ? "currentColor" : "none"} />
                  {artworkPreview.likes}
                </button>
                <button
                  type="button"
                  onClick={() => void openComments(artworkPreview)}
                  aria-label={`${artworkPreview.comments} comments`}
                >
                  <MessageCircle size={17} />
                  {artworkPreview.comments}
                </button>
                <button
                  type="button"
                  onClick={() => setSharePostFor(artworkPreview)}
                  aria-label={`Share ${artworkPreview.name}'s artwork`}
                >
                  <Send size={16} />
                  Share
                </button>
                <button
                  className={artworkPreview.saved ? "saved" : ""}
                  type="button"
                  onClick={() => void handleSave(artworkPreview)}
                  aria-label={artworkPreview.saved ? "Unsave artwork" : "Save artwork"}
                >
                  <Bookmark
                    size={17}
                    fill={artworkPreview.saved ? "currentColor" : "none"}
                  />
                  {artworkPreview.saved ? "Saved" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => void copyArtworkLink(artworkPreview)}
                  aria-label="Copy artwork link"
                >
                  <Link2 size={16} />
                  Copy link
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {toast && (
        <div
          className={`toast ${toast.error ? "error" : ""}`}
          role={toast.error ? "alert" : "status"}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
