import type { AuthAccess, AuthChallengeResult, AuthExchangeResult, AuthGateway, AuthVerifyResult } from '../../domain'

/** Every key it issues, in this run or an earlier one, since a restart restores the last. */
const ISSUED_KEY_PREFIX = 'ak_mock_'

/** Like a key paired with every space and write access. */
const FAKE_ACCESS: AuthAccess = { grant: { allSpaces: true, spaceIds: [], permission: 'readwrite' } }

export const IN_MEMORY_AUTH_ACCEPTED_CODE = '2749'
export const IN_MEMORY_AUTH_ACCEPTED_API_KEY = 'ak_fake_2749'

export interface InMemoryAuthGatewayOptions {
  sleep: (ms: number) => Promise<void>
  /** Stands in for the Anytype app displaying the code to the user. */
  log: (message: string) => void
  randomId: () => string
  acceptedCode?: string
  /** Stands in for a key the user already holds from a previous run. */
  acceptedApiKey?: string
  requestLatencyMs?: number
  /** Long enough for the verifying state to be seen. */
  exchangeLatencyMs?: number
}

/**
 * Simulates the Anytype local API's auth endpoints with no I/O. Like Anytype, a wrong code
 * leaves its challenge open for another try, and a successful exchange consumes it.
 */
export class InMemoryAuthGateway implements AuthGateway {
  readonly #sleep: (ms: number) => Promise<void>
  readonly #log: (message: string) => void
  readonly #randomId: () => string
  readonly #acceptedCode: string
  readonly #acceptedApiKey: string
  readonly #requestLatencyMs: number
  readonly #exchangeLatencyMs: number
  readonly #openChallenges = new Set<string>()

  constructor({
    sleep,
    log,
    randomId,
    acceptedCode = IN_MEMORY_AUTH_ACCEPTED_CODE,
    acceptedApiKey = IN_MEMORY_AUTH_ACCEPTED_API_KEY,
    requestLatencyMs = 300,
    exchangeLatencyMs = 1_200,
  }: InMemoryAuthGatewayOptions) {
    this.#sleep = sleep
    this.#log = log
    this.#randomId = randomId
    this.#acceptedCode = acceptedCode
    this.#acceptedApiKey = acceptedApiKey
    this.#requestLatencyMs = requestLatencyMs
    this.#exchangeLatencyMs = exchangeLatencyMs
  }

  async createChallenge(appName: string): Promise<AuthChallengeResult> {
    await this.#sleep(this.#requestLatencyMs)
    const challengeId = `ch_${this.#randomId()}`
    this.#openChallenges.add(challengeId)
    this.#log(`[in-memory anytype] "${appName}" asks to connect — challenge ${challengeId}, code ${this.#acceptedCode}`)
    return { ok: true, challengeId }
  }

  async exchangeCode(challengeId: string, code: string): Promise<AuthExchangeResult> {
    await this.#sleep(this.#exchangeLatencyMs)
    if (!this.#openChallenges.has(challengeId) || code !== this.#acceptedCode) {
      return { ok: false, failure: 'invalid-code' }
    }
    this.#openChallenges.delete(challengeId)
    return { ok: true, apiKey: `${ISSUED_KEY_PREFIX}${this.#randomId()}`, access: FAKE_ACCESS }
  }

  async verifyApiKey(apiKey: string): Promise<AuthVerifyResult> {
    await this.#sleep(this.#exchangeLatencyMs)
    return apiKey === this.#acceptedApiKey || apiKey.startsWith(ISSUED_KEY_PREFIX)
      ? { ok: true, access: FAKE_ACCESS }
      : { ok: false, failure: 'invalid-key' }
  }
}
