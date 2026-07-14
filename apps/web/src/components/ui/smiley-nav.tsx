"use client"

import { useState } from "react"

interface TabItem {
  label: string
  key: string
  href?: string
}

interface SmileyNavProps {
  tabs: TabItem[]
  activeTab: string
  onChange?: (key: string) => void
  className?: string
}

export function SmileyNav({ tabs, activeTab, onChange, className = "" }: SmileyNavProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  
  const activeIdx = tabs.findIndex(t => t.key === activeTab)
  const currentIdx = hoveredIdx !== null ? hoveredIdx : (activeIdx !== -1 ? activeIdx : 0)

  const tabWidth = 96 // 96px width per tab
  const paddingOffset = 8 // px padding on container sides
  
  // Calculate horizontal position of the smiley face center
  const smileyLeft = paddingOffset + (currentIdx * tabWidth) + (tabWidth / 2)

  return (
    <div className={`relative flex flex-col items-center ${className}`}>
      {/* ─── Smiley Character Indicator ─── */}
      <div
        className="absolute top-[-26px] -ml-[14px] pointer-events-none z-10 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
        style={{ left: `${smileyLeft}px` }}
      >
        <div className="flex flex-col items-center">
          {/* Face circle */}
          <div className="w-7 h-7 bg-white rounded-full flex flex-col items-center justify-center shadow-lg relative border border-zinc-200/50">
            {/* Eyes */}
            <div className="flex gap-1.5 mt-0.5">
              <div className="w-1.5 h-1.5 bg-zinc-900 rounded-full" />
              <div className="w-1.5 h-1.5 bg-zinc-900 rounded-full" />
            </div>
            {/* Rosy Cheeks */}
            <div className="absolute top-[12px] left-1.5 w-1 h-0.5 bg-pink-400 rounded-full" />
            <div className="absolute top-[12px] right-1.5 w-1 h-0.5 bg-pink-400 rounded-full" />
            {/* Smile */}
            <div className="w-2.5 h-1 border-b-2 border-zinc-900 rounded-b-full -mt-0.5" />
          </div>
          {/* Diamond Pointer */}
          <div className="w-3.5 h-3.5 bg-white rotate-45 -mt-2.5 border-r border-b border-zinc-200/50 shadow-sm" />
        </div>
      </div>

      {/* ─── Capsule Navbar ─── */}
      <div 
        className="flex items-center bg-[#0d0d0f]/90 border border-zinc-800/80 rounded-full shadow-2xl backdrop-blur-xl transition-colors duration-300"
        style={{
          padding: `6px ${paddingOffset}px`,
          width: `${tabs.length * tabWidth + paddingOffset * 2}px`
        }}
      >
        {tabs.map((tab, idx) => {
          const isActive = tab.key === activeTab
          const isCurrentlyHighlighted = idx === currentIdx

          return (
            <button
              key={tab.key}
              onClick={() => onChange && onChange(tab.key)}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative text-xs font-semibold select-none flex items-center justify-center transition-all duration-300 focus:outline-none"
              style={{
                width: `${tabWidth}px`,
                height: "32px"
              }}
            >
              {/* Background capsule for active/hovered state */}
              {isCurrentlyHighlighted && (
                <span className="absolute inset-0 bg-zinc-900 border border-zinc-800/40 rounded-full transition-all duration-300 -z-10 animate-scale-in" />
              )}
              <span className={`transition-colors duration-300 ${isCurrentlyHighlighted ? "text-white" : "text-zinc-400 hover:text-zinc-200"}`}>
                {tab.label}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
