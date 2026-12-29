/* Added by an LLM agent */
import { Canvas, CanvasEdge } from "src/@types/Canvas"
import CanvasExtension from "./canvas-extension"

/** Consumed by `styles/edge-label-outline.scss` */
const OUTLINE_DATASET_KEY = 'edgeLabelOutline'
const OUTLINE_CLASS = 'ac-edge-label-outline'
const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * Adds a 1px outline around every edge label matching the edge's color and border style
 * (solid / dotted / short-dashed / long-dashed / invisible).
 *
 * Exposes `data-edge-label-outline="true"` on the canvas wrapper when the `edgeLabelOutline`
 * setting is enabled, syncs the edge's `styleAttributes.path` onto `labelElement.wrapperEl`
 * as `data-path`, and attaches an inline `<svg><rect/></svg>` overlay sibling inside
 * `labelElement.wrapperEl` so CSS can render distinct dotted / short-dashed / long-dashed
 * stroke patterns (CSS `border-style` cannot distinguish short from long dashes).
 */
export default class EdgeLabelOutlineCanvasExtension extends CanvasExtension {
  isEnabled() { return true }

  init() {
    this.plugin.registerEvent(this.plugin.app.workspace.on(
      'advanced-canvas:settings-changed',
      () => {
        for (const canvas of this.plugin.getCanvases()) this.syncCanvas(canvas)
      }
    ))

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      'advanced-canvas:canvas-changed',
      (canvas: Canvas) => this.syncCanvas(canvas)
    ))

    const syncEdge = (_canvas: Canvas, edge: CanvasEdge) => {
      if (!this.isOutlineEnabled()) return
      this.syncEdge(edge)
    }
    this.plugin.registerEvent(this.plugin.app.workspace.on('advanced-canvas:edge-added', syncEdge))
    this.plugin.registerEvent(this.plugin.app.workspace.on('advanced-canvas:edge-changed', syncEdge))
    this.plugin.registerEvent(this.plugin.app.workspace.on('advanced-canvas:edge-label-created', syncEdge))
  }

  private isOutlineEnabled(): boolean {
    return this.isActive() && !!this.plugin.settings.getSetting('edgeLabelOutline')
  }

  private syncCanvas(canvas: Canvas) {
    const wrapperEl = canvas.wrapperEl
    if (!wrapperEl) return

    if (this.isOutlineEnabled()) wrapperEl.dataset[OUTLINE_DATASET_KEY] = 'true'
    else delete wrapperEl.dataset[OUTLINE_DATASET_KEY]

    for (const edge of canvas.edges.values()) this.syncEdge(edge)
  }

  private syncEdge(edge: CanvasEdge) {
    const wrapperEl = edge.labelElement?.wrapperEl
    if (!wrapperEl) return

    const existing = wrapperEl.querySelector(`:scope > svg.${OUTLINE_CLASS}`)

    if (!this.isOutlineEnabled()) {
      existing?.remove()
      if ('path' in wrapperEl.dataset) delete wrapperEl.dataset.path
      return
    }

    if (!existing) {
      const doc = wrapperEl.ownerDocument
      const svg = doc.createElementNS(SVG_NS, 'svg')
      svg.classList.add(OUTLINE_CLASS)
      svg.setAttribute('aria-hidden', 'true')

      const rect = doc.createElementNS(SVG_NS, 'rect')
      rect.setAttribute('x', '0')
      rect.setAttribute('y', '0')
      rect.setAttribute('width', '100%')
      rect.setAttribute('height', '100%')

      svg.appendChild(rect)
      wrapperEl.appendChild(svg)
    }

    const pathStyle = this.plugin.settings.getSetting('edgesStylingFeatureEnabled')
      ? edge.getData()?.styleAttributes?.path
      : undefined
    if (pathStyle) {
      if (wrapperEl.dataset.path !== pathStyle) wrapperEl.dataset.path = pathStyle
    } else if ('path' in wrapperEl.dataset) {
      delete wrapperEl.dataset.path
    }
  }
}
