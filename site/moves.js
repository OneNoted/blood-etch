const STEPS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }
const same = (a, b) => a.face === b.face && a.angle === b.angle && a.anchor.every((v, i) => v === b.anchor[i])

export class Mover {
    #offset = null
    #wasHeld = false

    constructor(drawing, { snap, locate, isTurned = () => false, choose, change = () => {}, drop = () => {} }) {
        Object.assign(this, { drawing, snap, locate, isTurned, onChoose: choose, onChange: change, onDrop: drop, poses: new Map(), chosen: null })
        this.#listen(drawing.root)
    }

    get isHeld() { return this.#offset !== null }
    get pose() { return this.poses.get(this.chosen) }

    load(parts) {
        this.poses = new Map(parts.map(({ ref, face, anchor, angle }) => [ref, { face, anchor, angle }]))
        if (!this.poses.has(this.chosen)) this.chosen = null
        this.drawing.select(this.chosen)
    }

    choose(ref) {
        this.chosen = ref
        this.drawing.select(ref)
        this.onChoose(ref)
    }

    follow() {
        const [x, y] = this.#shown().anchor
        const { anchor } = this.pose
        this.drawing.shift(this.chosen, anchor[0] - x, anchor[1] - y)
    }

    turn() { this.#put({ ...this.pose, angle: (this.pose.angle + 90) % 360 }, true) }
    flip() { this.#put({ ...this.pose, face: 3 - this.pose.face }, true) }

    #shown() { return this.drawing.scene.parts.find(({ ref }) => ref === this.chosen) }

    #put(pose, isDone) {
        const old = this.pose
        if (!same(old, pose)) {
            this.poses.set(this.chosen, pose)
            if (old.face === pose.face && old.angle === pose.angle) this.follow()
            this.onChange(this.chosen, pose)
        }
        if (isDone) this.onDrop(this.chosen, pose)
    }

    #move(anchor, isDone = false) { this.#put({ ...this.pose, anchor: this.#within(anchor) }, isDone) }

    #within(anchor) {
        const [left, top, right, bottom] = this.drawing.refs.get(this.chosen).extent
        const at = this.#shown().anchor
        const { width, height, rules: { edge } } = this.drawing.scene
        const low = [at[0] - left + edge, at[1] - top + edge]
        const high = [width - edge - (right - at[0]), height - edge - (bottom - at[1])]
        return anchor.map((v, i) => Math.min(Math.floor(high[i] / this.snap), Math.max(Math.ceil(low[i] / this.snap), Math.round(v / this.snap))) * this.snap)
    }

    #listen(root) {
        root.addEventListener("touchstart", event => { if (event.target.closest(".part")) event.preventDefault() }, { passive: false })
        root.addEventListener("pointerdown", event => {
            const part = event.target.closest(".part")
            if (!part || event.button || this.isHeld) return
            this.choose(part.dataset.ref)
            part.focus({ preventScroll: true })
            const [x, y] = this.locate(event)
            this.#offset = [this.pose.anchor[0] - x, this.pose.anchor[1] - y]
            this.#wasHeld = true
            root.setPointerCapture(event.pointerId)
            root.classList.add("held")
        })
        root.addEventListener("pointermove", event => {
            if (!this.isHeld) return
            const [x, y] = this.locate(event)
            this.#move([x + this.#offset[0], y + this.#offset[1]])
        })
        root.addEventListener("lostpointercapture", () => {
            this.#offset = null
            root.classList.remove("held")
            this.onDrop(this.chosen, this.pose)
        })
        root.addEventListener("click", event => {
            if (!this.#wasHeld && this.chosen && !event.target.closest(".part")) this.#move(this.locate(event), true)
            this.#wasHeld = false
        })
        root.addEventListener("focusin", ({ target }) => {
            if (target.dataset.ref && target.dataset.ref !== this.chosen) this.choose(target.dataset.ref)
        })
        root.addEventListener("keydown", event => {
            if (event.ctrlKey || event.metaKey || event.altKey || !this.chosen) return
            const step = STEPS[event.key]
            if (step) {
                const [dx, dy] = this.isTurned() ? [step[1], -step[0]] : step
                const reach = this.snap * (event.shiftKey ? 5 : 1)
                this.#move([this.pose.anchor[0] + dx * reach, this.pose.anchor[1] + dy * reach], true)
            } else if (event.key.toLowerCase() === "r") this.turn()
            else if (event.key.toLowerCase() === "b") this.flip()
            else return
            event.preventDefault()
        })
    }
}
