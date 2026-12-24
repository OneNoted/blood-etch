import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

export const root = resolve(import.meta.dirname, "..")
export const scratch = mkdtempSync(join(tmpdir(), "etch-"))
export const example = name => join(root, "examples", name)

export function etch(status, ...words) {
    const run = spawnSync(join(root, "build/etch"), words, { encoding: "utf8", cwd: scratch })
    assert.equal(run.status, status, `${words.join(" ")}\n${run.stdout}${run.stderr}`)
    return run.stdout + run.stderr
}

const pause = () => new Promise(done => setTimeout(done, 20))

export async function until(ready, what) {
    for (let i = 0; i < 400; i++) {
        if (await ready()) return
        await pause()
    }
    assert.fail(`waited in vain for ${what}`)
}

export async function downloaded(name) {
    const path = join(scratch, name)
    await until(() => existsSync(path), name)
    return path
}

export class Browser {
    #process = spawn(process.env.CHROMIUM ?? "chromium", [
        "--headless=new", "--disable-gpu", "--disable-extensions", "--disable-background-networking", "--disable-sync",
        "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--no-first-run",
        "--remote-debugging-pipe", `--user-data-dir=${join(scratch, "profile")}`, "about:blank",
    ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] })
    #waiting = new Map()
    #session
    #count = 0
    faults = []
    allowed = /^(file|blob|data):/

    static async open(home) {
        const browser = new Browser()
        if (home) browser.allowed = { test: url => url.startsWith(home) || /^(blob|data):/.test(url) }
        browser.#listen()
        const { targetId } = await browser.call("Target.createTarget", { url: "about:blank" })
        browser.#session = (await browser.call("Target.attachToTarget", { targetId, flatten: true })).sessionId
        for (const domain of ["Runtime", "Network", "Page", "Log"]) await browser.call(`${domain}.enable`)
        await browser.call("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: scratch })
        return browser
    }

    #listen() {
        const [, , , , output] = this.#process.stdio
        let buffer = ""
        output.setEncoding("utf8").on("data", chunk => {
            const messages = (buffer + chunk).split("\0")
            buffer = messages.pop()
            for (const text of messages) this.#receive(JSON.parse(text))
        })
    }

    #receive({ id, method, params, result, error }) {
        if (id !== undefined) this.#waiting.get(id)?.({ result, error })
        if (method === "Runtime.exceptionThrown") this.faults.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
        if (method === "Log.entryAdded" && params.entry.level === "error") this.faults.push(params.entry.text)
        if (method === "Network.requestWillBeSent" && !this.allowed.test(params.request.url)) this.faults.push(params.request.url)
    }

    call(method, params = {}) {
        const id = ++this.#count
        return new Promise((done, fail) => {
            const timer = setTimeout(() => fail(new Error(`${method} took too long`)), 30000)
            this.#waiting.set(id, ({ result, error }) => {
                clearTimeout(timer)
                this.#waiting.delete(id)
                if (error) fail(new Error(`${method}: ${error.message}`)); else done(result)
            })
            this.#process.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId: this.#session })}\0`)
        })
    }

    async run(expression) {
        const { result, exceptionDetails } = await this.call("Runtime.evaluate", { expression, returnByValue: true })
        assert.equal(exceptionDetails, undefined, `${expression}: ${exceptionDetails?.exception?.description}`)
        return result.value
    }

    text(id) { return this.run(`document.getElementById(${JSON.stringify(id)}).textContent`) }

    async size(width, height) {
        await this.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false })
    }

    async visit(path) {
        const url = /^https?:/.test(path) ? path : pathToFileURL(path).href
        await this.call("Page.navigate", { url })
        await until(() => this.run(`location.href === ${JSON.stringify(url)} && document.readyState === "complete"`), url)
        assert.equal(await this.run("document.documentElement.scrollWidth <= window.innerWidth"), true, `${path} scrolls sideways`)
        assert.deepEqual(this.faults, [])
    }

    async click(selector) {
        const at = await this.run(`(() => {
            const target = document.querySelector(${JSON.stringify(selector)})
            target.scrollIntoView({ block: "nearest" })
            const { x, y, width, height } = target.getBoundingClientRect()
            return { x: x + width / 2, y: y + height / 2 }
        })()`)
        await this.drag(at, at)
    }

    async drag(from, to) {
        const button = { button: "left", clickCount: 1 }
        await this.call("Input.dispatchMouseEvent", { type: "mousePressed", ...from, ...button })
        if (to !== from) await this.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...to, button: "left", buttons: 1 })
        await this.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...to, ...button })
    }

    async press(key, modifiers = 0) {
        await this.call("Input.dispatchKeyEvent", { type: "keyDown", key, modifiers })
        await this.call("Input.dispatchKeyEvent", { type: "keyUp", key, modifiers })
    }

    async choose(selector, path) {
        const { root: { nodeId: page } } = await this.call("DOM.getDocument")
        const { nodeId } = await this.call("DOM.querySelector", { nodeId: page, selector })
        await this.call("DOM.setFileInputFiles", { nodeId, files: [path] })
    }

    async close() {
        if (this.#process.exitCode === null) {
            const ended = once(this.#process, "exit")
            this.#process.kill()
            await ended
        }
        rmSync(scratch, { recursive: true, force: true, maxRetries: 5 })
    }
}

export const readLines = path => readFileSync(path, "utf8").trim().split("\n")
