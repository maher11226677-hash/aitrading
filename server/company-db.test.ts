import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyAudit, technicalReviewReports } from "../drizzle/schema";
import type { TechnicalReviewPayload } from "../shared/technical-review";

const { getDb } = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./db", () => ({ getDb }));
import { listTechnicalReviewReports, markTechnicalReviewReportReviewed, saveTechnicalReviewReport } from "./company-db";

const payload: TechnicalReviewPayload = {
  schemaVersion: 1,
  symbol: "XAUUSD",
  source: "MT4_DEMO_EA",
  sourceStatus: "disconnected_or_stale",
  sourceTime: null,
  receivedAt: null,
  analysisFresh: false,
  candleQuality: [],
  priceStructure: [],
  limits: ["مصدر Demo واحد"],
  reviewOnly: true,
};

beforeEach(() => vi.clearAllMocks());

describe("technical review persistence", () => {
  it("writes a report and a genuine submission audit event in one transaction", async () => {
    const inserts: Array<{ table: unknown; values: Record<string, unknown> }> = [];
    const tx = {
      insert: (table: unknown) => ({ values: async (values: Record<string, unknown>) => { inserts.push({ table, values }); } }),
    };
    getDb.mockResolvedValue({ transaction: (callback: (transaction: unknown) => unknown) => callback(tx) });

    const id = await saveTechnicalReviewReport(17, payload);

    expect(id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(inserts).toHaveLength(2);
    expect(inserts[0].table).toBe(technicalReviewReports);
    expect(inserts[0].values).toMatchObject({ id, ownerUserId: 17, symbol: "XAUUSD", reviewerEmployeeId: "risk", status: "pending_review", source: "MT4_DEMO_EA", sourceTime: null, receivedAt: null, payload });
    expect(inserts[1].table).toBe(companyAudit);
    expect(inserts[1].values).toMatchObject({ userId: 17, action: "TECHNICAL_REPORT_SUBMITTED" });
  });

  it("queries report rows for the specified owner only and caps the queue", async () => {
    const rows = [{ id: "unit-report" }];
    const query: Record<string, unknown> = {};
    const builder: Record<string, unknown> = {};
    builder.from = vi.fn(() => builder);
    builder.where = vi.fn(() => builder);
    builder.orderBy = vi.fn(() => builder);
    builder.limit = vi.fn(async (limit: number) => { query.limit = limit; return rows; });
    const select = vi.fn(() => builder);
    getDb.mockResolvedValue({ select });

    await expect(listTechnicalReviewReports(23)).resolves.toBe(rows);
    expect(select).toHaveBeenCalledOnce();
    expect(query.limit).toBe(50);
    expect(builder.where).toHaveBeenCalledOnce();
  });

  it("only changes an owner-scoped pending report and records one review event", async () => {
    const inserts: Array<{ table: unknown; values: Record<string, unknown> }> = [];
    const tx = {
      update: (table: unknown) => ({ set: vi.fn(() => ({ where: async () => [{ affectedRows: table === technicalReviewReports ? 1 : 0 }] })) }),
      insert: (table: unknown) => ({ values: async (values: Record<string, unknown>) => { inserts.push({ table, values }); } }),
    };
    getDb.mockResolvedValue({ transaction: (callback: (transaction: unknown) => unknown) => callback(tx) });

    await expect(markTechnicalReviewReportReviewed(17, "unit-report")).resolves.toBe(true);
    expect(inserts).toHaveLength(1);
    expect(inserts[0].table).toBe(companyAudit);
    expect(inserts[0].values).toMatchObject({ userId: 17, action: "TECHNICAL_REPORT_REVIEWED" });
  });

  it("does not write an audit event when the report is absent, not owned, or no longer pending", async () => {
    const inserts: unknown[] = [];
    const tx = {
      update: () => ({ set: () => ({ where: async () => [{ affectedRows: 0 }] }) }),
      insert: (table: unknown) => ({ values: async (values: unknown) => { inserts.push({ table, values }); } }),
    };
    getDb.mockResolvedValue({ transaction: (callback: (transaction: unknown) => unknown) => callback(tx) });

    await expect(markTechnicalReviewReportReviewed(42, "foreign-or-reviewed")).resolves.toBe(false);
    expect(inserts).toEqual([]);
  });
});
