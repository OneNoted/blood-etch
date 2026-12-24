import { loadEtch } from "./etch.js"

const load = () => fetch(new URL("etch.wasm", import.meta.url)).then(reply => reply.arrayBuffer()).then(loadEtch)
let engine = load()

function settle(ask, { board, width, pitch }) {
    const start = performance.now()
    const { value: plan, error } = ask({ ask: "route", board, width, pitch })
    const spent = performance.now() - start
    const { value: open, error: fault } = ask({ ask: "inspect", board })
    if (!plan) return { open, error: error ?? fault }
    return { open, scene: ask({ ask: "inspect", board: plan.board }).value, plan, spent }
}

onmessage = async ({ data: { id, request } }) => {
    try {
        const ask = await engine
        postMessage({ id, reply: request.ask === "settle" ? settle(ask, request) : ask(request) })
    } catch (problem) {
        engine = load()
        postMessage({ id, reply: { value: null, error: { message: `The engine stopped: ${problem.message}`, document: null, line: null } } })
    }
}
