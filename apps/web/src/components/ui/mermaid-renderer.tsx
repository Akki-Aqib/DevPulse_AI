"use client"

import { useEffect, useRef, useState } from "react"

interface MermaidRendererProps {
  chart: string
  className?: string
}

export function MermaidRenderer({ chart, className = "" }: MermaidRendererProps) {
  const [svg, setSvg] = useState<string>("")
  const [error, setError] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true

    async function renderChart() {
      if (!chart) return
      setError(null)
      setSvg("")

      try {
        // Dynamically import mermaid to avoid SSR issues
        const mermaid = (await import("mermaid")).default
        
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "loose",
          fontFamily: "var(--font-mono, monospace)",
          themeVariables: {
            background: "#09090b",
            primaryColor: "#0f172a",
            primaryTextColor: "#f4f4f5",
            lineColor: "rgba(16, 185, 129, 0.4)",
            arrowheadColor: "#10b981",
          }
        })

        const id = `mermaid-${Math.floor(Math.random() * 1000000)}`
        
        // Render diagram
        const { svg: renderedSvg } = await mermaid.render(id, chart)
        
        if (active) {
          setSvg(renderedSvg)
        }
      } catch (err) {
        console.error("Failed to render Mermaid chart:", err)
        if (active) {
          setError("Failed to render diagram. Check Mermaid syntax.")
        }
      }
    }

    void renderChart()

    return () => {
      active = false
    }
  }, [chart])

  return (
    <div className={`w-full overflow-auto bg-zinc-950/40 border border-zinc-900 rounded-xl p-6 ${className}`}>
      {error ? (
        <div className="text-red-400 text-xs font-mono">{error}</div>
      ) : svg ? (
        <div 
          ref={containerRef}
          className="flex justify-center select-none"
          dangerouslySetInnerHTML={{ __html: svg }} 
        />
      ) : (
        <div className="flex justify-center items-center py-12 text-zinc-500 text-xs font-mono">
          <span className="animate-pulse">Compiling architecture diagram...</span>
        </div>
      )}
    </div>
  )
}
