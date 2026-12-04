import {randomUUID} from "node:crypto"
import type {I18nAdapter, I18nAuditEntry, I18nEventContext} from "../types.ts"

export interface AuditInput {
  action: string
  resource: string
  resourceId?: string
  outcome?: I18nAuditEntry["outcome"]
  detail?: Record<string, unknown>
  context?: I18nEventContext
}

/** Append-only audit trail used by CQRS, HTTP, MCP and the CLI. */
export class I18nAuditService {
  constructor(
    private readonly adapter: I18nAdapter,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async record(input: AuditInput): Promise<I18nAuditEntry> {
    const entry: I18nAuditEntry = {
      id: randomUUID(),
      tenantId: input.context?.tenantId,
      action: input.action,
      actorId: input.context?.actorId,
      correlationId: input.context?.correlationId,
      resource: input.resource,
      resourceId: input.resourceId,
      outcome: input.outcome ?? "success",
      detail: input.detail,
      createdAt: new Date(this.now()).toISOString(),
    }
    await this.adapter.appendAudit(entry)
    return entry
  }
}
