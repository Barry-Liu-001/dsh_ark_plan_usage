/**
 * dsh-ark-plan-usage — host (Node) entry.
 *
 * Registers a Typert Remote service (`arkPlanUsage`) that the browser sidebar
 * panel calls through the api-gateway RPC channel. The service shells out to
 * the local `arkcli` (the same data source the ark-5h-prompt zsh widget uses),
 * keeps a 5-minute in-memory cache, and degrades to stale data or a structured
 * error instead of throwing across the RPC boundary.
 *
 * Business result envelope (JSON-safe, passed through verbatim by src-json):
 *   { ok: true, viewer, item, fetchedAt, stale, cached? }
 *   { ok: true, ..., stale: true, warning: { code, message } }
 *   { ok: false, error: { code, message } }
 *
 * @module dsh-ark-plan-usage
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes, matching the zsh widget
const ARKCLI_TIMEOUT_MS = 20_000;
const ARKCLI_LOGIN_TIMEOUT_MS = 5 * 60 * 1000; // browser SSO needs a human; allow 5 minutes

/** Resolve the arkcli executable: explicit env override, common paths, then PATH. */
function resolveArkcli() {
  const fromEnv = process.env.ARK_PLAN_USAGE_ARKCLI || process.env.ARKCLI_BIN;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const home = process.env.HOME || "";
  const candidates = [
    "/opt/homebrew/bin/arkcli",
    "/usr/local/bin/arkcli",
    join(home, ".local/bin/arkcli"),
    "/usr/bin/arkcli",
    "/bin/arkcli",
  ];
  for (const candidate of candidates) {
    try {
      if (candidate && existsSync(candidate)) return candidate;
    } catch {
      // ignore stat errors; fall through
    }
  }
  return "arkcli";
}

/**
 * Run `arkcli usage balance --type plan --format json`.
 * Never rejects — failures fold into the { ok: false } envelope.
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ ok: true, value: object } | { ok: false, error: { code: string, message: string } }>}
 */
function runArkcliUsage(signal) {
  return new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let stdout = "";
    let stderr = "";

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    let child;
    try {
      child = spawn(resolveArkcli(), ["usage", "balance", "--type", "plan", "--format", "json"], {
        stdio: ["ignore", "pipe", "pipe"],
        env: process.env,
      });
    } catch (error) {
      finish({ ok: false, error: { code: "spawn-failed", message: error instanceof Error ? error.message : String(error) } });
      return;
    }

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGTERM");
      } catch {
        // already gone
      }
    }, ARKCLI_TIMEOUT_MS);

    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      finish({ ok: false, error: { code: "arkcli-missing", message: error instanceof Error ? error.message : String(error) } });
    });
    child.on("close", (code) => {
      if (timedOut) {
        finish({ ok: false, error: { code: "timeout", message: `arkcli did not return within ${ARKCLI_TIMEOUT_MS / 1000}s` } });
        return;
      }
      if (code !== 0) {
        finish({ ok: false, error: classifyArkcliError(stderr, stdout, code) });
        return;
      }
      try {
        finish({ ok: true, value: normalizeUsage(JSON.parse(stdout)) });
      } catch (error) {
        finish({ ok: false, error: { code: "parse-failed", message: error instanceof Error ? error.message : String(error) } });
      }
    });

    if (signal) {
      if (signal.aborted) {
        try {
          child.kill("SIGTERM");
        } catch {
          // already gone
        }
      } else {
        signal.addEventListener("abort", () => {
          try {
            child.kill("SIGTERM");
          } catch {
            // already gone
          }
        }, { once: true });
      }
    }
  });
}

/**
 * Run `arkcli auth login volc-sso`. arkcli opens the system browser itself and
 * serves a localhost OAuth callback, so from the user's perspective this is a
 * one-click re-login: the card button spawns it, they approve in the browser,
 * and the process exits 0. Never rejects — failures fold into the envelope.
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ ok: true } | { ok: false, error: { code: string, message: string } }>}
 */
function runArkcliLogin(signal) {
  return new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let stdout = "";
    let stderr = "";

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    let child;
    try {
      child = spawn(resolveArkcli(), ["auth", "login", "volc-sso"], {
        stdio: ["ignore", "pipe", "pipe"],
        env: process.env,
      });
    } catch (error) {
      finish({ ok: false, error: { code: "spawn-failed", message: error instanceof Error ? error.message : String(error) } });
      return;
    }

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGTERM");
      } catch {
        // already gone
      }
    }, ARKCLI_LOGIN_TIMEOUT_MS);

    child.stdout?.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      finish({ ok: false, error: { code: "arkcli-missing", message: error instanceof Error ? error.message : String(error) } });
    });
    child.on("close", (code) => {
      if (timedOut) {
        finish({ ok: false, error: { code: "timeout", message: "登录超时：5 分钟内未完成浏览器授权，请重试或在终端运行 arkcli auth login volc-sso" } });
        return;
      }
      if (code !== 0) {
        const message =
          extractJsonError(stderr) ||
          extractJsonError(stdout) ||
          oneLine((stderr || stdout || "").trim(), 300);
        finish({
          ok: false,
          error: {
            code: "login-failed",
            message: message || `arkcli auth login exited with code ${code}，请在终端运行 arkcli auth login volc-sso`,
          },
        });
        return;
      }
      finish({ ok: true });
    });

    if (signal) {
      if (signal.aborted) {
        try {
          child.kill("SIGTERM");
        } catch {
          // already gone
        }
      } else {
        signal.addEventListener("abort", () => {
          try {
            child.kill("SIGTERM");
          } catch {
            // already gone
          }
        }, { once: true });
      }
    }
  });
}

/**
 * Turn arkcli's non-zero exit into a structured, actionable error.
 *
 * arkcli prints failures as pretty JSON (`{ ok:false, error:{ type, message } }`)
 * on **stderr**, sometimes followed by non-JSON banners (e.g. upgrade notices),
 * so a naive tail slice can land on the banner. We parse the first balanced
 * JSON object out of the combined output, then classify known failure classes:
 * expired SSO credentials get `arkcli-auth` with a re-login hint; everything
 * else gets the real message (one line) instead of a generic guess.
 */
function classifyArkcliError(stderr, stdout, code) {
  const message =
    extractJsonError(stderr) ||
    extractJsonError(stdout) ||
    oneLine((stderr || stdout || "").trim(), 300);

  if (/requires .*sso|auth login|refresh_token|sts 续期|token 交换|未登录|not logged ?in/i.test(message)) {
    return {
      code: "arkcli-auth",
      message: "arkcli 登录已过期，请在终端运行 arkcli auth login volc-sso 重新登录",
    };
  }
  if (message) {
    return { code: "arkcli-failed", message };
  }
  return {
    code: "arkcli-failed",
    message: `arkcli exited with code ${code} (is arkcli installed and logged in?)`,
  };
}

/** Extract `error.message` from a JSON blob, tolerating trailing non-JSON lines. */
function extractJsonError(text) {
  if (!text) return null;
  const candidates = [];
  try {
    candidates.push(JSON.parse(text));
  } catch {
    // Walk the first balanced {...} (arkcli content contains no braces in strings).
    const start = text.indexOf("{");
    if (start >= 0) {
      let depth = 0;
      for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (ch === "{") depth += 1;
        else if (ch === "}") {
          depth -= 1;
          if (depth === 0) {
            try {
              candidates.push(JSON.parse(text.slice(start, i + 1)));
            } catch {
              // not JSON; ignore
            }
            break;
          }
        }
      }
    }
  }
  for (const candidate of candidates) {
    const msg = candidate?.error?.message ?? candidate?.message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  return null;
}

/** Collapse whitespace and truncate so the RPC envelope stays JSON-safe and card-sized. */
function oneLine(text, max) {
  const line = String(text).replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/**
 * Reduce arkcli's full balance payload to the fields the sidebar needs.
 * Snake_case from the wire becomes camelCase; the agent-plan item is
 * preferred when multiple products are present.
 */
function normalizeUsage(json) {
  const items = Array.isArray(json?.items) ? json.items : [];
  const item = items.find((entry) => entry.product === "agent-plan") || items[0] || null;
  return {
    viewer: json?.viewer
      ? {
          userName: json.viewer.user_name ?? null,
          profile: json.viewer.profile ?? null,
          region: json.viewer.region ?? null,
          authMethod: json.viewer.auth_method ?? null,
        }
      : null,
    item: item
      ? {
          product: item.product ?? null,
          edition: item.edition ?? null,
          tier: item.tier ?? null,
          periods: (Array.isArray(item.periods) ? item.periods : []).map((period) => ({
            label: period.label,
            used: numberOrNull(period.used),
            total: numberOrNull(period.total),
            percent: numberOrNull(period.percent),
            resetAt: period.reset_at ?? null,
          })),
        }
      : null,
  };
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Remote service: namespace `arkPlanUsage` (the wire endpoint is
 * `arkPlanUsage/<method>`). Browser calls land here through the gateway's
 * source-reflected contract (SRC) path — the `Remote(...)` markers below are
 * what make the methods discoverable; no generated descriptors are needed.
 */
class ArkPlanUsageService extends TypertRemoteService {

  constructor(ctx) {
    super(ctx, "arkPlanUsage");
    /** @type {{ value: object, fetchedAt: number } | null} */
    this._cache = null;
    /** @type {Promise<object> | null} */
    this._inflight = null;
    /** @type {Promise<object> | null} */
    this._reloginInflight = null;
  }

  /** Current usage snapshot. Serves the 5-minute cache; folds errors into the envelope. */
  async getUsage(signal) {
    const now = Date.now();
    const cached = this._cache;
    if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
      return { ok: true, ...cached.value, fetchedAt: cached.fetchedAt, stale: false, cached: true };
    }
    if (this._inflight) return this._inflight;
    this._inflight = this._fetch(signal).finally(() => {
      this._inflight = null;
    });
    return this._inflight;
  }

  /** Drop the cache and fetch immediately (sidebar refresh button). */
  async refreshUsage(signal) {
    this._cache = null;
    this._inflight = null;
    return this._fetchFresh(signal);
  }

  /**
   * One-click re-login: spawn `arkcli auth login volc-sso` (arkcli opens the
   * browser itself), and on success drop the cache so the next getUsage
   * refetches. Single-flight — concurrent callers join the same login attempt.
   * Returns `{ ok: true }` or `{ ok: false, error }`; never throws.
   */
  async relogin(signal) {
    if (this._reloginInflight) return this._reloginInflight;
    this._reloginInflight = this._relogin(signal).finally(() => {
      this._reloginInflight = null;
    });
    return this._reloginInflight;
  }

  async _relogin(signal) {
    const result = await runArkcliLogin(signal);
    if (result.ok) {
      this._cache = null;
      this._inflight = null;
      return { ok: true };
    }
    return { ok: false, error: result.error };
  }

  async _fetch(signal) {
    const result = await runArkcliUsage(signal);
    if (result.ok) {
      const fetchedAt = Date.now();
      this._cache = { value: result.value, fetchedAt };
      return { ok: true, ...result.value, fetchedAt, stale: false };
    }
    if (this._cache) {
      return { ok: true, ...this._cache.value, fetchedAt: this._cache.fetchedAt, stale: true, warning: result.error };
    }
    return { ok: false, error: result.error };
  }

  async _fetchFresh(signal) {
    const result = await runArkcliUsage(signal);
    if (result.ok) {
      const fetchedAt = Date.now();
      this._cache = { value: result.value, fetchedAt };
      return { ok: true, ...result.value, fetchedAt, stale: false };
    }
    if (this._cache) {
      return { ok: true, ...this._cache.value, fetchedAt: this._cache.fetchedAt, stale: true, warning: result.error };
    }
    return { ok: false, error: result.error };
  }
}

/**
 * Apply the `Remote("<export>")` method decorator without TS decorator syntax.
 * The decorator only schedules an initializer that stamps the class prototype
 * via a private WeakMap; we run that initializer once with a stand-in instance
 * whose prototype is the class prototype.
 */
function markRemoteMethod(cls, methodName, exportName) {
  let initializer;
  Remote(exportName ?? methodName)(cls.prototype[methodName], {
    name: methodName,
    private: false,
    static: false,
    addInitializer(fn) {
      initializer = fn;
    },
  });
  initializer.call(Object.create(cls.prototype));
}

markRemoteMethod(ArkPlanUsageService, "getUsage");
markRemoteMethod(ArkPlanUsageService, "refreshUsage");
markRemoteMethod(ArkPlanUsageService, "relogin");

export { ArkPlanUsageService, classifyArkcliError, runArkcliLogin };
export default ArkPlanUsageService;
