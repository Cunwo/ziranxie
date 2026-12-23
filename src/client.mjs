// Client for the 自然写 (ziranxie) API: https://zrx.plannote.cn/api.html
// A rewrite is an async job: POST /v1/jobs, then poll GET /v1/jobs/:id until it finishes.
import {randomUUID} from 'node:crypto'

export const SITE = 'https://zrx.plannote.cn'
export const LINKS = {
	signup: `${SITE}/?from=github`,
	keys: `${SITE}/account.html?from=github#keys`,
	pricing: `${SITE}/account.html?from=github#plans`,
	docs: `${SITE}/api.html`,
}
export const VERSION = '0.1.0'
export const MAX_JOB_CHARS = 20000
const CHUNK_TARGET = 18000

export class ZiranxieError extends Error {
	constructor(message, {status = 0, code = '', hint = ''} = {}) {
		super(message)
		this.name = 'ZiranxieError'
		this.status = status
		this.code = code
		this.hint = hint
	}
}

/** What the user should do next for each API error, with a link back to the site. */
function hintFor(status, code) {
	if (status === 401) return `访问密钥无效或已停用。登录 ${LINKS.keys} 创建新的 API Key。`
	if (status === 402 || code === 'QUOTA') return `额度不足。充值或开通套餐：${LINKS.pricing}`
	if (status === 429) return '请求过快或队列已满，稍后会自动重试。'
	return ''
}

const sleep = (ms, signal) => new Promise((resolve, reject) => {
	if (signal?.aborted) return reject(signal.reason)
	const t = setTimeout(resolve, ms)
	signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason) }, {once: true})
})

/**
 * Splits text into pieces of at most `max` UTF-16 units, preferring paragraph breaks, then sentence ends.
 * Joining the pieces gives back the original text exactly.
 */
export function splitText(text, max = CHUNK_TARGET) {
	const pieces = []
	let rest = text
	while (rest.length > max) {
		const window = rest.slice(0, max)
		// cut = index of the last character kept in this piece
		let cut = window.lastIndexOf('\n\n', max - 2)
		if (cut >= 0) cut += 1
		if (cut < max * 0.5) cut = window.lastIndexOf('\n')
		if (cut < max * 0.5) {
			const m = [...window.matchAll(/[。！？!?；;…]["”’）)]?/g)].pop()
			cut = m && m.index + m[0].length > max * 0.5 ? m.index + m[0].length - 1 : -1
		}
		if (cut < max * 0.5) cut = max - 1
		pieces.push(rest.slice(0, cut + 1))
		rest = rest.slice(cut + 1)
	}
	if (rest) pieces.push(rest)
	return pieces
}

export class Ziranxie {
	/**
	 * @param {{apiKey?: string, baseUrl?: string, pollMs?: number, userAgent?: string}} options
	 */
	constructor({apiKey = process.env.ZIRANXIE_API_KEY, baseUrl = process.env.ZIRANXIE_BASE_URL || SITE, pollMs = Number(process.env.ZIRANXIE_POLL_MS) || 2500, userAgent = `ziranxie-js/${VERSION}`} = {}) {
		if (!apiKey) throw new ZiranxieError('缺少 API Key。', {hint: `注册并创建 API Key：${LINKS.keys}`})
		this.apiKey = apiKey
		this.baseUrl = baseUrl.replace(/\/+$/, '')
		this.pollMs = pollMs
		this.userAgent = userAgent
	}

	/** One HTTP call with retries for network errors, 429 and 5xx. Safe to retry: job creation is idempotent. */
	async request(method, path, body, {signal, headers = {}} = {}) {
		for (let attempt = 0; ; attempt++) {
			let res
			try {
				res = await fetch(this.baseUrl + path, {
					method, signal,
					headers: {authorization: `Bearer ${this.apiKey}`, 'user-agent': this.userAgent, ...(body ? {'content-type': 'application/json'} : {}), ...headers},
					body: body ? JSON.stringify(body) : undefined,
				})
			} catch (e) {
				if (signal?.aborted) throw e
				if (attempt < 4) { await sleep(1000 * 2 ** attempt, signal); continue }
				throw new ZiranxieError(`无法连接 ${this.baseUrl}：${e.cause?.code || e.message}`)
			}
			const data = await res.json().catch(() => ({}))
			if (res.ok) return data
			const retryable = res.status === 429 || res.status >= 500
			if (retryable && attempt < 6) { await sleep(Math.min(30000, 2000 * 2 ** attempt), signal); continue }
			throw new ZiranxieError(data.message || `HTTP ${res.status}`, {status: res.status, code: data.code || '', hint: hintFor(res.status, data.code)})
		}
	}

	/** Account quota: {limit, used, reserved, remaining, ...} in characters. */
	me(options) { return this.request('GET', '/v1/me', undefined, options) }

	/** Rewrites up to 20,000 characters as one job. */
	async humanizeOne(text, {level = 3, signal, onProgress} = {}) {
		if (text.length > MAX_JOB_CHARS) throw new ZiranxieError(`单次最多 ${MAX_JOB_CHARS} 字符，请用 humanize() 自动分段。`)
		const {job: created} = await this.request('POST', '/v1/jobs', {content: text, level}, {signal, headers: {'idempotency-key': randomUUID()}})
		let job = created
		while (!['succeeded', 'failed', 'cancelled'].includes(job.status)) {
			onProgress?.(job)
			try { await sleep(this.pollMs, signal) } catch (e) {
				await this.request('DELETE', `/v1/jobs/${job.id}`).catch(() => {})
				throw e
			}
			job = (await this.request('GET', `/v1/jobs/${job.id}`, undefined, {signal})).job
		}
		onProgress?.(job)
		if (job.status !== 'succeeded') throw new ZiranxieError(job.error || (job.status === 'cancelled' ? '任务已取消。' : '改写失败。'), {code: job.status})
		return {content: job.result.content, preserved: job.progress.preserved || 0, segments: job.progress.total || 0, chars: job.inputChars}
	}

	/**
	 * Rewrites text of any length. Longer text is split at paragraph breaks and sent as consecutive jobs.
	 * @param {string} text
	 * @param {{level?: number, signal?: AbortSignal, onProgress?: (p: {part: number, parts: number, percent: number, status: string}) => void}} options
	 * @returns {Promise<{content: string, preserved: number, segments: number, chars: number}>}
	 */
	async humanize(text, {level = 3, signal, onProgress} = {}) {
		if (typeof text !== 'string' || !text.trim()) throw new ZiranxieError('正文为空。')
		if (!Number.isInteger(level) || level < 1 || level > 5) throw new ZiranxieError('改写强度应为 1–5 的整数。')
		const parts = splitText(text)
		const out = {content: '', preserved: 0, segments: 0, chars: 0}
		for (const [i, part] of parts.entries()) {
			// Whitespace-only pieces (e.g. a run of blank lines at a cut) are kept as-is and not billed.
			if (!part.trim()) { out.content += part; continue }
			const r = await this.humanizeOne(part, {level, signal, onProgress: job => onProgress?.({part: i + 1, parts: parts.length, percent: job.progress?.percent || 0, status: job.status})})
			out.content += r.content
			out.preserved += r.preserved
			out.segments += r.segments
			out.chars += r.chars
		}
		return out
	}
}
