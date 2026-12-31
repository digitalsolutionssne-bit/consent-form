const APP_ENV = "Prod"; // "Dev" in consent-form-dev repo, "Prod" in consent-form repo
const APP_VERSION = "1.0.0"; // Auto-stamped with git SHA during deployment

const CONFIG = {
  Dev: {
    GAS_URL: "https://script.google.com/macros/s/AKfycbwdkgLnUfldUX0MG7Ig089-4myFQdTxibVFMhQ2uJsM0yFo_qDxi_6AqsqRQXOim4or/exec",
    WORKER_URL: "https://consent-form-dev.digitalsolutionssne.workers.dev",
    ROOT_FOLDER_ID: "1a7JojleKBSkOo0bwXmpTp5gOWxex5sEp",
    PRIMARY_URL: "https://consent-form-dev.ai.studio/",
    SECONDARY_URL: "https://digitalsolutionssne-bit.github.io/consent-form-dev/"
  },
  Prod: {
    GAS_URL: "https://script.google.com/macros/s/AKfycbzAitmUHJbBWpwwQVlJWZMQS6BUVbiWT7KNEls9ZlKQwcnx5yEcpDT8no3n6zuS7RGQ/exec",
    WORKER_URL: "https://consent-form.digitalsolutionssne.workers.dev",
    ROOT_FOLDER_ID: "1bQq5Ae_gzrbUw9PjZHVw7aD3L3139-Nq",
    PRIMARY_URL: "https://consent-form.ai.studio/",
    SECONDARY_URL: "https://digitalsolutionssne-bit.github.io/consent-form/"
  }
};

const GAS_URL = CONFIG[APP_ENV].GAS_URL;
const WORKER_URL = CONFIG[APP_ENV].WORKER_URL;
const ROOT_FOLDER_ID = CONFIG[APP_ENV].ROOT_FOLDER_ID;
const PRIMARY_URL = CONFIG[APP_ENV].PRIMARY_URL;
const SECONDARY_URL = CONFIG[APP_ENV].SECONDARY_URL;

if (typeof globalThis !== "undefined") {
  globalThis.CONSENT_CONFIG = {
    APP_ENV: APP_ENV,
    APP_VERSION: APP_VERSION,
    GAS_URL: GAS_URL,
    WORKER_URL: WORKER_URL,
    ROOT_FOLDER_ID: ROOT_FOLDER_ID,
    PRIMARY_URL: PRIMARY_URL,
    SECONDARY_URL: SECONDARY_URL,
    CONFIG: CONFIG
  };
}
