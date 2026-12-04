import type {I18nModuleHooks} from "../types.ts"

/** Registry of optional module hooks. Hooks never replace core logic. */
export class I18nHookRegistry {
  private readonly hooks = new Set<I18nModuleHooks>()

  register(hooks: I18nModuleHooks): () => void {
    this.hooks.add(hooks)
    return () => this.hooks.delete(hooks)
  }

  list(): I18nModuleHooks[] {
    return [...this.hooks]
  }

  async missing(input: Parameters<NonNullable<I18nModuleHooks["onMissing"]>>[0]): Promise<void> {
    for (const hook of this.hooks) await hook.onMissing?.(input)
  }

  async catalogPublished(catalog: Parameters<NonNullable<I18nModuleHooks["onCatalogPublished"]>>[0]): Promise<void> {
    for (const hook of this.hooks) await hook.onCatalogPublished?.(catalog)
  }
}
