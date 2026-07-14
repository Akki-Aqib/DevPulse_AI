"use client"

import { useEffect, useState, useMemo } from "react"
import { useParams, useRouter } from "next/navigation"
import { api } from "@/lib/api"
import { mockApi } from "@/lib/mockApi"
import Link from "next/link"

interface HealthFileReport {
  file_path: string
  language: string
  complexity_score: number
  test_score: number
  churn_score: number
  total_score: number
  symbols_count: number
  lines_count: number
}

interface HealthReport {
  score: number
  files: HealthFileReport[]
}

export default function CodeHealthPage() {
  const params = useParams()
  const router = useRouter()
  const repoId = params?.repoId as string

  const [report, setReport] = useState<HealthReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [repoName, setRepoName] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  useEffect(() => {
    // Set repo name
    const repo = mockApi.getRepo(repoId) as any
    if (repo) {
      setRepoName(repo.fullName || repo.name || "")
    }

    async function fetchHealth() {
      try {
        const res = await api.get<{ success: boolean; data: HealthReport }>(`/api/repos/${repoId}/health`)
        if (res && res.data) {
          setReport(res.data)
        }
      } catch (err) {
        console.error("Failed to load health report:", err)
      } finally {
        setLoading(false)
      }
    }
    if (repoId) {
      void fetchHealth()
    }
  }, [repoId])

  const filteredFiles = useMemo(() => {
    if (!report) return []
    return report.files.filter((f) =>
      f.file_path.toLowerCase().includes(searchQuery.toLowerCase())
    )
  }, [report, searchQuery])

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
    if (score >= 60) return "text-amber-400 bg-amber-500/10 border-amber-500/20"
    return "text-red-400 bg-red-500/10 border-red-500/20"
  }

  const getGrade = (score: number) => {
    if (score >= 90) return "A"
    if (score >= 80) return "B"
    if (score >= 70) return "C"
    if (score >= 60) return "D"
    return "F"
  }

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#09090b] py-24">
        <div className="animate-spin w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full mb-4" />
        <p className="text-zinc-500 text-xs font-mono">Analyzing AST complexity and compiling code health report...</p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-auto bg-[#09090b] p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800/60 pb-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Link href={`/dashboard/repos/${repoId}`} className="hover:text-purple-400 transition-colors">
                {repoName || "Repository"}
              </Link>
              <span>/</span>
              <span className="text-zinc-400">Code Health</span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1">Codebase Health & Technical Debt</h1>
            <p className="text-xs text-zinc-500 mt-0.5">Static code metrics compiled from symbol densities, test structures, and module stability.</p>
          </div>

          <Link
            href={`/dashboard/repos/${repoId}`}
            className="px-4 py-2 border border-zinc-800 bg-[#09090b]/40 hover:bg-zinc-900/50 text-zinc-300 text-xs font-bold rounded-xl transition-all"
          >
            ← Back to Repo
          </Link>
        </div>

        {report ? (
          <>
            {/* Overview Section */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Score Gauge Card */}
              <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 flex items-center gap-6 shadow-xl">
                <div className={`w-20 h-20 rounded-full border-2 flex flex-col items-center justify-center ${getScoreColor(report.score)}`}>
                  <span className="text-2xl font-bold font-mono">{report.score}</span>
                  <span className="text-[10px] uppercase font-semibold text-zinc-500 tracking-wider">Grade {getGrade(report.score)}</span>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white">Repository Health Score</h3>
                  <p className="text-[10px] text-zinc-500 mt-1 leading-normal">
                    Aggregated health rate based on code complexity (40%), test proximity (40%), and git stability metrics (20%).
                  </p>
                </div>
              </div>

              {/* Stat Card: Complex files */}
              <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 shadow-xl space-y-2">
                <div className="text-zinc-500 text-xs">High Complexity Files</div>
                <div className="text-2xl font-bold text-white font-mono">
                  {report.files.filter((f) => f.complexity_score < 70).length}
                </div>
                <div className="text-[10px] text-zinc-500">
                  Files containing excessive symbol counts or extended module structures.
                </div>
              </div>

              {/* Stat Card: Coverage Proximity */}
              <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 shadow-xl space-y-2">
                <div className="text-zinc-500 text-xs">Test Proximity Coverage</div>
                <div className="text-2xl font-bold text-white font-mono">
                  {Math.round(
                    (report.files.filter((f) => f.test_score === 100).length / report.files.length) * 100
                  )}
                  %
                </div>
                <div className="text-[10px] text-zinc-500">
                  Proportion of source modules matching local test configurations.
                </div>
              </div>
            </div>

            {/* Health Table Section */}
            <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl shadow-xl overflow-hidden">
              <div className="p-6 border-b border-zinc-800/60 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-white">Module Telemetry List</h3>
                  <p className="text-[10px] text-zinc-500 mt-0.5">Identified code debt sorted from worst-scoring to best.</p>
                </div>

                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by file path..."
                  className="bg-zinc-950/60 border border-zinc-900 rounded-xl px-4 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/40 w-64"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-800/60 bg-zinc-900/10 text-zinc-500 text-[10px] font-semibold uppercase tracking-wider">
                      <th className="px-6 py-3.5">File Path</th>
                      <th className="px-6 py-3.5 text-center">Complexity</th>
                      <th className="px-6 py-3.5 text-center">Test Proximity</th>
                      <th className="px-6 py-3.5 text-center">Git Churn</th>
                      <th className="px-6 py-3.5 text-center">Health Score</th>
                      <th className="px-6 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFiles.map((file) => (
                      <tr key={file.file_path} className="border-b border-zinc-800/40 hover:bg-white/[0.01] transition-colors">
                        <td className="px-6 py-4">
                          <div className="text-xs text-zinc-200 font-mono font-medium max-w-sm truncate" title={file.file_path}>
                            {file.file_path}
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5 capitalize">
                            {file.language} · {file.lines_count} lines
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="text-xs text-zinc-300 font-mono">{file.complexity_score}%</span>
                          <div className="text-[9px] text-zinc-500 mt-0.5">{file.symbols_count} symbols</div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          {file.test_score === 100 ? (
                            <span className="px-2 py-0.5 text-[9px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/10 rounded-full">
                              Covered
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[9px] font-semibold bg-red-500/10 text-red-400 border border-red-500/10 rounded-full">
                              Missing
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="text-xs text-zinc-300 font-mono">{file.churn_score}%</span>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-md border ${getScoreColor(file.total_score)}`}>
                            {file.total_score}%
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => {
                              const q = `Explain why \`${file.file_path}\` scored low on codebase health metrics (complexity ${file.complexity_score}%, test proximity ${file.test_score}%). Suggest refactoring improvements.`;
                              router.push(`/dashboard/chat/new?repoId=${repoId}&q=${encodeURIComponent(q)}`);
                            }}
                            className="px-3 py-1 bg-purple-600/10 border border-purple-500/20 hover:bg-purple-600 text-purple-300 hover:text-white text-[10px] font-semibold rounded-lg transition-all"
                          >
                            Explain
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-12 text-center text-xs text-zinc-500 font-mono">
            Could not compile codebase health details. Make sure the repository is fully indexed.
          </div>
        )}
      </div>
    </div>
  )
}
