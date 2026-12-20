import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { getDatabase } from "@/lib/mongodb";
import type { ObjectId } from "mongodb";

type UserDocument = {
  _id: ObjectId;
  googleId: string;
  email: string;
  emailNormalized?: string;
  name: string;
  googleName?: string;
  image?: string;
  googleImage?: string;
  handle: string;
  bio?: string;
  location?: string;
  skills?: string[];
  availableForWork?: boolean;
  followerIds?: string[];
  createdAt?: Date;
};

function isDuplicateKeyError(error: unknown) {
  return (
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === 11000
  );
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const googleCredentials =
  process.env.MONGODB_URI &&
  process.env.AUTH_GOOGLE_ID &&
  process.env.AUTH_GOOGLE_SECRET &&
  process.env.AUTH_SECRET;

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: googleCredentials
    ? [
        Google({
          clientId: process.env.AUTH_GOOGLE_ID!,
          clientSecret: process.env.AUTH_GOOGLE_SECRET!,
        }),
      ]
    : [],
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt" },
  callbacks: {
    async signIn({ user }) {
      if (!process.env.MONGODB_URI || !user.id || !user.email) return false;
      const users = (await getDatabase()).collection<UserDocument>("users");
      await users.createIndex({ googleId: 1 }, { unique: true });
      await users.createIndex({ handle: 1 }, { unique: true });
      await users.createIndex(
        { emailNormalized: 1 },
        {
          unique: true,
          partialFilterExpression: { emailNormalized: { $type: "string" } },
        },
      );

      const email = user.email.trim();
      const emailNormalized = email.toLowerCase();
      const existing = await users.findOne({ emailNormalized }) ??
        await users
          .find({ email: { $regex: `^${escapeRegex(emailNormalized)}$`, $options: "i" } })
          .sort({ createdAt: 1, _id: 1 })
          .limit(1)
          .next() ??
        await users.findOne({ googleId: user.id });
      const now = new Date();

      if (existing) {
        const hasCustomName =
          existing.name !== (existing.googleName ?? user.name ?? existing.name);
        const hasCustomImage =
          Boolean(existing.image) &&
          existing.image !== (existing.googleImage ?? user.image ?? existing.image);
        await users.updateOne(
          { _id: existing._id },
          {
            $set: {
              email,
              emailNormalized,
              name: hasCustomName ? existing.name : user.name ?? existing.name ?? "Artist",
              googleName: user.name ?? "",
              image: hasCustomImage ? existing.image : user.image ?? existing.image ?? "",
              googleImage: user.image ?? existing.googleImage ?? "",
              updatedAt: now,
            },
          },
        );
        return true;
      }

      const baseHandle =
        user.name?.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20) || "artist";
      const suffix = user.id.replace(/[^a-z0-9]/gi, "").slice(-5).toLowerCase() || "member";
      try {
        await users.updateOne(
          { emailNormalized },
          {
            $set: {
              email,
              name: user.name ?? "Artist",
              googleName: user.name ?? "Artist",
              image: user.image ?? "",
              googleImage: user.image ?? "",
              updatedAt: now,
            },
            $setOnInsert: {
              googleId: user.id,
              handle: `${baseHandle}-${suffix}`,
              bio: "",
              location: "",
              skills: [],
              availableForWork: false,
              followerIds: [],
              welcomePending: true,
              createdAt: now,
            },
          },
          { upsert: true },
        );
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        const concurrentProfile = await users.findOne({ emailNormalized });
        if (!concurrentProfile) throw error;
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email) {
        const emailNormalized = user.email.trim().toLowerCase();
        const canonicalProfile = await (await getDatabase())
          .collection<UserDocument>("users")
          .findOne({ emailNormalized });
        if (canonicalProfile?.googleId) {
          token.sub = canonicalProfile.googleId;
        }
      } else if (user?.id) {
        token.sub = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
