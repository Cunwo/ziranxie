import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {mkdtemp, writeFile, readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {PassThrough} from 'node:stream'
import {Ziranxie, splitText, ZiranxieError} from '../src/client.mjs'
import {serve} from '../src/mcp.mjs'
import {fileURLToPath} from 'node:url'
const CLI = fileURLToPath(new URL('../bin/ziranxie.mjs', import.meta.url))

const KEY = 'ws_h_test'

/** Fake 自然写 API: jobs finish after two polls and the "rewrite" is the text upper-cased with a marker. */
async function fakeApi({quota = 100000, failFirstPost = false} = {}) {
	const jobs = new Map()
	const seen = {posts: 0, idem: new Set(), userAgents: new Set(), deleted: 0}
	let failed = false
	const server = createServer(async (req, res) => {
		const body = await new Promise(r => { let s = ''; req.on('data', c => s += c); req.on('end', () => r(s)) })
		const json = (status, data) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(data)) }
		seen.userAgents.add(req.headers['user-agent'])
		if (req.headers.authorization !== `Bearer ${KEY}`) return json(401, {code: 'UNAUTHORIZED', message: '访问密钥无效。'})
		if (req.url === '/v1/me') return json(200, {username: 'demo', limit: quota, used: 0, reserved: 0, remaining: quota, packRemaining: 0})
		if (req.method === 'POST' && req.url === '/v1/jobs') {
			if (failFirstPost && !failed) { failed = true; return json(503, {code: 'UNAVAILABLE', message: '暂不可用'}) }
			const {content, level} = JSON.parse(body)
			if (content.length > 20000) return json(400, {code: 'TOO_LONG', message: 'too long'})
			if (content.length > quota) return json(402, {code: 'QUOTA', message: '可用字符额度不足。'})
			seen.posts++
			seen.idem.add(req.headers['idempotency-key'])
			const id = 'j' + seen.posts
			jobs.set(id, {id, status: 'queued', level, inputChars: content.length, input: content, polls: 0, progress: {completed: 0, total: 2, preserved: 0, percent: 0}})
			return json(202, {job: jobs.get(id)})
		}
		const m = req.url.match(/^\/v1\/jobs\/(\w+)$/)
		if (m && jobs.has(m[1])) {
			const job = jobs.get(m[1])
			if (req.method === 'DELETE') { seen.deleted++; job.status = 'cancelled'; return json(200, {job}) }
			job.polls++
			if (job.polls === 1) Object.assign(job, {status: 'running', progress: {completed: 1, total: 2, preserved: 0, percent: 50}})
			else if (job.status !== 'cancelled') Object.assign(job, {status: 'succeeded', result: {content: `[改]${job.input}`}, progress: {completed: 2, total: 2, preserved: 1, percent: 100}})
			const {input, polls, ...view} = job
			return json(200, {job: view})
		}
		json(404, {code: 'NOT_FOUND', message: 'nope'})
	})
	await new Promise(r => server.listen(0, '127.0.0.1', r))
	const baseUrl = `http://127.0.0.1:${server.address().port}`
	return {baseUrl, seen, close: () => new Promise(r => server.close(r))}
}

test('splitText keeps the text intact and prefers paragraph breaks', () => {
	const para = '这是一段测试文字。'.repeat(150) // 1350 chars
	const text = Array(20).fill(para).join('\n\n')
	const parts = splitText(text, 5000)
	assert.equal(parts.join(''), text)
	assert.ok(parts.every(p => p.length <= 5000))
	assert.ok(parts.slice(0, -1).every(p => p.endsWith('\n\n')))
	const noBreaks = '句子。'.repeat(4000)
	const p2 = splitText(noBreaks, 5000)
	assert.equal(p2.join(''), noBreaks)
	assert.ok(p2.slice(0, -1).every(p => p.endsWith('。')))
	const solid = 'a'.repeat(12001)
	assert.deepEqual(splitText(solid, 5000).map(p => p.length), [5000, 5000, 2001])
})

test('humanize: submits, polls, reports progress', async () => {
	const api = await fakeApi()
	try {
		const c = new Ziranxie({apiKey: KEY, baseUrl: api.baseUrl, pollMs: 5})
		const seen = []
		const r = await c.humanize('今天天气很好。', {onProgress: p => seen.push(p.status)})
		assert.equal(r.content, '[改]今天天气很好。')
		assert.equal(r.chars, 7)
		assert.equal(r.preserved, 1)
		assert.deepEqual([...new Set(seen)], ['queued', 'running', 'succeeded'])
		assert.ok([...api.seen.userAgents][0].startsWith('ziranxie-js/'))
	} finally { await api.close() }
})

test('humanize: long text goes out as several jobs and comes back in order', async () => {
	const api = await fakeApi()
	try {
		const c = new Ziranxie({apiKey: KEY, baseUrl: api.baseUrl, pollMs: 1})
		const text = Array(30).fill('段落内容。'.repeat(300)).join('\n\n') // ~45k chars
		const r = await c.humanize(text)
		assert.ok(api.seen.posts >= 3)
		assert.equal(api.seen.idem.size, api.seen.posts)
		assert.equal(r.content.replaceAll('[改]', ''), text)
		assert.equal(r.chars, text.length)
	} finally { await api.close() }
})

test('errors carry a hint pointing back to the site; 5xx is retried', async () => {
	const api = await fakeApi({quota: 5, failFirstPost: true})
	try {
		await assert.rejects(new Ziranxie({apiKey: 'bad', baseUrl: api.baseUrl}).me(), e => e instanceof ZiranxieError && e.status === 401 && /zrx\.plannote\.cn/.test(e.hint))
		const c = new Ziranxie({apiKey: KEY, baseUrl: api.baseUrl, pollMs: 1})
		await assert.rejects(c.humanize('这段话超过了五个字。'), e => e.status === 402 && /充值/.test(e.hint))
		assert.throws(() => new Ziranxie({apiKey: ''}), e => /zrx\.plannote\.cn/.test(e.hint))
		await assert.rejects(c.humanize('x', {level: 9}), /1–5/)
	} finally { await api.close() }
})

test('abort cancels the job on the server', async () => {
	const api = await fakeApi()
	try {
		const c = new Ziranxie({apiKey: KEY, baseUrl: api.baseUrl, pollMs: 200})
		const ac = new AbortController()
		setTimeout(() => ac.abort(new Error('stop')), 50)
		await assert.rejects(c.humanize('取消测试。', {signal: ac.signal}), /stop/)
		assert.equal(api.seen.deleted, 1)
	} finally { await api.close() }
})

/** Talks to the MCP server through in-memory streams. */
function mcpSession() {
	const input = new PassThrough(), output = new PassThrough()
	const pending = new Map(), notes = []
	let buf = ''
	output.on('data', c => {
		buf += c
		let i
		while ((i = buf.indexOf('\n')) >= 0) {
			const msg = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1)
			if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) } else notes.push(msg)
		}
	})
	const done = serve({input, output})
	let id = 0
	const rpc = (method, params) => new Promise(r => { const n = ++id; pending.set(n, r); input.write(JSON.stringify({jsonrpc: '2.0', id: n, method, params}) + '\n') })
	return {rpc, notes, input, close: () => { input.end(); return done }}
}

test('MCP: initialize, list tools, rewrite text and a file, quota', async () => {
	const api = await fakeApi()
	process.env.ZIRANXIE_API_KEY = KEY
	process.env.ZIRANXIE_BASE_URL = api.baseUrl
	process.env.ZIRANXIE_POLL_MS = '5'
	const s = mcpSession()
	try {
		const init = await s.rpc('initialize', {protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 't', version: '1'}})
		assert.equal(init.result.protocolVersion, '2025-06-18')
		assert.equal(init.result.serverInfo.name, 'ziranxie')
		s.input.write(JSON.stringify({jsonrpc: '2.0', method: 'notifications/initialized'}) + '\n')
		const old = await s.rpc('initialize', {protocolVersion: '1999-01-01'})
		assert.equal(old.result.protocolVersion, '2025-06-18')
		const list = await s.rpc('tools/list', {})
		assert.deepEqual(list.result.tools.map(t => t.name), ['humanize_text', 'humanize_file', 'get_quota'])

		const r = await s.rpc('tools/call', {name: 'humanize_text', arguments: {text: '原文一句。'}, _meta: {progressToken: 'p1'}})
		assert.match(r.result.content[0].text, /^\[改\]原文一句。/)
		assert.ok(s.notes.some(n => n.method === 'notifications/progress' && n.params.progressToken === 'p1'))

		const dir = await mkdtemp(join(tmpdir(), 'zrx-'))
		await writeFile(join(dir, 'a.md'), '文件内容。')
		const f = await s.rpc('tools/call', {name: 'humanize_file', arguments: {path: join(dir, 'a.md')}})
		assert.match(f.result.content[0].text, /a\.自然写\.md/)
		assert.equal(await readFile(join(dir, 'a.自然写.md'), 'utf8'), '[改]文件内容。')
		const missing = await s.rpc('tools/call', {name: 'humanize_file', arguments: {path: join(dir, 'nope.md')}})
		assert.equal(missing.result.isError, true)

		const q = await s.rpc('tools/call', {name: 'get_quota', arguments: {}})
		assert.match(q.result.content[0].text, /剩余 100,000 字/)
		const unknown = await s.rpc('tools/call', {name: 'nope', arguments: {}})
		assert.equal(unknown.error.code, -32602)
		const bad = await s.rpc('resources/list', {})
		assert.equal(bad.error.code, -32601)
		assert.ok([...api.seen.userAgents].some(u => u?.startsWith('ziranxie-mcp/')))
	} finally { await s.close(); await api.close(); delete process.env.ZIRANXIE_API_KEY; delete process.env.ZIRANXIE_BASE_URL }
})

test('MCP without a key explains where to get one', async () => {
	const saved = process.env.HOME, savedProfile = process.env.USERPROFILE
	process.env.HOME = process.env.USERPROFILE = await mkdtemp(join(tmpdir(), 'zrx-home-'))
	const s = mcpSession()
	try {
		const r = await s.rpc('tools/call', {name: 'humanize_text', arguments: {text: '你好'}})
		assert.equal(r.result.isError, true)
		assert.match(r.result.content[0].text, /zrx\.plannote\.cn/)
	} finally { await s.close(); process.env.HOME = saved; process.env.USERPROFILE = savedProfile }
})

test('CLI: file in, file out, quota', async () => {
	const api = await fakeApi()
	const dir = await mkdtemp(join(tmpdir(), 'zrx-cli-'))
	await writeFile(join(dir, 'in.md'), '命令行测试。')
	const run = args => new Promise(r => {
		const p = spawn(process.execPath, [CLI, ...args], {env: {...process.env, ZIRANXIE_API_KEY: KEY, ZIRANXIE_BASE_URL: api.baseUrl, ZIRANXIE_POLL_MS: '5', HOME: dir, USERPROFILE: dir}})
		let out = '', err = ''
		p.stdout.on('data', c => out += c); p.stderr.on('data', c => err += c)
		p.stdin.end()
		p.on('close', code => r({code, out, err}))
	})
	try {
		const a = await run([join(dir, 'in.md'), '-o', 'auto', '-l', '2'])
		assert.equal(a.code, 0, a.err)
		assert.equal(await readFile(join(dir, 'in.自然写.md'), 'utf8'), '[改]命令行测试。')
		const b = await run([join(dir, 'in.md')])
		assert.equal(b.out, '[改]命令行测试。\n')
		const me = await run(['me'])
		assert.match(me.out, /剩余：100,000 字/)
		const badLevel = await run([join(dir, 'in.md'), '-l', '7'])
		assert.equal(badLevel.code, 1)
		const noKey = await new Promise(r => {
			const p = spawn(process.execPath, [CLI, join(dir, 'in.md')], {env: {...process.env, ZIRANXIE_API_KEY: '', HOME: dir, USERPROFILE: dir}})
			let err = ''; p.stderr.on('data', c => err += c); p.stdin.end(); p.on('close', code => r({code, err}))
		})
		assert.equal(noKey.code, 1)
		assert.match(noKey.err, /zrx\.plannote\.cn/)
	} finally { await api.close() }
})
