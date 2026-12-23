#!/usr/bin/env node
// ziranxie: command-line tool and MCP server for 自然写 (https://zrx.plannote.cn).
import {readFile, writeFile, mkdir, chmod} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join, dirname, extname, basename} from 'node:path'
import {createInterface} from 'node:readline/promises'
import {Ziranxie, ZiranxieError, LINKS, VERSION} from '../src/client.mjs'

const CONFIG = join(homedir(), '.ziranxie', 'config.json')

const HELP = `自然写 · 中文文本去 AI 味  v${VERSION}

用法
  ziranxie <文件>                改写文件，结果输出到屏幕
  ziranxie <文件> -o <输出文件>  结果写入文件
  cat a.md | ziranxie            从标准输入读取
  ziranxie login                 保存 API Key（存到 ~/.ziranxie/config.json）
  ziranxie me                    查看剩余额度
  ziranxie mcp                   以 MCP 服务运行（给 Claude / Cursor / Codex 等 AI 工具用）

选项
  -l, --level <1-5>   改写强度，默认 3。越高改动越大
  -o, --output <路径>  输出文件；用 -o auto 写到“原文件名.自然写.扩展名”
      --key <密钥>     临时指定 API Key（也可用环境变量 ZIRANXIE_API_KEY）
      --json           输出 JSON（含保留原文的段落数）
  -q, --quiet          不显示进度
  -h, --help           显示帮助
  -v, --version        显示版本

还没有 API Key？注册：${LINKS.signup}
然后在“套餐与账户”创建：${LINKS.keys}`

function parseArgs(argv) {
	const opts = {level: 3, output: '', key: '', json: false, quiet: false, positional: []}
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i]
		const value = () => { if (i + 1 >= argv.length) fail(`${a} 需要一个值`); return argv[++i] }
		if (a === '-l' || a === '--level') opts.level = Number(value())
		else if (a.startsWith('--level=')) opts.level = Number(a.slice(8))
		else if (a === '-o' || a === '--output') opts.output = value()
		else if (a === '--key') opts.key = value()
		else if (a === '--json') opts.json = true
		else if (a === '-q' || a === '--quiet') opts.quiet = true
		else if (a === '-h' || a === '--help') opts.help = true
		else if (a === '-v' || a === '--version') opts.version = true
		else if (a.startsWith('-') && a !== '-') fail(`未知选项：${a}`)
		else opts.positional.push(a)
	}
	return opts
}

function fail(message, hint) {
	process.stderr.write(`✗ ${message}\n${hint ? `  ${hint}\n` : ''}`)
	process.exit(1)
}

async function savedKey() {
	try { return JSON.parse(await readFile(CONFIG, 'utf8')).apiKey || '' } catch { return '' }
}

async function client(opts) {
	const apiKey = opts.key || process.env.ZIRANXIE_API_KEY || await savedKey()
	if (!apiKey) fail('还没有设置 API Key。', `先运行 ziranxie login，或设置环境变量 ZIRANXIE_API_KEY。\n  没有账号？注册：${LINKS.signup}`)
	return new Ziranxie({apiKey, userAgent: `ziranxie-cli/${VERSION}`})
}

async function readStdin() {
	if (process.stdin.isTTY) return ''
	const chunks = []
	for await (const c of process.stdin) chunks.push(c)
	return Buffer.concat(chunks).toString('utf8')
}

const fmt = n => Number(n).toLocaleString('zh-CN')

async function login() {
	process.stderr.write(`在这里创建 API Key：${LINKS.keys}\n`)
	const rl = createInterface({input: process.stdin, output: process.stderr})
	const apiKey = (await rl.question('粘贴 API Key：')).trim()
	rl.close()
	if (!apiKey) fail('没有输入 API Key。')
	const me = await new Ziranxie({apiKey, userAgent: `ziranxie-cli/${VERSION}`}).me()
	await mkdir(dirname(CONFIG), {recursive: true})
	await writeFile(CONFIG, JSON.stringify({apiKey}, null, 2) + '\n', {mode: 0o600})
	await chmod(CONFIG, 0o600).catch(() => {})
	process.stderr.write(`✓ 已保存到 ${CONFIG}\n  账号：${me.username || me.email || me.name || '—'} · 剩余 ${fmt(me.remaining)} 字\n`)
}

async function showMe(opts) {
	const me = await (await client(opts)).me()
	if (opts.json) return console.log(JSON.stringify(me, null, 2))
	console.log(`账号：${me.username || me.email || me.name || '—'}`)
	console.log(`剩余：${fmt(me.remaining)} 字（已用 ${fmt(me.used)}，处理中 ${fmt(me.reserved)}）`)
	if (me.packRemaining) console.log(`其中月卡：${fmt(me.packRemaining)} 字`)
	if (me.remaining < 1000) console.log(`额度快用完了，充值：${LINKS.pricing}`)
}

async function rewrite(opts) {
	const [file] = opts.positional
	if (!Number.isInteger(opts.level) || opts.level < 1 || opts.level > 5) fail('改写强度应为 1–5 的整数。')
	const text = file && file !== '-' ? await readFile(file, 'utf8').catch(e => fail(`读不了文件 ${file}：${e.code || e.message}`)) : await readStdin()
	if (!text.trim()) { console.log(HELP); process.exit(file ? 1 : 0) }

	const api = await client(opts)
	const controller = new AbortController()
	process.once('SIGINT', () => { process.stderr.write('\n正在取消…\n'); controller.abort(new Error('已取消')) })
	const started = Date.now()
	const progress = !opts.quiet && process.stderr.isTTY
	const result = await api.humanize(text, {
		level: opts.level, signal: controller.signal,
		onProgress: p => {
			if (!progress) return
			const part = p.parts > 1 ? `第 ${p.part}/${p.parts} 部分 · ` : ''
			const state = p.status === 'queued' ? '排队中' : p.status === 'running' ? `改写中 ${p.percent}%` : p.status === 'succeeded' ? '完成' : p.status
			process.stderr.write(`\r\x1b[K${part}${state}`)
		},
	})
	if (progress) process.stderr.write('\r\x1b[K')

	let output = opts.output
	if (output === 'auto') {
		if (!file || file === '-') fail('从标准输入读取时不能用 -o auto，请写明输出文件。')
		const ext = extname(file)
		output = join(dirname(file), `${basename(file, ext)}.自然写${ext || '.txt'}`)
	}
	if (opts.json) {
		const json = JSON.stringify({content: result.content, chars: result.chars, segments: result.segments, preserved: result.preserved}, null, 2)
		if (output) await writeFile(output, json + '\n'); else console.log(json)
	} else if (output) await writeFile(output, result.content)
	else process.stdout.write(result.content.endsWith('\n') ? result.content : result.content + '\n')

	if (!opts.quiet) {
		const kept = result.preserved ? `，${result.preserved} 段检查未通过已保留原文` : ''
		process.stderr.write(`✓ ${fmt(result.chars)} 字 · ${((Date.now() - started) / 1000).toFixed(1)} 秒${kept}${output ? ` · 已写入 ${output}` : ''}\n`)
	}
}

const opts = parseArgs(process.argv.slice(2))
const command = opts.positional[0]
try {
	if (opts.version) console.log(VERSION)
	else if (opts.help) console.log(HELP)
	else if (command === 'mcp') await (await import('../src/mcp.mjs')).serve()
	else if (command === 'login') await login()
	else if (command === 'me') await showMe(opts)
	else if (!command && process.stdin.isTTY) console.log(HELP)
	else await rewrite(opts)
} catch (e) {
	if (e instanceof ZiranxieError) fail(e.message, e.hint)
	fail(e.message || String(e))
}
