"use client"

import { useState, useEffect, useRef } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { api } from "@/lib/api"

interface GraphNode {
  id: string
  label: string
  type: "file" | "class" | "function" | "method"
  language?: string
  file?: string
  line_start?: number
  line_end?: number
  // Visual positions calculated on mount
  x?: number
  y?: number
}

interface GraphEdge {
  id: string
  source: string
  target: string
  type: "import" | "contains"
}

interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

const LANG_COLORS: Record<string, string> = {
  typescript: "#3178c6",
  javascript: "#f1e05a",
  python: "#3572A5",
  rust: "#dea584",
  go: "#00ADD8",
  java: "#b07219",
  c: "#555555",
}

export default function RepoGraphPage() {
  const params = useParams()
  const router = useRouter()
  const repoId = params?.repoId as string
  
  const [data, setData] = useState<GraphData | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null)
  const [hoveredNode, setHoveredNode] = useState<string | null>(null)
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set())
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const isDragging = useRef(false)
  const dragStart = useRef({ x: 0, y: 0 })

  useEffect(() => {
    async function loadGraph() {
      try {
        const res = await api.get<{ success: boolean; data: GraphData }>(`/api/repos/${repoId}/graph`)
        // Compute basic layouts for nodes if not present
        const graph = res.data
        layoutGraph(graph)
        setData(graph)
      } catch (err) {
        console.error("Failed to load repo graph:", err)
      } finally {
        setLoading(false)
      }
    }
    if (repoId) loadGraph()
  }, [repoId])

  // Simple layout algorithm: group by directories and arrange in a grid/circle
  const layoutGraph = (graph: GraphData) => {
    const fileNodes = graph.nodes.filter(n => n.type === "file")
    const symbolNodes = graph.nodes.filter(n => n.type !== "file")
    
    // Group files by their parent directories
    const dirGroups: Record<string, GraphNode[]> = {}
    fileNodes.forEach(node => {
      const parts = node.id.split("/")
      const dir = parts.slice(0, -1).join("/") || "root"
      if (!dirGroups[dir]) dirGroups[dir] = []
      dirGroups[dir]!.push(node)
    })

    const dirs = Object.keys(dirGroups)
    
    // Position directory clusters in a circle
    dirs.forEach((dir, dirIdx) => {
      const angle = (dirIdx / dirs.length) * 2 * Math.PI
      const radius = 280 + dirs.length * 20
      const dirX = Math.cos(angle) * radius + 450
      const dirY = Math.sin(angle) * radius + 350

      // Position files in a small grid within their directory cluster
      const files = dirGroups[dir] || []
      files.forEach((file, fileIdx) => {
        const fileAngle = (fileIdx / files.length) * 2 * Math.PI
        const fileRadius = 40 + files.length * 8
        file.x = dirX + Math.cos(fileAngle) * fileRadius
        file.y = dirY + Math.sin(fileAngle) * fileRadius

        // Position internal symbols (methods, functions) radially around the file node
        const childSymbols = symbolNodes.filter(s => s.file === file.id)
        childSymbols.forEach((sym, symIdx) => {
          const symAngle = (symIdx / childSymbols.length) * 2 * Math.PI
          const symRadius = 35
          sym.x = file.x! + Math.cos(symAngle) * symRadius
          sym.y = file.y! + Math.sin(symAngle) * symRadius
        })
      })
    })
  }

  // Mouse handlers for dragging/panning the canvas
  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true
    dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return
    setPan({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    })
  }

  const handleMouseUp = () => {
    isDragging.current = false
  }

  const handleZoom = (factor: number) => {
    setZoom(prev => Math.max(0.3, Math.min(2.5, prev * factor)))
  }

  const toggleFolder = (folder: string) => {
    setCollapsedFolders(prev => {
      const next = new Set(prev)
      if (next.has(folder)) next.delete(folder)
      else next.add(folder)
      return next
    })
  }

  // Filter nodes/edges based on collapsed folders
  const getVisibleElements = () => {
    if (!data) return { nodes: [], edges: [] }

    const collapsedFiles = new Set<string>()
    const visibleNodes: GraphNode[] = []
    const visibleEdges: GraphEdge[] = []

    // 1. Group files by parent directories to see if they're collapsed
    data.nodes.forEach(node => {
      if (node.type === "file") {
        const parts = node.id.split("/")
        const parentDirs: string[] = []
        for (let i = 1; i <= parts.length - 1; i++) {
          parentDirs.push(parts.slice(0, i).join("/"))
        }
        
        const isCollapsed = parentDirs.some(dir => collapsedFolders.has(dir))
        if (isCollapsed) {
          collapsedFiles.add(node.id)
        } else {
          visibleNodes.push(node)
        }
      }
    })

    // Add symbols that belong to visible files
    data.nodes.forEach(node => {
      if (node.type !== "file" && node.file && !collapsedFiles.has(node.file)) {
        visibleNodes.push(node)
      }
    })

    // Filter edges
    data.edges.forEach(edge => {
      const sourceNode = data.nodes.find(n => n.id === edge.source)
      const targetNode = data.nodes.find(n => n.id === edge.target)

      if (sourceNode && targetNode) {
        const sourceVisible = visibleNodes.some(n => n.id === edge.source)
        const targetVisible = visibleNodes.some(n => n.id === edge.target)
        if (sourceVisible && targetVisible) {
          visibleEdges.push(edge)
        }
      }
    })

    // Add folder placeholder nodes for collapsed folders
    collapsedFolders.forEach(folder => {
      // Find average position of files in this folder to place folder node
      const folderFiles = data.nodes.filter(n => n.type === "file" && n.id.startsWith(folder))
      let avgX = 450
      let avgY = 350
      if (folderFiles.length > 0) {
        avgX = folderFiles.reduce((acc, curr) => acc + (curr.x || 0), 0) / folderFiles.length
        avgY = folderFiles.reduce((acc, curr) => acc + (curr.y || 0), 0) / folderFiles.length
      }

      visibleNodes.push({
        id: `folder:${folder}`,
        label: folder.split("/").pop() || folder,
        type: "file", // Render folder like a special file node
        x: avgX,
        y: avgY,
      })
    })

    return { nodes: visibleNodes, edges: visibleEdges }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#060608]">
        <div className="animate-spin w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </div>
    )
  }

  const { nodes, edges } = getVisibleElements()

  // Get unique directories from dataset
  const allDirectories = Array.from(new Set(
    data?.nodes
      .filter(n => n.type === "file")
      .map(n => n.id.split("/").slice(0, -1).join("/"))
      .filter(d => d !== "")
  ) || [])

  // Highlight logic for dependencies
  const highlightSource = hoveredNode || selectedNode?.id
  const connectedNodes = new Set<string>()
  if (highlightSource && data) {
    connectedNodes.add(highlightSource)
    data.edges.forEach(edge => {
      if (edge.source === highlightSource) connectedNodes.add(edge.target)
      if (edge.target === highlightSource) connectedNodes.add(edge.source)
    })
  }

  return (
    <div className="flex h-screen bg-[#060608] text-zinc-100 overflow-hidden font-sans">
      
      {/* ─── Sidebar: File list & Folder collapse toggles ─── */}
      <aside className="w-80 border-r border-zinc-800 bg-[#09090b]/80 backdrop-blur-md p-6 flex flex-col justify-between overflow-y-auto">
        <div className="space-y-6">
          <div>
            <Link href={`/dashboard/repos`} className="text-xs text-zinc-500 hover:text-white transition-colors flex items-center gap-1 mb-4">
              ← Repositories
            </Link>
            <h2 className="text-base font-bold text-white">Architecture Graph</h2>
            <p className="text-xs text-zinc-500 mt-1">Explore file modules and code structures</p>
          </div>

          {/* Directory Toggles */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-3">Folders</h3>
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-2">
              {allDirectories.map(dir => {
                const isCollapsed = collapsedFolders.has(dir)
                return (
                  <button
                    key={dir}
                    onClick={() => toggleFolder(dir)}
                    className="w-full flex items-center justify-between text-xs p-2 rounded-lg bg-zinc-950/40 border border-zinc-900 hover:border-zinc-800 text-zinc-400 hover:text-zinc-200 transition-all text-left"
                  >
                    <span className="truncate font-mono">{dir}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${isCollapsed ? "bg-zinc-800 text-zinc-500" : "bg-emerald-500/10 text-emerald-400"}`}>
                      {isCollapsed ? "Collapsed" : "Active"}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Controls list */}
          <div className="bg-zinc-950/40 p-4 border border-zinc-900 rounded-xl space-y-3">
            <h4 className="text-xs font-semibold text-zinc-400">Navigation Controls</h4>
            <div className="flex gap-2">
              <button onClick={() => handleZoom(1.2)} className="flex-1 py-1.5 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded text-xs">Zoom In</button>
              <button onClick={() => handleZoom(0.8)} className="flex-1 py-1.5 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded text-xs">Zoom Out</button>
              <button onClick={() => setPan({ x: 0, y: 0 })} className="flex-1 py-1.5 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded text-xs">Reset</button>
            </div>
            <p className="text-[10px] text-zinc-600 leading-normal font-mono">DRAG CANVAS TO PAN. CLICK NODES TO PIN SELECTION.</p>
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-900 text-[10px] text-zinc-600 font-mono">
          DevPulse Codebase Telemetry Graph
        </div>
      </aside>

      {/* ─── Interactive SVG Canvas Area ─── */}
      <main className="flex-1 relative overflow-hidden select-none bg-zinc-950/30">
        
        {/* Canvas background dot grid */}
        <div className="absolute inset-0 dot-grid opacity-[0.15] pointer-events-none" />

        {/* SVG Drawing Canvas */}
        <svg
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            
            {/* Draw Edges */}
            {edges.map(edge => {
              const sourceNode = data?.nodes.find(n => n.id === edge.source)
              const targetNode = data?.nodes.find(n => n.id === edge.target)

              if (!sourceNode || !targetNode || sourceNode.x === undefined || targetNode.x === undefined || sourceNode.y === undefined || targetNode.y === undefined) return null

              const isHighlighted = highlightSource
                ? (edge.source === highlightSource || edge.target === highlightSource)
                : false
              
              const isDimmed = highlightSource && !isHighlighted

              return (
                <path
                  key={edge.id}
                  d={`M ${sourceNode.x} ${sourceNode.y} Q ${(sourceNode.x + targetNode.x) / 2} ${(sourceNode.y + targetNode.y) / 2 + (edge.type === "import" ? 15 : 0)} ${targetNode.x} ${targetNode.y}`}
                  fill="none"
                  stroke={
                    edge.type === "contains"
                      ? "rgba(255,255,255,0.08)"
                      : (isHighlighted ? "#10b981" : "rgba(139, 92, 246, 0.25)")
                  }
                  strokeWidth={isHighlighted ? 2 : 1.2}
                  strokeDasharray={edge.type === "contains" ? "3,3" : undefined}
                  style={{
                    opacity: isDimmed ? 0.05 : 1,
                    transition: "opacity 0.3s, stroke 0.3s, stroke-width 0.3s"
                  }}
                />
              )
            })}

            {/* Draw Nodes */}
            {nodes.map(node => {
              if (node.x === undefined || node.y === undefined) return null

              const isHighlighted = highlightSource ? connectedNodes.has(node.id) : true
              const isCenterNode = node.id === highlightSource
              const isDimmed = highlightSource && !isHighlighted
              
              const isFolder = node.id.startsWith("folder:")
              const fileColor = node.language ? (LANG_COLORS[node.language] || "#71717a") : "#a855f7"

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedNode(node)
                  }}
                  onMouseEnter={() => setHoveredNode(node.id)}
                  onMouseLeave={() => setHoveredNode(null)}
                  className="cursor-pointer"
                  style={{
                    opacity: isDimmed ? 0.15 : 1,
                    transition: "opacity 0.3s"
                  }}
                >
                  {/* Outer glow ring for active / highlighted nodes */}
                  {isCenterNode && (
                    <circle
                      r={node.type === "file" ? 18 : 12}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth={1.5}
                      className="animate-pulse"
                    />
                  )}

                  {/* Core Node Circle */}
                  <circle
                    r={node.type === "file" ? 11 : 6}
                    fill={
                      isFolder
                        ? "#f59e0b"
                        : (node.type === "file" ? fileColor : "#ffffff")
                    }
                    stroke="#060608"
                    strokeWidth={1.8}
                    className="transition-colors duration-200"
                  />

                  {/* Label */}
                  <text
                    y={node.type === "file" ? 22 : 16}
                    textAnchor="middle"
                    fill={isCenterNode ? "#ffffff" : "#a1a1aa"}
                    fontSize={node.type === "file" ? "10px" : "8px"}
                    fontWeight={node.type === "file" ? "600" : "500"}
                    className="font-mono select-none pointer-events-none drop-shadow-md"
                  >
                    {node.label}
                  </text>
                </g>
              )
            })}
          </g>
        </svg>

        {/* ─── Sliding Details Drawer Panel ─── */}
        {selectedNode && (
          <div className="absolute right-6 top-6 bottom-6 w-96 bg-[#09090b]/90 border border-zinc-800 rounded-2xl p-6 shadow-2xl flex flex-col justify-between backdrop-blur-xl animate-scale-in">
            <div className="space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between">
                <div>
                  <span className={`text-[9px] uppercase tracking-wider font-bold px-2 py-0.5 rounded ${
                    selectedNode.type === "file" ? "bg-purple-500/15 text-purple-400" : "bg-teal-500/15 text-teal-400"
                  }`}>
                    {selectedNode.type}
                  </span>
                  <h3 className="text-base font-bold text-white font-mono mt-2.5 break-all">{selectedNode.label}</h3>
                  {selectedNode.file && (
                    <p className="text-[10px] text-zinc-500 font-mono mt-1">Location: {selectedNode.file}</p>
                  )}
                </div>
                <button
                  onClick={() => setSelectedNode(null)}
                  className="w-6 h-6 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-800 flex items-center justify-center transition-all"
                >
                  ✕
                </button>
              </div>

              {/* Node Details Meta */}
              <div className="space-y-4">
                {selectedNode.type === "file" ? (
                  <div className="bg-zinc-950/60 p-4 border border-zinc-900 rounded-xl text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Language:</span>
                      <span className="text-zinc-300 font-semibold uppercase">{selectedNode.language || "Unknown"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Import Dependencies:</span>
                      <span className="text-zinc-300 font-mono">
                        {data?.edges.filter(e => e.source === selectedNode.id && e.type === "import").length || 0}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Dependents:</span>
                      <span className="text-zinc-300 font-mono">
                        {data?.edges.filter(e => e.target === selectedNode.id && e.type === "import").length || 0}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-zinc-950/60 p-4 border border-zinc-900 rounded-xl text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Scope Type:</span>
                      <span className="text-zinc-300 font-semibold capitalize">{selectedNode.type}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Lines:</span>
                      <span className="text-zinc-300 font-mono">L{selectedNode.line_start} - L{selectedNode.line_end}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions: Link into Q&A Context */}
            <div className="space-y-2">
              <button
                onClick={() => {
                  const targetQuery = selectedNode.type === "file" 
                    ? `Explain the purpose and structure of the file: ${selectedNode.id}`
                    : `Explain the symbol '${selectedNode.label}' defined inside ${selectedNode.file}`
                  // Navigate to repo chat session and preload query parameter
                  router.push(`/dashboard/chat/new?repoId=${repoId}&q=${encodeURIComponent(targetQuery)}`)
                }}
                className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-1.5"
              >
                <span>Ask DevPulse about this node</span>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </button>
            </div>

          </div>
        )}
      </main>

    </div>
  )
}
