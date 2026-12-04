import type {I18nConfig} from "./types.ts"

export interface I18nJobDefinition {
  name: string
  queue: string
  description: string
  deduplicationKey: string
  retry: {attempts: number; backoffMs: number}
  dlq: boolean
  timeoutMs: number
  schedule: string | null
}

/**
 * Job descriptors consumed by the host Raiton queue. The module never
 * implements a queue: it declares names, deduplication keys, retries and DLQ
 * semantics, and the host applies its own outbox and retry policy.
 */
export const I18N_JOBS: readonly I18nJobDefinition[] = [
  {
    name: "i18n.catalog.sync",
    queue: "i18n",
    description: "Synchronise les catalogues depuis le stockage ou un TMS autorisé.",
    deduplicationKey: "i18n:catalog:sync:{namespace}:{locale}",
    retry: {attempts: 5, backoffMs: 30_000},
    dlq: true,
    timeoutMs: 120_000,
    schedule: "0 * * * *",
  },
  {
    name: "i18n.ci.check",
    queue: "i18n",
    description: "Détecte les clés manquantes, invalides ou obsolètes.",
    deduplicationKey: "i18n:ci:check:{tenantId}:{period}",
    retry: {attempts: 3, backoffMs: 10_000},
    dlq: true,
    timeoutMs: 300_000,
    schedule: "0 6 * * *",
  },
  {
    name: "i18n.override.cleanup",
    queue: "i18n",
    description: "Désactive les surcharges expirées sans supprimer les preuves.",
    deduplicationKey: "i18n:override:cleanup:{tenantId}:{date}",
    retry: {attempts: 3, backoffMs: 60_000},
    dlq: true,
    timeoutMs: 120_000,
    schedule: "0 3 * * *",
  },
  {
    name: "i18n.cache.warm",
    queue: "i18n",
    description: "Préchauffe les catalogues actifs selon leur politique de chargement.",
    deduplicationKey: "i18n:cache:warm:{namespace}:{locale}:{version}",
    retry: {attempts: 2, backoffMs: 10_000},
    dlq: false,
    timeoutMs: 60_000,
    schedule: null,
  },
]

export interface I18nJobPlan {
  jobs: I18nJobDefinition[]
  queues: string[]
  outbox: boolean
}

export function planI18nJobs(config: I18nConfig): I18nJobPlan {
  const enabled = new Set(config.capabilities)
  const jobs = I18N_JOBS.filter(job => {
    if (job.name.startsWith("i18n.ci.")) return enabled.has("ci")
    if (job.name.startsWith("i18n.override.")) return enabled.has("tenant-overrides")
    return enabled.has("catalogs")
  })
  return {
    jobs: jobs.map(job => ({...job, retry: {...job.retry}})),
    queues: [...new Set(jobs.map(job => job.queue))],
    outbox: enabled.has("tenant-overrides"),
  }
}
