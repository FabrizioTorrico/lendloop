import { ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import { deriveSafeDisplayName, parseAdminEmails } from "./lib/loanRules";

/**
 * Syncs the authenticated Clerk user into Convex `users`.
 * - Never accepts role, email, or trust flags from client arguments.
 * - Evaluates verified email transiently against `ADMIN_EMAILS` (never persists email).
 * - Symmetrically derives `role` on every sync so removing an email from `ADMIN_EMAILS` revokes admin access.
 */
export const syncCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError("UNAUTHENTICATED");
    }

    const adminEmails = parseAdminEmails(process.env.ADMIN_EMAILS);
    const verifiedEmail =
      identity.emailVerified === true && typeof identity.email === "string"
        ? identity.email.trim().toLowerCase()
        : null;
    const role: "admin" | "user" =
      verifiedEmail && adminEmails.has(verifiedEmail) ? "admin" : "user";

    const displayName = deriveSafeDisplayName({
      givenName: identity.givenName,
      name: identity.name,
      nickname: identity.nickname,
      subject: identity.subject,
    });

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (existing) {
      if (existing.role !== role || existing.displayName !== displayName) {
        await ctx.db.patch(existing._id, { role, displayName });
      }
      return {
        _id: existing._id,
        displayName,
        role,
        isTrustedLender: existing.isTrustedLender,
      };
    }

    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      displayName,
      role,
      isTrustedLender: false,
      createdAt: Date.now(),
    });

    return {
      _id: userId,
      displayName,
      role,
      isTrustedLender: false,
    };
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!user) return null;

    return {
      _id: user._id,
      displayName: user.displayName,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});
