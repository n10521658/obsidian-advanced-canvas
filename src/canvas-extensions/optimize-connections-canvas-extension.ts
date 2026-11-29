// Added by an LLM agent
import { Menu } from "obsidian"
import { Side } from "src/@types/AdvancedJsonCanvas"
import { Canvas, CanvasNode } from "src/@types/Canvas"
import BBoxHelper from "src/utils/bbox-helper"
import CanvasHelper from "src/utils/canvas-helper"
import CanvasExtension from "./canvas-extension"

export type HorizontalFlow = 'any' | 'left-to-right' | 'right-to-left'
export type VerticalFlow = 'any' | 'top-to-bottom' | 'bottom-to-top'
type OptimizeMode = 'shortest-path' | 'preserve-axes'

const ALL_SIDES: Side[] = ['top', 'bottom', 'left', 'right']

/**
 * Added by an LLM agent.
 *
 * Port of "Optimize Canvas Connections" into Advanced Canvas, with configurable
 * horizontal (left-to-right / right-to-left) and vertical (top-to-bottom / bottom-to-top)
 * edge flow directions.
 */
export default class OptimizeConnectionsCanvasExtension extends CanvasExtension {
  isEnabled() { return 'optimizeConnectionsFeatureEnabled' as const }

  init() {
    this.plugin.addCommand({
      id: 'optimize-connections-shortest-path',
      name: 'Optimize connections (shortest path)',
      checkCallback: CanvasHelper.canvasCommand(
        this.plugin,
        (canvas: Canvas) => !canvas.readonly,
        (canvas: Canvas) => this.optimize(canvas, 'shortest-path')
      )
    })

    this.plugin.addCommand({
      id: 'optimize-connections-preserve-axes',
      name: 'Optimize connections (preserve axes)',
      checkCallback: CanvasHelper.canvasCommand(
        this.plugin,
        (canvas: Canvas) => !canvas.readonly,
        (canvas: Canvas) => this.optimize(canvas, 'preserve-axes')
      )
    })

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      'canvas:selection-menu',
      (menu: Menu, canvas: Canvas) => this.addOptimizeMenuItems(menu, canvas)
    ))

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      'canvas:node-menu',
      (menu: Menu, node: CanvasNode) => {
        const selectedNodes = this.getSelectedNodes(node.canvas)
        if (!selectedNodes.includes(node)) return

        this.addOptimizeMenuItems(menu, node.canvas)
      }
    ))
  }

  private getSelectedNodes(canvas: Canvas): CanvasNode[] {
    return canvas.getSelectionData().nodes
      .map(nodeData => canvas.nodes.get(nodeData.id))
      .filter(node => node !== undefined) as CanvasNode[]
  }

  private addOptimizeMenuItems(menu: Menu, canvas: Canvas) {
    if (canvas.readonly) return

    menu.addItem(item => {
      item.setTitle('Optimize connections')
        .setIcon('git-commit-horizontal')

      const submenu = item.setSubmenu()
      submenu.addItem(subItem => {
        subItem.setTitle('Shortest path')
        subItem.onClick(() => this.optimize(canvas, 'shortest-path'))
      })
      submenu.addItem(subItem => {
        subItem.setTitle('Preserve axes')
        subItem.onClick(() => this.optimize(canvas, 'preserve-axes'))
      })
    })
  }

  private getAllowedSides(direction: 'outgoing' | 'incoming'): Side[] {
    const horizontalFlow = this.plugin.settings.getSetting('optimizeConnectionsHorizontalFlow') as HorizontalFlow
    const verticalFlow = this.plugin.settings.getSetting('optimizeConnectionsVerticalFlow') as VerticalFlow

    const allowed: Side[] = []

    if (horizontalFlow === 'any') {
      allowed.push('left', 'right')
    } else if (horizontalFlow === 'left-to-right') {
      // Incoming on left, outgoing on right
      allowed.push(direction === 'outgoing' ? 'right' : 'left')
    } else if (horizontalFlow === 'right-to-left') {
      // Incoming on right, outgoing on left
      allowed.push(direction === 'outgoing' ? 'left' : 'right')
    }

    if (verticalFlow === 'any') {
      allowed.push('top', 'bottom')
    } else if (verticalFlow === 'top-to-bottom') {
      // Incoming on top, outgoing on bottom
      allowed.push(direction === 'outgoing' ? 'bottom' : 'top')
    } else if (verticalFlow === 'bottom-to-top') {
      // Incoming on bottom, outgoing on top
      allowed.push(direction === 'outgoing' ? 'top' : 'bottom')
    }

    return allowed
  }

  private applyAllowedSides(candidates: Side[], allowed: Side[]): Side[] {
    const filtered = candidates.filter(side => allowed.includes(side))
    if (filtered.length > 0) return filtered
    if (allowed.length > 0) return allowed
    return ALL_SIDES
  }

  private getCandidatesForMode(currentSide: Side, mode: OptimizeMode): Side[] {
    if (mode === 'shortest-path') return ALL_SIDES

    return currentSide === 'top' || currentSide === 'bottom'
      ? ['top', 'bottom']
      : ['left', 'right']
  }

  private optimize(canvas: Canvas, mode: OptimizeMode) {
    const selectedIds = new Set<string>()
    for (const element of canvas.selection) {
      selectedIds.add(element.id)
    }
    const applyToAll = selectedIds.size === 0

    const allowedOutgoing = this.getAllowedSides('outgoing')
    const allowedIncoming = this.getAllowedSides('incoming')

    let changed = false

    for (const edge of canvas.edges.values()) {
      const fromNode = edge.from.node
      const toNode = edge.to.node
      if (!fromNode || !toNode) continue

      const edgeData = edge.getData()

      let fromPossibilities: Side[] = [edgeData.fromSide]
      if (applyToAll || selectedIds.has(fromNode.id)) {
        fromPossibilities = this.applyAllowedSides(
          this.getCandidatesForMode(edgeData.fromSide, mode),
          allowedOutgoing
        )
      }

      let toPossibilities: Side[] = [edgeData.toSide]
      if (applyToAll || selectedIds.has(toNode.id)) {
        toPossibilities = this.applyAllowedSides(
          this.getCandidatesForMode(edgeData.toSide, mode),
          allowedIncoming
        )
      }

      const fromBBox = fromNode.getBBox()
      const toBBox = toNode.getBBox()

      let bestFromSide = edgeData.fromSide
      let bestToSide = edgeData.toSide
      let bestDistance = Infinity

      for (const fromSide of fromPossibilities) {
        const fromPoint = BBoxHelper.getCenterOfBBoxSide(fromBBox, fromSide)

        for (const toSide of toPossibilities) {
          const toPoint = BBoxHelper.getCenterOfBBoxSide(toBBox, toSide)
          const distance = (toPoint.x - fromPoint.x) ** 2 + (toPoint.y - fromPoint.y) ** 2

          if (distance < bestDistance) {
            bestDistance = distance
            bestFromSide = fromSide
            bestToSide = toSide
          }
        }
      }

      if (bestFromSide !== edgeData.fromSide || bestToSide !== edgeData.toSide) {
        edge.setData({
          ...edgeData,
          fromSide: bestFromSide,
          toSide: bestToSide
        })
        changed = true
      }
    }

    if (changed) {
      canvas.pushHistory(canvas.getData())
      canvas.requestSave(false)
    }
  }
}
