// Minimal MCP server over stdio (JSON-RPC 2.0, one message per line). No dependencies.
// stdout carries protocol messages only; everything else goes to stderr.
import {readFile, writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join, dirname, extname, basename, resolve} from 'node:path'
import {createInterface} from 'node:readline'
import {Ziranxie, ZiranxieError, LINKS, VERSION} from './client.mjs'

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05']

const level = {type: 'integer', minimum: 1, maximum: 5, default: 3, description: '改写强度 1–5，默认 3。越高改动越大；正式稿件建议 3'}
export const TOOLS = [
	{
		name: 'humanize_text',
		title: '中文去 AI 味改写',
		description: '把 AI 生成的中文文本改写得更像人写的：打散模板句式和套话，保留原意、事实、数字、人名地名。适合公众号文章、小红书笔记、报告、论文段落。返回改写后的全文。按输入字数扣自然写账户额度。',
		inputSchema: {type: 'object', properties: {text: {type: 'string', description: '需要改写的中文正文，任意长度（超过 2 万字自动分段）'}, level}, required: ['text'], additionalProperties: false},
		annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true},
	},
	{
		name: 'humanize_file',
		title: '改写文件并另存',
		description: '读取本地文本或 Markdown 文件，去 AI 味改写后另存为新文件（默认“原文件名.自然写.扩展名”，不覆盖原文件）。适合长文，避免把全文放进对话。',
		inputSchema: {type: 'object', properties: {path: {type: 'string', description: '要改写的文件路径'}, output_path: {type: 'string', description: '输出文件路径，可省略'}, level}, required: ['path'], additionalProperties: false},
		annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true},
	},
	{
		name: 'get_quota',
		title: '查看自然写剩余额度',
		description: '查询自然写账户剩余可用字数。',
		inputSchema: {type: 'object', properties: {}, additionalProperties: false},
		annotations: {readOnlyHint: true, openWorldHint: true},
	},
]

async function apiKey() {
	if (process.env.ZIRANXIE_API_KEY) return process.env.ZIRANXIE_API_KEY
	try { return JSON.parse(await readFile(join(homedir(), '.ziranxie', 'config.json'), 'utf8')).apiKey || '' } catch { return '' }
}

const text = (t, isError = false) => ({content: [{type: 'text', text: t}], ...(isError ? {isError: true} : {})})
const fmt = n => Number(n).toLocaleString('zh-CN')

export async function callTool(name, args = {}, {send, progressToken, signal, client} = {}) {
	if (!TOOLS.some(t => t.name === name)) throw Object.assign(new Error(`未知工具：${name}`), {rpcCode: -32602})
	let api = client
	if (!api) {
		const key = await apiKey()
		if (!key) return text(`还没有配置自然写 API Key。\n1. 注册：${LINKS.signup}\n2. 在“套餐与账户”创建 API Key：${LINKS.keys}\n3. 在 MCP 配置里设置环境变量 ZIRANXIE_API_KEY，或在终端运行 npx ziranxie login`, true)
		api = new Ziranxie({apiKey: key, userAgent: `ziranxie-mcp/${VERSION}`})
	}
	try {
		if (name === 'get_quota') {
			const me = await api.me({signal})
			return text(`剩余 ${fmt(me.remaining)} 字（已用 ${fmt(me.used)}，处理中 ${fmt(me.reserved)}）。${me.remaining < 1000 ? `\n额度快用完了，充值：${LINKS.pricing}` : ''}`)
		}
		const lvl = args.level ?? 3
		const onProgress = progressToken === undefined ? undefined : p => send?.({jsonrpc: '2.0', method: 'notifications/progress', params: {progressToken, progress: (p.part - 1) * 100 + p.percent, total: p.parts * 100, message: p.status === 'queued' ? '排队中' : `改写中 ${p.percent}%`}})
		if (name === 'humanize_text') {
			if (typeof args.text !== 'string' || !args.text.trim()) return text('text 不能为空。', true)
			const r = await api.humanize(args.text, {level: lvl, signal, onProgress})
			return text(r.preserved ? `${r.content}\n\n（提示：有 ${r.preserved} 段未通过数字/长度检查，保留了原文。）` : r.content)
		}
		const input = resolve(args.path)
		const source = await readFile(input, 'utf8')
		const ext = extname(input)
		const output = args.output_path ? resolve(args.output_path) : join(dirname(input), `${basename(input, ext)}.自然写${ext || '.txt'}`)
		if (output === input) return text('输出路径不能和原文件相同。', true)
		const r = await api.humanize(source, {level: lvl, signal, onProgress})
		await writeFile(output, r.content)
		return text(`已改写 ${fmt(r.chars)} 字，保存到 ${output}${r.preserved ? `；${r.preserved} 段保留原文` : ''}。`)
	} catch (e) {
		if (e instanceof ZiranxieError) return text(`${e.message}${e.hint ? `\n${e.hint}` : ''}`, true)
		if (e?.code === 'ENOENT') return text(`找不到文件：${args.path}`, true)
		if (signal?.aborted) return text('已取消。', true)
		return text(`出错了：${e.message || e}`, true)
	}
}

export async function handle(msg, ctx) {
	const {method, params = {}} = msg
	if (method === 'initialize') {
		const protocolVersion = PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0]
		return {protocolVersion, capabilities: {tools: {listChanged: false}}, serverInfo: {name: 'ziranxie', title: '自然写 · 中文去 AI 味', version: VERSION}, instructions: `用 humanize_text 把 AI 写的中文改得更自然；长文用 humanize_file。按字数扣自然写账户额度，官网 ${LINKS.signup}`}
	}
	if (method === 'ping') return {}
	if (method === 'tools/list') return {tools: TOOLS}
	if (method === 'tools/call') return callTool(params.name, params.arguments, {...ctx, progressToken: params._meta?.progressToken})
	throw Object.assign(new Error(`不支持的方法：${method}`), {rpcCode: -32601})
}

export function serve({input = process.stdin, output = process.stdout} = {}) {
	const send = m => output.write(JSON.stringify(m) + '\n')
	const running = new Map()
	const rl = createInterface({input})
	rl.on('line', async line => {
		if (!line.trim()) return
		let msg
		try { msg = JSON.parse(line) } catch { return send({jsonrpc: '2.0', id: null, error: {code: -32700, message: 'Parse error'}}) }
		if (msg.method === 'notifications/cancelled') return running.get(msg.params?.requestId)?.abort()
		if (msg.id === undefined || !msg.method) return // other notifications and stray responses
		const controller = new AbortController()
		running.set(msg.id, controller)
		try { send({jsonrpc: '2.0', id: msg.id, result: await handle(msg, {send, signal: controller.signal})}) } catch (e) { send({jsonrpc: '2.0', id: msg.id, error: {code: e.rpcCode || -32603, message: e.message}}) } finally { running.delete(msg.id) }
	})
	process.stderr.write(`ziranxie MCP ${VERSION} 已启动\n`)
	return new Promise(resolve => rl.on('close', resolve))
}
