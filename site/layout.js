const PLACE = /^\s*place\s/

export const millimeters = microns => String(Number((microns / 1000).toFixed(3)))

export function place(source, ref, { face, anchor, angle }) {
    return source.split("\n").map(line => {
        const words = line.trim().split(/\s+/)
        if (!PLACE.test(line) || words[1] !== ref) return line
        words.splice(4, 4, face === 1 ? "F" : "B", ...anchor.map(millimeters), String(angle))
        return words.join(" ")
    }).join("\n")
}

export function findPlace(source, ref) {
    const lines = source.split("\n")
    const index = lines.findIndex(line => PLACE.test(line) && line.trim().split(/\s+/)[1] === ref)
    return { number: index + 1, text: lines[index] }
}

export async function pack(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
    let letters = ""
    for (const byte of bytes) letters += String.fromCharCode(byte)
    return btoa(letters).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

export async function unpackLink(code, limit = 1 << 19) {
    const bytes = Uint8Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0))
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader()
    const decoder = new TextDecoder("utf-8", { fatal: true })
    let text = ""
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
        text += decoder.decode(part.value, { stream: true })
        if (text.length > limit) throw new Error("the layout in this link is too long")
    }
    return text + decoder.decode()
}
