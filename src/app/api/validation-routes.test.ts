import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "next-auth";
import { MongoClient, ObjectId } from "mongodb";
import { auth } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { GET as listArtists } from "@/app/api/artists/route";
import { GET as getJobApplications } from "@/app/api/jobs/[id]/applications/route";
import { PATCH as closeJobListing } from "@/app/api/jobs/[id]/route";
import { POST as createMarketListing } from "@/app/api/market/route";
import { GET as listMessages, POST as createMessage } from "@/app/api/messages/route";
import { GET as getConversation } from "@/app/api/messages/[id]/route";
import { GET as getActivityNotifications } from "@/app/api/notifications/route";
import { PATCH as markNotificationRead } from "@/app/api/notifications/[id]/route";
import { GET as getComments } from "@/app/api/posts/[id]/comments/route";
import {
  DELETE as unblockArtist,
  POST as blockArtist,
} from "@/app/api/artists/[id]/block/route";
import { GET as listModerationReports } from "@/app/api/admin/reports/route";
import {
  DELETE as deletePost,
  PATCH as updatePost,
} from "@/app/api/posts/[id]/route";
import { POST as reportPost } from "@/app/api/posts/[id]/report/route";
import { GET as getPosts, POST as createPost } from "@/app/api/posts/route";
import { GET as getProfile, PATCH as updateProfile } from "@/app/api/profile/route";
import { GET as getStatus } from "@/app/api/status/route";
import { createActivityNotification } from "@/lib/notifications";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/mongodb", () => ({ getDatabase: vi.fn() }));
vi.mock("next/server", () => ({
  connection: vi.fn().mockResolvedValue(undefined),
}));

const authenticatedSession: Session = {
  expires: "2099-01-01T00:00:00.000Z",
  user: {
    id: "artist-1",
    name: "Test Artist",
    email: "artist@example.com",
    image: null,
  },
};
const authMock = vi.mocked(auth as () => Promise<Session | null>);

function jsonRequest(path: string, method: string, body: unknown) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("API content validation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    authMock.mockResolvedValue(authenticatedSession);
  });

  it("rejects a post with an unsupported video URL before connecting to MongoDB", async () => {
    const response = await createPost(
      jsonRequest("/api/posts", "POST", {
        caption: "Artwork",
        mediaUrl: "https://youtube.com.example.org/watch?v=spoof",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "Use a secure YouTube or Instagram link for external videos.",
    });
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("rejects an image URL from an unconfigured Cloudinary account", async () => {
    const previousCloudName = process.env.CLOUDINARY_CLOUD_NAME;
    process.env.CLOUDINARY_CLOUD_NAME = "atelier";
    try {
      const response = await createPost(
        jsonRequest("/api/posts", "POST", {
          imageUrl: "https://res.cloudinary.com/other/image/upload/artwork.jpg",
        }),
      );

      expect(response.status).toBe(400);
      expect(getDatabase).not.toHaveBeenCalled();
    } finally {
      if (previousCloudName === undefined) {
        delete process.env.CLOUDINARY_CLOUD_NAME;
      } else {
        process.env.CLOUDINARY_CLOUD_NAME = previousCloudName;
      }
    }
  });

  it("rejects an invalid profile handle before connecting to MongoDB", async () => {
    const response = await updateProfile(
      jsonRequest("/api/profile", "PATCH", { handle: "invalid handle" }),
    );

    expect(response.status).toBe(400);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("only updates artwork owned by the signed-in artist", async () => {
    const postId = new ObjectId();
    const posts = {
      findOneAndUpdate: vi.fn().mockResolvedValue({
        _id: postId,
        caption: "Updated caption",
        tags: ["illustration"],
      }),
    };
    const users = { findOne: vi.fn().mockResolvedValue(null) };
    const savedPosts = { findOne: vi.fn().mockResolvedValue(null) };
    const database = {
      collection: vi.fn((name: string) =>
        name === "posts" ? posts : name === "users" ? users : savedPosts,
      ),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await updatePost(
      jsonRequest(`/api/posts/${postId}`, "PATCH", {
        caption: " Updated caption ",
        tags: ["#Illustration"],
      }),
      { params: Promise.resolve({ id: postId.toString() }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      caption: "Updated caption",
      tags: ["illustration"],
    });
    expect(posts.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: postId, userId: "artist-1" },
      {
        $set: {
          caption: "Updated caption",
          tags: ["illustration"],
          updatedAt: expect.any(Date),
        },
      },
      { returnDocument: "after", projection: { caption: 1, tags: 1 } },
    );
  });

  it("deletes owned artwork and removes its dependent records", async () => {
    const postId = new ObjectId();
    const posts = { deleteOne: vi.fn().mockResolvedValue({ deletedCount: 1 }) };
    const dependentCollections = new Map<string, { deleteMany: ReturnType<typeof vi.fn> }>();
    const database = {
      collection: vi.fn((name: string) => {
        if (name === "posts") return posts;
        if (!dependentCollections.has(name)) {
          dependentCollections.set(name, { deleteMany: vi.fn().mockResolvedValue({}) });
        }
        return dependentCollections.get(name);
      }),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await deletePost(
      new Request(`http://localhost/api/posts/${postId}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: postId.toString() }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });
    expect(posts.deleteOne).toHaveBeenCalledWith({
      _id: postId,
      userId: "artist-1",
    });
    for (const name of ["saved_posts", "comments", "market_listings", "notifications"]) {
      expect(dependentCollections.get(name)?.deleteMany).toHaveBeenCalledWith({
        postId: postId.toString(),
      });
    }
  });

  it("stores reports against an existing post and rejects reporting one's own post", async () => {
    const postId = new ObjectId();
    const posts = {
      findOne: vi.fn().mockResolvedValue({ userId: "artist-2" }),
    };
    const reports = { updateOne: vi.fn().mockResolvedValue({ upsertedCount: 1 }) };
    const database = {
      collection: vi.fn((name: string) => (name === "posts" ? posts : reports)),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await reportPost(
      jsonRequest(`/api/posts/${postId}/report`, "POST", { reason: "copyright" }),
      { params: Promise.resolve({ id: postId.toString() }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ reported: true });
    expect(reports.updateOne).toHaveBeenCalledWith(
      { _id: `artist-1:${postId}` },
      {
        $set: { reason: "copyright", updatedAt: expect.any(Date) },
        $setOnInsert: expect.objectContaining({
          reporterId: "artist-1",
          postId: postId.toString(),
          status: "open",
        }),
      },
      { upsert: true },
    );

    posts.findOne.mockResolvedValueOnce({ userId: "artist-1" });
    const ownPostResponse = await reportPost(
      jsonRequest(`/api/posts/${postId}/report`, "POST", { reason: "other" }),
      { params: Promise.resolve({ id: postId.toString() }) },
    );
    expect(ownPostResponse.status).toBe(400);
    expect(reports.updateOne).toHaveBeenCalledTimes(1);
  });

  it("blocks and unblocks an artist while removing their mutual follow relationship", async () => {
    const artistId = new ObjectId();
    const users = {
      findOne: vi.fn().mockResolvedValue({ googleId: "artist-2" }),
      updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
    };
    const blocks = {
      updateOne: vi.fn().mockResolvedValue({ upsertedCount: 1 }),
      deleteOne: vi.fn().mockResolvedValue({ deletedCount: 1 }),
    };
    const database = {
      collection: vi.fn((name: string) => (name === "users" ? users : blocks)),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);
    const context = { params: Promise.resolve({ id: artistId.toString() }) };

    const blockedResponse = await blockArtist(
      new Request(`http://localhost/api/artists/${artistId}/block`, { method: "POST" }),
      context,
    );
    expect(blockedResponse.status).toBe(200);
    expect(await blockedResponse.json()).toEqual({ blocked: true });
    expect(blocks.updateOne).toHaveBeenCalledWith(
      { _id: "artist-1:artist-2" },
      {
        $setOnInsert: {
          blockerId: "artist-1",
          blockedId: "artist-2",
          createdAt: expect.any(Date),
        },
      },
      { upsert: true },
    );
    expect(users.updateOne).toHaveBeenCalledTimes(2);

    const unblockedResponse = await unblockArtist(
      new Request(`http://localhost/api/artists/${artistId}/block`, { method: "DELETE" }),
      context,
    );
    expect(unblockedResponse.status).toBe(200);
    expect(await unblockedResponse.json()).toEqual({ blocked: false });
    expect(blocks.deleteOne).toHaveBeenCalledWith({
      blockerId: "artist-1",
      blockedId: "artist-2",
    });
  });

  it("does not grant moderation access unless the email is allowlisted", async () => {
    vi.stubEnv("ADMIN_EMAILS", "moderator@example.com");

    const response = await listModerationReports();

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: "Moderator access is required.",
    });
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("rejects a profile image hosted outside the configured Cloudinary account", async () => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "atelier");
    const database = new MongoClient("mongodb://localhost").db("atelier");
    const users = database.collection("users");
    vi.spyOn(users, "findOne").mockResolvedValue({
      _id: new ObjectId(),
      googleId: "artist-1",
      name: "Test Artist",
      email: "artist@example.com",
      image: "https://lh3.googleusercontent.com/google-avatar",
      googleImage: "https://lh3.googleusercontent.com/google-avatar",
      handle: "test-artist",
    } as never);
    vi.spyOn(users, "updateOne");
    vi.spyOn(database, "collection").mockReturnValue(users);
    vi.mocked(getDatabase).mockResolvedValue(database);

    const response = await updateProfile(
      jsonRequest("/api/profile", "PATCH", {
        handle: "test-artist",
        avatar: "https://res.cloudinary.com/other/image/upload/profile.jpg",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "Upload a profile image to the configured Cloudinary account or use your Google photo.",
    });
    expect(users.updateOne).not.toHaveBeenCalled();
  });

  it("requires authentication before accepting artwork", async () => {
    authMock.mockResolvedValueOnce(null);

    const response = await createPost(
      jsonRequest("/api/posts", "POST", { caption: "Artwork" }),
    );

    expect(response.status).toBe(401);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("returns a clear not-found response for invalid shared artwork links", async () => {
    const response = await getPosts(
      new Request("http://localhost/api/posts?postId=invalid"),
    );

    expect(response.status).toBe(404);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("uses the current artist profile identity for artwork cards", async () => {
    authMock.mockResolvedValueOnce(null);
    const artistId = new ObjectId();
    const posts = {
      find: vi.fn(() => ({
        sort: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        toArray: vi.fn().mockResolvedValue([
          {
            _id: new ObjectId(),
            artistId: new ObjectId().toString(),
            userId: "artist-google-id",
            userName: "Old display name",
            userHandle: "old-handle",
            userImage: "https://example.com/old-avatar.jpg",
            caption: "A new piece",
            imageUrl: "https://example.com/artwork.jpg",
            tags: [],
            likes: 0,
            likedBy: [],
            comments: 0,
            createdAt: new Date(),
          },
        ]),
      })),
    };
    const users = {
      find: vi.fn(() => ({
        toArray: vi.fn().mockResolvedValue([
          {
            _id: artistId,
            googleId: "artist-google-id",
            name: "Current artist name",
            handle: "current-handle",
            image: "https://example.com/current-avatar.jpg",
            headline: "Illustrator",
          },
        ]),
      })),
    };
    const database = {
      collection: vi.fn((name: string) => (name === "posts" ? posts : users)),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await getPosts(new Request("http://localhost/api/posts"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject([
      {
        artistId: artistId.toString(),
        name: "Current artist name",
        handle: "@current-handle",
        role: "Illustrator",
        avatar: "https://example.com/current-avatar.jpg",
      },
    ]);
  });

  it("uses the current artist identity for existing comments", async () => {
    const postId = new ObjectId();
    const commentCursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([
        {
          _id: new ObjectId(),
          userId: "artist-2",
          userName: "Google Account Name",
          userHandle: "google-account",
          userImage: "https://example.com/google-avatar.jpg",
          text: "Beautiful work",
          createdAt: new Date(),
        },
      ]),
    };
    const authorCursor = {
      toArray: vi.fn().mockResolvedValue([
        {
          googleId: "artist-2",
          name: "Custom Artist Name",
          handle: "custom-artist",
          image: "https://example.com/custom-avatar.jpg",
        },
      ]),
    };
    const comments = { find: vi.fn(() => commentCursor) };
    const users = { find: vi.fn(() => authorCursor) };
    const posts = {
      findOne: vi.fn().mockResolvedValue({ userId: "artist-3" }),
    };
    const blocks = { findOne: vi.fn().mockResolvedValue(null) };
    const database = {
      collection: vi.fn((name: string) =>
        name === "comments"
          ? comments
          : name === "posts"
            ? posts
            : name === "blocks"
              ? blocks
              : users,
      ),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await getComments(
      new Request(`http://localhost/api/posts/${postId}/comments`),
      { params: Promise.resolve({ id: postId.toString() }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject([
      {
        name: "Custom Artist Name",
        handle: "@custom-artist",
        avatar: "https://example.com/custom-avatar.jpg",
      },
    ]);
  });

  it("uses the current artist identity for job applicants", async () => {
    const jobId = new ObjectId();
    const applicantId = new ObjectId();
    const jobs = {
      findOne: vi.fn().mockResolvedValue({ _id: jobId, userId: "artist-1" }),
    };
    const applicationCursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([
        {
          _id: new ObjectId(),
          userId: "artist-2",
          applicantName: "Google Account Name",
          applicantEmail: "artist@example.com",
          createdAt: new Date(),
        },
      ]),
    };
    const applications = { find: vi.fn(() => applicationCursor) };
    const applicantCursor = {
      project: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([
        {
          _id: applicantId,
          googleId: "artist-2",
          name: "Custom Artist Name",
          handle: "custom-artist",
          image: "https://example.com/custom-avatar.jpg",
        },
      ]),
    };
    const users = { find: vi.fn(() => applicantCursor) };
    const database = {
      collection: vi.fn((name: string) =>
        name === "jobs" ? jobs : name === "job_applications" ? applications : users,
      ),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await getJobApplications(
      new Request(`http://localhost/api/jobs/${jobId}/applications`),
      { params: Promise.resolve({ id: jobId.toString() }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject([
      {
        name: "Custom Artist Name",
        handle: "custom-artist",
        avatar: "https://example.com/custom-avatar.jpg",
      },
    ]);
  });

  it("marks only the selected activity notification as read", async () => {
    const notifications = {
      updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
    };
    const database = {
      collection: vi.fn(() => notifications),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await markNotificationRead(
      new Request("http://localhost/api/notifications/follow%3Aartist-2%3Aartist-1", {
        method: "PATCH",
      }),
      { params: Promise.resolve({ id: "follow:artist-2:artist-1" }) },
    );

    expect(response.status).toBe(200);
    expect(notifications.updateOne).toHaveBeenCalledWith(
      { _id: "follow:artist-2:artist-1", recipientId: "artist-1", readAt: null },
      { $set: { readAt: expect.any(Date) } },
    );
    expect(notifications.updateOne).toHaveBeenCalledTimes(1);
  });

  it("returns activity notifications with the total unread count", async () => {
    const notificationCursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([
        {
          _id: "follow:artist-2:artist-1",
          recipientId: "artist-1",
          actorId: "artist-2",
          type: "follow",
          subjectId: "artist-1",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          readAt: null,
        },
      ]),
    };
    const notifications = {
      find: vi.fn(() => notificationCursor),
      countDocuments: vi.fn().mockResolvedValue(3),
    };
    const actorCursor = {
      toArray: vi.fn().mockResolvedValue([
        {
          _id: new ObjectId(),
          googleId: "artist-2",
          name: "Custom Artist",
          handle: "custom-artist",
          image: "https://example.com/custom-avatar.jpg",
        },
      ]),
    };
    const users = { find: vi.fn(() => actorCursor) };
    const database = {
      collection: vi.fn((name: string) =>
        name === "notifications" ? notifications : users,
      ),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await getActivityNotifications();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      unreadCount: 3,
      notifications: [
        {
          id: "follow:artist-2:artist-1",
          type: "follow",
          actorName: "Custom Artist",
          actorHandle: "@custom-artist",
          actorAvatar: "https://example.com/custom-avatar.jpg",
          message: "started following you",
          read: false,
        },
      ],
    });
  });

  it("creates activity notifications once and skips self-notifications", async () => {
    const notifications = {
      updateOne: vi.fn().mockResolvedValue({ matchedCount: 0, upsertedCount: 1 }),
    };
    const database = {
      collection: vi.fn(() => notifications),
    };
    const db = database as never;

    await createActivityNotification(db, {
      type: "like",
      recipientId: "artist-1",
      actorId: "artist-2",
      subjectId: "post-1",
      postId: "post-1",
    });
    await createActivityNotification(db, {
      type: "like",
      recipientId: "artist-2",
      actorId: "artist-2",
      subjectId: "post-2",
      postId: "post-2",
    });

    expect(notifications.updateOne).toHaveBeenCalledTimes(1);
    expect(notifications.updateOne).toHaveBeenCalledWith(
      { _id: "like:artist-2:post-1" },
      {
        $setOnInsert: expect.objectContaining({
          type: "like",
          recipientId: "artist-1",
          actorId: "artist-2",
          subjectId: "post-1",
          postId: "post-1",
          readAt: null,
        }),
      },
      { upsert: true },
    );
  });

  it("requires authentication before loading direct messages", async () => {
    authMock.mockResolvedValueOnce(null);

    const response = await listMessages();

    expect(response.status).toBe(401);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("returns rich artwork details for messages already in a conversation", async () => {
    const threadId = new ObjectId();
    const artistId = new ObjectId();
    const postId = new ObjectId();
    const createdAt = new Date();
    const threads = {
      findOne: vi.fn().mockResolvedValue({
        _id: threadId,
        participantIds: ["artist-1", "artist-2"],
        updatedAt: createdAt,
      }),
      updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
    };
    const users = {
      findOne: vi.fn().mockResolvedValue({
        _id: artistId,
        googleId: "artist-2",
        name: "Recipient Artist",
        handle: "recipient-artist",
        image: "",
      }),
      find: vi.fn(() => ({
        toArray: vi.fn().mockResolvedValue([
          {
            googleId: "artist-1",
            name: "Custom Artist Name",
            handle: "custom-artist",
            image: "https://example.com/custom-avatar.jpg",
          },
        ]),
      })),
    };
    const messages = {
      find: vi.fn(() => ({
        sort: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        toArray: vi.fn().mockResolvedValue([
          {
            _id: new ObjectId(),
            senderId: "artist-1",
            senderName: "Google Account Name",
            senderHandle: "google-account",
            senderImage: "https://example.com/google-avatar.jpg",
            text: "Take a look at this.",
            sharedPostId: postId.toString(),
            createdAt,
          },
        ]),
      })),
    };
    const posts = {
      find: vi.fn(() => ({
        toArray: vi.fn().mockResolvedValue([
          {
            _id: postId,
            userId: "artist-1",
            userName: "Google Account Name",
            userHandle: "google-account",
            userImage: "https://example.com/google-avatar.jpg",
            imageUrl: "https://res.cloudinary.com/atelier/image/upload/work.jpg",
            caption: "A finished illustration",
            likes: 12,
            comments: 4,
          },
        ]),
      })),
    };
    const blocks = { findOne: vi.fn().mockResolvedValue(null) };
    const collections = { message_threads: threads, users, messages, posts, blocks };
    const database = {
      collection: vi.fn((name: keyof typeof collections) => collections[name]),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const response = await getConversation(
      new Request(`http://localhost/api/messages/${threadId}`),
      { params: Promise.resolve({ id: threadId.toString() }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      conversation: {
        id: threadId.toString(),
      },
      messages: [
        {
          senderName: "Custom Artist Name",
          senderHandle: "@custom-artist",
          senderImage: "https://example.com/custom-avatar.jpg",
          sharedArtwork: {
            id: postId.toString(),
            caption: "A finished illustration",
            artistName: "Custom Artist Name",
            artistHandle: "@custom-artist",
            artistAvatar: "https://example.com/custom-avatar.jpg",
            likes: 12,
            comments: 4,
          },
        },
      ],
    });
    expect(threads.updateOne).toHaveBeenCalledWith(
      { _id: threadId },
      { $pull: { unreadBy: "artist-1" } },
    );
    expect(threads.updateOne).toHaveBeenCalledWith(
      { _id: threadId },
      { $pull: { unreadBy: "artist-1" } },
    );
  });

  it("returns a first-login welcome state only once", async () => {
    const database = new MongoClient("mongodb://localhost").db("atelier");
    const profileCollection = database.collection("users");
    const profile = {
      _id: new ObjectId(),
      googleId: "artist-1",
      name: "Test Artist",
      email: "artist@example.com",
      handle: "test-artist",
      image: "",
      bio: "",
      location: "",
      website: "",
      skills: [],
      availableForWork: false,
      followerIds: [],
      welcomePending: true,
    };
    vi.spyOn(profileCollection, "findOneAndUpdate")
      .mockResolvedValueOnce(profile as never)
      .mockResolvedValueOnce(null);
    vi.spyOn(profileCollection, "findOne").mockResolvedValue(profile as never);
    vi.spyOn(database, "collection").mockReturnValue(profileCollection);
    vi.mocked(getDatabase).mockResolvedValue(database);

    const firstResponse = await getProfile();
    const returningResponse = await getProfile();

    expect(await firstResponse.json()).toMatchObject({ isNewUser: true });
    expect(await returningResponse.json()).toMatchObject({ isNewUser: false });
  });

  it("shows one artist profile for duplicate records sharing an email", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://configured.example/atelier");
    authMock.mockResolvedValueOnce({
      ...authenticatedSession,
      user: {
        ...authenticatedSession.user,
        email: "viewer@example.com",
      },
    });
    const database = new MongoClient("mongodb://localhost").db("atelier");
    const profileCollection = database.collection("users");
    const cursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([
        {
          _id: new ObjectId(),
          googleId: "creator-canonical",
          name: "Creator",
          handle: "creator-old",
          email: "creator@example.com",
          createdAt: new Date(1),
          updatedAt: new Date(2),
        },
        {
          _id: new ObjectId(),
          googleId: "creator-duplicate",
          name: "Creator",
          handle: "creator-new",
          email: "creator@example.com",
          createdAt: new Date(3),
          updatedAt: new Date(4),
        },
        {
          _id: new ObjectId(),
          googleId: "viewer-legacy",
          name: "Viewer",
          handle: "viewer-copy",
          email: "viewer@example.com",
        },
        {
          _id: new ObjectId(),
          googleId: "other-artist",
          name: "Other",
          handle: "other-artist",
          email: "other@example.com",
        },
      ]),
    };
    vi.spyOn(profileCollection, "find").mockReturnValue(cursor as never);
    vi.spyOn(database, "collection").mockReturnValue(profileCollection);
    vi.mocked(getDatabase).mockResolvedValue(database);

    const response = await listArtists(new Request("http://localhost/api/artists"));
    const body = await response.json();
    expect(response.status).toBe(200);
    const artists = body as Array<{ handle: string }>;

    expect(artists.map((artist) => artist.handle).sort()).toEqual([
      "@creator-old",
      "@other-artist",
    ]);
  });

  it("rejects empty direct messages before connecting to MongoDB", async () => {
    const response = await createMessage(
      jsonRequest("/api/messages", "POST", {
        recipientId: "artist-2",
        text: "   ",
      }),
    );

    expect(response.status).toBe(400);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("persists a shared-artwork message and exposes it as unread to the recipient", async () => {
    const recipientSession: Session = {
      ...authenticatedSession,
      user: {
        ...authenticatedSession.user,
        id: "artist-2",
        email: "recipient@example.com",
      },
    };
    authMock
      .mockResolvedValueOnce(authenticatedSession)
      .mockResolvedValueOnce(recipientSession);

    const recipientId = new ObjectId();
    const threadId = new ObjectId();
    const sender = {
      _id: new ObjectId(),
      googleId: "artist-1",
      name: "Test Artist",
      handle: "test-artist",
      image: "",
    };
    const recipient = {
      _id: recipientId,
      googleId: "artist-2",
      name: "Recipient Artist",
      handle: "recipient-artist",
      image: "",
    };
    type TestThread = {
      _id: ObjectId;
      participantKey: string;
      participantIds: string[];
      unreadBy: string[];
      lastMessage?: { senderId: string; text: string; createdAt: Date };
      createdAt: Date;
      updatedAt: Date;
    };
    let thread: TestThread | null = null;
    const users = {
      findOne: vi.fn(async (filter: { googleId?: string; _id?: ObjectId }) => {
        if (filter.googleId === sender.googleId) return sender;
        if (filter._id?.equals(recipientId)) return recipient;
        return null;
      }),
      find: vi.fn(() => ({
        toArray: vi.fn().mockResolvedValue([sender]),
      })),
    };
    const threads = {
      createIndex: vi.fn().mockResolvedValue("participantKey_1"),
      updateOne: vi.fn(async (_filter: unknown, update: Record<string, unknown>) => {
        if (update.$setOnInsert) {
          thread = { ...(update.$setOnInsert as Omit<TestThread, "_id">), _id: threadId };
        } else if (thread && update.$set && update.$addToSet) {
          const addToSet = update.$addToSet as { unreadBy: string };
          thread = {
            ...thread,
            ...(update.$set as Pick<TestThread, "lastMessage" | "updatedAt">),
            unreadBy: [...new Set([...thread.unreadBy, addToSet.unreadBy])],
          };
        }
        return { matchedCount: 1, upsertedCount: 0 };
      }),
      findOne: vi.fn(async () => thread),
      find: vi.fn(() => ({
        sort: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        toArray: vi.fn(async () => (thread ? [thread] : [])),
      })),
    };
    const insertedMessageId = new ObjectId();
    const sharedPostId = new ObjectId();
    const posts = {
      findOne: vi.fn().mockResolvedValue({
        userName: "Illustrator",
        userHandle: "illustrator",
        userImage: "https://res.cloudinary.com/atelier/image/upload/avatar.jpg",
        imageUrl: "https://res.cloudinary.com/atelier/image/upload/artwork.jpg",
        caption: "A colorful study",
        likes: 8,
        comments: 3,
      }),
    };
    const messages = {
      createIndex: vi.fn().mockResolvedValue("threadId_1_createdAt_-1"),
      insertOne: vi.fn().mockResolvedValue({ insertedId: insertedMessageId }),
    };
    const blocks = {
      findOne: vi.fn().mockResolvedValue(null),
      find: vi.fn(() => ({ toArray: vi.fn().mockResolvedValue([]) })),
    };
    const collections = { users, message_threads: threads, messages, posts, blocks };
    const database = {
      collection: vi.fn((name: keyof typeof collections) => collections[name]),
    };
    vi.mocked(getDatabase).mockResolvedValue(database as never);

    const sendResponse = await createMessage(
      jsonRequest("/api/messages", "POST", {
        recipientId: recipientId.toString(),
        text: "Hello from Atelier",
        sharedPostId: sharedPostId.toString(),
      }),
    );
    const sent = await sendResponse.json();
    const inboxResponse = await listMessages();
    const inbox = await inboxResponse.json();

    expect(sendResponse.status).toBe(201);
    expect(sent).toMatchObject({
      threadId: threadId.toString(),
      message: {
        id: insertedMessageId.toString(),
        text: "Hello from Atelier",
        sharedArtwork: {
          id: sharedPostId.toString(),
          caption: "A colorful study",
          artistName: "Illustrator",
          artistHandle: "@illustrator",
          likes: 8,
          comments: 3,
        },
      },
    });
    expect(threads.updateOne).toHaveBeenLastCalledWith(
      { _id: threadId },
      expect.objectContaining({ $addToSet: { unreadBy: "artist-2" } }),
    );
    expect(inboxResponse.status).toBe(200);
    expect(inbox).toMatchObject([
      { artistId: sender._id.toString(), lastMessage: "Hello from Atelier", unread: true },
    ]);
  });

  it("requires authentication before creating a market listing", async () => {
    authMock.mockResolvedValueOnce(null);

    const response = await createMarketListing(
      jsonRequest("/api/market", "POST", {}),
    );

    expect(response.status).toBe(401);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("rejects market listings without a portfolio post", async () => {
    const response = await createMarketListing(
      jsonRequest("/api/market", "POST", {
        title: "Print",
        price: "$20",
        kind: "Print",
      }),
    );

    expect(response.status).toBe(400);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("requires authentication before closing a job listing", async () => {
    authMock.mockResolvedValueOnce(null);

    const response = await closeJobListing(
      jsonRequest("/api/jobs/507f1f77bcf86cd799439011", "PATCH", {
        status: "closed",
      }),
      { params: Promise.resolve({ id: "507f1f77bcf86cd799439011" }) },
    );

    expect(response.status).toBe(401);
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("returns an explicit setup response when MongoDB is not configured", async () => {
    vi.stubEnv("MONGODB_URI", "");

    const response = await listArtists(
      new Request("http://localhost/api/artists"),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: "MongoDB is not configured. Add MONGODB_URI to .env.local.",
    });
    expect(auth).not.toHaveBeenCalled();
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("reports MongoDB as available only after a successful ping", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://configured.example/atelier");
    vi.stubEnv("AUTH_GOOGLE_ID", "client-id");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "client-secret");
    vi.stubEnv("AUTH_SECRET", "auth-secret");
    vi.stubEnv("AUTH_URL", "https://atelier.example");
    vi.stubEnv("NODE_ENV", "production");
    const database = new MongoClient("mongodb://localhost").db("atelier");
    const ping = vi.spyOn(database, "command").mockResolvedValue({ ok: 1 });
    vi.mocked(getDatabase).mockResolvedValue(database);

    const response = await getStatus();
    const result = await response.json();

    expect(result).toMatchObject({
      database: true,
      databaseConfigured: true,
      googleAuth: true,
    });
    expect(ping).toHaveBeenCalledWith({ ping: 1 });
  });

  it("does not report production Google sign-in as ready without a trusted host", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://configured.example/atelier");
    vi.stubEnv("AUTH_GOOGLE_ID", "client-id");
    vi.stubEnv("AUTH_GOOGLE_SECRET", "client-secret");
    vi.stubEnv("AUTH_SECRET", "auth-secret");
    vi.stubEnv("AUTH_URL", "");
    vi.stubEnv("AUTH_TRUST_HOST", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("CF_PAGES", "");
    vi.stubEnv("NODE_ENV", "production");
    const database = new MongoClient("mongodb://localhost").db("atelier");
    vi.spyOn(database, "command").mockResolvedValue({ ok: 1 });
    vi.mocked(getDatabase).mockResolvedValue(database);

    const response = await getStatus();
    const result = await response.json();

    expect(result.googleAuth).toBe(false);
  });

  it("reports configured but unreachable MongoDB without exposing connection details", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://configured.example/atelier");
    vi.mocked(getDatabase).mockRejectedValue(new Error("private connection detail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await getStatus();
    const result = await response.json();

    expect(result).toMatchObject({
      database: false,
      databaseConfigured: true,
    });
    expect(JSON.stringify(result)).not.toContain("private connection detail");
    expect(log).toHaveBeenCalledWith(
      "GET /api/status could not verify MongoDB connectivity",
      "Error",
    );
  });
});
