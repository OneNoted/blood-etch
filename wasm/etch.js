const encoder = new TextEncoder()
const decoder = new TextDecoder()

export async function loadEtch(bytes) {
    const { instance } = await WebAssembly.instantiate(bytes)
    const { memory, blood_alloc, blood_free, etch_answer, __wasm_call_ctors } = instance.exports
    __wasm_call_ctors?.()
    let room = 1 << 16
    return request => {
        const words = encoder.encode(JSON.stringify(request))
        const question = blood_alloc(words.length, 1) >>> 0
        new Uint8Array(memory.buffer, question, words.length).set(words)
        try {
            while (true) {
                const reply = blood_alloc(room, 1) >>> 0
                const length = etch_answer(question, words.length, reply, room) >>> 0
                const text = length <= room && decoder.decode(new Uint8Array(memory.buffer, reply, length))
                blood_free(reply, room)
                if (text) return JSON.parse(text)
                room = length
            }
        } finally {
            blood_free(question, words.length)
        }
    }
}
