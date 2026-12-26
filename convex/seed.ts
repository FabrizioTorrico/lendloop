/**
 * Optional, idempotent demo seed & cleanup mutations for local evaluation.
 *
 * Usage:
 *   npm run seed         -> Inserts realistic neighbors, 6 tools, 3 loans (including 1 overdue), and automation events.
 *   npm run seed:clear   -> Removes ONLY seeded demo records (`seed_demo_*`), leaving real Clerk users untouched.
 */
import { internalMutation } from "./_generated/server";
import { buildRequestIdempotencyKey } from "./lib/loanRules";

const SEED_PREFIX = "seed_demo_";

function utcDateOffset(daysDelta: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + daysDelta);
  return dt.toISOString().slice(0, 10);
}

export const seedDemoData = internalMutation({
  args: {},
  handler: async (ctx) => {
    // Idempotency guard: if demo users already exist, do not duplicate records.
    const existingSeedUser = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", `${SEED_PREFIX}clara`))
      .unique();

    if (existingSeedUser) {
      return {
        ok: true,
        skipped: true,
        message:
          "Demo data already exists. Run `npm run seed:clear` first if you want a fresh re-seed.",
      };
    }

    const now = Date.now();
    const hourMs = 3_600_000;

    // 1. Seed 3 demo neighbors (no emails stored — consistent with data minimization)
    const claraId = await ctx.db.insert("users", {
      clerkId: `${SEED_PREFIX}clara`,
      displayName: "Clara M.",
      role: "user",
      isTrustedLender: true,
      createdAt: now - 72 * hourMs,
    });

    const mateoId = await ctx.db.insert("users", {
      clerkId: `${SEED_PREFIX}mateo`,
      displayName: "Mateo R.",
      role: "user",
      isTrustedLender: false,
      createdAt: now - 60 * hourMs,
    });

    const elenaId = await ctx.db.insert("users", {
      clerkId: `${SEED_PREFIX}elena`,
      displayName: "Elena V.",
      role: "user",
      isTrustedLender: true,
      createdAt: now - 48 * hourMs,
    });

    // 2. Seed 6 tools across categories (4 available, 2 currently on approved loans)
    const drillId = await ctx.db.insert("tools", {
      ownerId: claraId,
      name: "18V Brushless Cordless Drill",
      category: "power_tools",
      condition: "like_new",
      description:
        "Includes two charged lithium batteries, charger, and a 24-piece wood/masonry bit kit.",
      isArchived: false,
      createdAt: now - 40 * hourMs,
      updatedAt: now - 40 * hourMs,
    });

    await ctx.db.insert("tools", {
      ownerId: elenaId,
      name: "Electric Pressure Washer (2000 PSI)",
      category: "garden",
      condition: "good",
      description:
        "Ideal for patios, decks, and siding. Comes with 15° and 40° nozzles plus 25ft hose.",
      isArchived: false,
      createdAt: now - 36 * hourMs,
      updatedAt: now - 36 * hourMs,
    });

    await ctx.db.insert("tools", {
      ownerId: claraId,
      name: "4-Person Waterproof Dome Tent",
      category: "camping",
      condition: "good",
      description:
        "Easy 10-minute setup with aluminum poles, rainfly, and ground tarp included.",
      isArchived: false,
      createdAt: now - 30 * hourMs,
      updatedAt: now - 30 * hourMs,
    });

    await ctx.db.insert("tools", {
      ownerId: mateoId,
      name: "Heavy-Duty Stand Mixer (5 Qt)",
      category: "kitchen",
      condition: "like_new",
      description:
        "Comes with stainless bowl, dough hook, flat beater, and wire whisk.",
      isArchived: false,
      createdAt: now - 24 * hourMs,
      updatedAt: now - 24 * hourMs,
    });

    // Active (on-time) approved loan tool
    const sawId = await ctx.db.insert("tools", {
      ownerId: elenaId,
      name: "7-1/4 in. Circular Saw",
      category: "power_tools",
      condition: "good",
      description:
        "Corded circular saw with 24-tooth carbide framing blade and rip fence.",
      isArchived: false,
      createdAt: now - 20 * hourMs,
      updatedAt: now - 20 * hourMs,
    });

    // Overdue approved loan tool (for instant testing of n8n Workflow 02: Overdue Reminders!)
    const jackId = await ctx.db.insert("tools", {
      ownerId: claraId,
      name: "3-Ton Low-Profile Floor Jack",
      category: "automotive",
      condition: "good",
      description:
        "Hydraulic steel floor jack with rubber saddle pad; pair of jack stands available on request.",
      isArchived: false,
      createdAt: now - 96 * hourMs,
      updatedAt: now - 96 * hourMs,
    });

    // 3. Seed 3 realistic loans: 1 pending, 1 active on-time, 1 overdue (due 2 days ago)
    const pendingLoanId = await ctx.db.insert("loans", {
      toolId: drillId,
      ownerId: claraId,
      borrowerId: mateoId,
      startDate: utcDateOffset(1),
      endDate: utcDateOffset(3),
      note: "Hanging floating shelves in the living room this weekend.",
      status: "pending",
      version: 1,
      createdAt: now - 3 * hourMs,
      updatedAt: now - 3 * hourMs,
    });

    const activeLoanId = await ctx.db.insert("loans", {
      toolId: sawId,
      ownerId: elenaId,
      borrowerId: mateoId,
      startDate: utcDateOffset(0),
      endDate: utcDateOffset(2),
      note: "Cutting cedar boards for a raised garden bed.",
      status: "approved",
      version: 2,
      createdAt: now - 14 * hourMs,
      updatedAt: now - 12 * hourMs,
    });

    const overdueLoanId = await ctx.db.insert("loans", {
      toolId: jackId,
      ownerId: claraId,
      borrowerId: mateoId,
      startDate: utcDateOffset(-5),
      endDate: utcDateOffset(-2), // 2 days overdue -> picked up immediately by Workflow 02!
      note: "Rotating winter tires in the driveway.",
      status: "approved",
      version: 2,
      createdAt: now - 120 * hourMs,
      updatedAt: now - 118 * hourMs,
    });

    // 4. Seed initial automation activity events so the Bonus UI displays immediately
    await ctx.db.insert("automationEvents", {
      idempotencyKey: buildRequestIdempotencyKey(
        pendingLoanId,
        "request_created",
        1
      ),
      loanId: pendingLoanId,
      workflow: "request_notification",
      eventType: "request_created",
      status: "logged",
      summary: "Notification logged for lender (request created)",
      createdAt: now - 3 * hourMs,
    });

    await ctx.db.insert("automationEvents", {
      idempotencyKey: buildRequestIdempotencyKey(
        activeLoanId,
        "request_approved",
        2
      ),
      loanId: activeLoanId,
      workflow: "request_notification",
      eventType: "request_approved",
      status: "logged",
      summary: "Notification logged for borrower (request approved)",
      createdAt: now - 12 * hourMs,
    });

    await ctx.db.insert("automationEvents", {
      idempotencyKey: buildRequestIdempotencyKey(
        overdueLoanId,
        "request_approved",
        2
      ),
      loanId: overdueLoanId,
      workflow: "request_notification",
      eventType: "request_approved",
      status: "logged",
      summary: "Notification logged for borrower (request approved)",
      createdAt: now - 118 * hourMs,
    });

    return {
      ok: true,
      skipped: false,
      seeded: {
        users: 3,
        tools: 6,
        availableOnPublicBoard: 4,
        loans: 3,
        overdueLoanId,
      },
    };
  },
});

/**
 * Removes ONLY records created by `seedDemoData` (`clerkId` starting with `seed_demo_`),
 * preserving any real Clerk users and their listings/loans.
 */
export const clearDemoData = internalMutation({
  args: {},
  handler: async (ctx) => {
    const allUsers = await ctx.db.query("users").collect();
    const demoUserIds = new Set(
      allUsers
        .filter((u) => u.clerkId.startsWith(SEED_PREFIX))
        .map((u) => u._id)
    );

    if (demoUserIds.size === 0) {
      return { ok: true, deleted: { users: 0, tools: 0, loans: 0, events: 0 } };
    }

    const allTools = await ctx.db.query("tools").collect();
    const demoTools = allTools.filter((t) => demoUserIds.has(t.ownerId));
    const demoToolIds = new Set(demoTools.map((t) => t._id));

    const allLoans = await ctx.db.query("loans").collect();
    const demoLoans = allLoans.filter(
      (l) =>
        demoUserIds.has(l.ownerId) ||
        demoUserIds.has(l.borrowerId) ||
        demoToolIds.has(l.toolId)
    );
    const demoLoanIds = new Set(demoLoans.map((l) => l._id));

    const allEvents = await ctx.db.query("automationEvents").collect();
    const demoEvents = allEvents.filter((e) => demoLoanIds.has(e.loanId));

    for (const ev of demoEvents) await ctx.db.delete(ev._id);
    for (const loan of demoLoans) await ctx.db.delete(loan._id);
    for (const tool of demoTools) await ctx.db.delete(tool._id);
    for (const u of allUsers) {
      if (demoUserIds.has(u._id)) await ctx.db.delete(u._id);
    }

    return {
      ok: true,
      deleted: {
        users: demoUserIds.size,
        tools: demoTools.length,
        loans: demoLoans.length,
        events: demoEvents.length,
      },
    };
  },
});
