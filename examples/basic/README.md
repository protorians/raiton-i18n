**English** | [Français](./README.fr.md)

# Basic i18n example

```ts
import {MemoryI18nAdapter, createI18nKernel} from "@raiton/i18n"

const kernel = await createI18nKernel(
  {defaultLocale: "fr", supportedLocales: ["fr", "en"], fallback: {fr: [], en: ["fr"]}},
  {adapter: new MemoryI18nAdapter()},
)

await kernel.catalog.publish({
  namespace: "app",
  locale: "fr",
  messages: [{key: "inbox", value: "{count, plural, one {# message} other {# messages}}"}],
})

const negotiation = await kernel.negotiation.negotiate({acceptLanguage: "en-US,en;q=0.9"})
const rendered = await kernel.translations.translate("inbox", {
  locale: negotiation.locale,
  namespace: "app",
  variables: {count: 2},
})

console.log(rendered.value)
```
