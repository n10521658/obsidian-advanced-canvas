// Added by an LLM agent
import { Menu } from "obsidian"
import { Canvas, CanvasEdge, CanvasNode } from "src/@types/Canvas"
import CanvasHelper from "src/utils/canvas-helper"
import CanvasExtension from "./canvas-extension"

type EdgeDirection = 'incoming' | 'outgoing'

interface DirectionOption {
  direction: EdgeDirection
  commandId: string
  commandName: string
  menuLabel: string
  icon: string
}

const DIRECTION_OPTIONS: DirectionOption[] = [
  {
    direction: 'incoming',
    commandId: 'color-incoming-edges-to-node',
    commandName: 'Color incoming edges to match node',
    menuLabel: 'Incoming edges',
    icon: 'arrow-left'
  },
  {
    direction: 'outgoing',
    commandId: 'color-outgoing-edges-to-node',
    commandName: 'Color outgoing edges to match node',
    menuLabel: 'Outgoing edges',
    icon: 'arrow-right'
  }
]

/**
 * Added by an LLM agent.
 *
 * Colors all incoming or outgoing edges of the selected nodes to match each node's own
 * color (clearing the edge color when the node has no color). Exposed as commands and as
 * a "Color edges to match node" submenu in the node and selection context menus.
 */
export default class ColorEdgesFromNodeCanvasExtension extends CanvasExtension {
  private registered = false

  isEnabled() { return 'colorEdgesFromNodeFeatureEnabled' as const }

  init() {
    // Guard against duplicate registrations if the feature is live-toggled off and back on
    if (this.registered) return
    this.registered = true

    for (const option of DIRECTION_OPTIONS) {
      this.plugin.addCommand({
        id: option.commandId,
        name: option.commandName,
        checkCallback: CanvasHelper.canvasCommand(
          this.plugin,
          (canvas: Canvas) => this.isActive() && !canvas.readonly && this.hasEdges(canvas, this.getSelectedNodes(canvas), option.direction),
          (canvas: Canvas) => this.colorEdgesForNodes(canvas, this.getSelectedNodes(canvas), option.direction)
        )
      })
    }

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      'canvas:selection-menu',
      (menu: Menu, canvas: Canvas) => this.addColorEdgesMenuItems(menu, canvas, this.getSelectedNodes(canvas))
    ))

    this.plugin.registerEvent(this.plugin.app.workspace.on(
      'canvas:node-menu',
      (menu: Menu, node: CanvasNode) => {
        const selectedNodes = this.getSelectedNodes(node.canvas)
        const targetNodes = selectedNodes.includes(node) ? selectedNodes : [node]
        this.addColorEdgesMenuItems(menu, node.canvas, targetNodes)
      }
    ))
  }

  private getSelectedNodes(canvas: Canvas): CanvasNode[] {
    return canvas.getSelectionData().nodes
      .map(nodeData => canvas.nodes.get(nodeData.id))
      .filter((node): node is CanvasNode => node !== undefined)
  }

  private getEdgesInDirection(canvas: Canvas, node: CanvasNode, direction: EdgeDirection): CanvasEdge[] {
    return canvas.getEdgesForNode(node).filter(edge =>
      direction === 'incoming' ? edge.to.node === node : edge.from.node === node
    )
  }

  private hasEdges(canvas: Canvas, nodes: CanvasNode[], direction: EdgeDirection): boolean {
    return nodes.some(node => this.getEdgesInDirection(canvas, node, direction).length > 0)
  }

  private addColorEdgesMenuItems(menu: Menu, canvas: Canvas, nodes: CanvasNode[]) {
    if (!this.isActive() || canvas.readonly || nodes.length === 0) return

    const availableOptions = DIRECTION_OPTIONS.filter(option =>
      this.hasEdges(canvas, nodes, option.direction)
    )
    if (availableOptions.length === 0) return

    menu.addItem(item => {
      item.setTitle('Color edges to match node')
        .setIcon('paintbrush')

      const submenu = item.setSubmenu()
      for (const option of availableOptions) {
        submenu.addItem(subItem => {
          subItem.setTitle(option.menuLabel)
            .setIcon(option.icon)
            .onClick(() => this.colorEdgesForNodes(canvas, nodes, option.direction))
        })
      }
    })
  }

  private colorEdgesForNodes(canvas: Canvas, nodes: CanvasNode[], direction: EdgeDirection) {
    let changed = false

    for (const node of nodes) {
      const targetColor = node.color || ''

      for (const edge of this.getEdgesInDirection(canvas, node, direction)) {
        const previousColor = edge.color || ''
        edge.setColor(targetColor)
        if ((edge.color || '') !== previousColor) changed = true
      }
    }

    if (!changed) return

    // Single undo step for the whole multi-node operation (requestSave(false) must not push a second one)
    canvas.pushHistory(canvas.getData())
    canvas.requestSave(false)
  }
}
