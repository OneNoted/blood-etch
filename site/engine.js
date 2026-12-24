const waiting = new Map()
let worker
let last = 0

export function ask(request) {
    worker ??= start()
    const id = ++last
    return new Promise(done => {
        waiting.set(id, done)
        worker.postMessage({ id, request })
    })
}

function start() {
    const worker = new Worker(new URL("worker.js", import.meta.url), { type: "module" })
    worker.onmessage = ({ data: { id, reply } }) => {
        waiting.get(id)(reply)
        waiting.delete(id)
    }
    return worker
}

export function newest(work) {
    let busy = false
    let next = null
    return async function run(input) {
        next = [input]
        if (busy) return
        busy = true
        while (next) {
            const [current] = next
            next = null
            await work(current)
        }
        busy = false
    }
}

export function save(name, content, type = "text/plain") {
    const link = document.createElement("a")
    link.download = name
    link.href = URL.createObjectURL(new Blob([content], { type }))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export const unpack = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
