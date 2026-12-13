import { defineConfig } from "cf/config"

export default defineConfig({
  worker: {
    name: "kvv-tin-codes",
    compatibilityDate: "2026-10-01",
    workersDev: false,
    previewUrls: false,
    domains: [{hostname: "kvv.tin.codes", production: true, previews: false}],
    observability: {enabled: false}
  }
})
