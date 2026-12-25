import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Search,
  Filter,
  ArrowUpDown,
  MapPin,
  Info,
  Sliders,
  ArrowLeft,
} from 'lucide-react'
import { getWilayah } from '@/lib/api/wilayah'
import { getProspek } from '@/lib/api/prospek'
import { rankWilayah } from '@/lib/services/priority-engine'
import { getPriorityConfig } from '@/lib/config/priority-config'
import { getPriorityConfigApi } from '@/lib/api/priority'
import type { PriorityLevel, PriorityScoreResult } from '@/lib/types'
import {
  formatHektar,
  formatNumber,
  getPriorityLevelInfo,
  getScoreColor,
  getScoreBarColor,
} from '@/lib/utils'
import { getLocalCache } from '@/lib/utils/cache'
import { MOCK_WILAYAH, MOCK_PROSPEK } from '@/lib/mock/mock-data'
import type { MasterWilayah } from '@/lib/types'

export default function PrioritasPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL')
  const [sortField, setSortField] = useState<'score' | 'luas' | 'gapoktan' | 'produksi'>('score')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [selectedResult, setSelectedResult] = useState<PriorityScoreResult | null>(null)

  // Lock body scroll saat modal detail terbuka (diperlukan untuk mobile/iOS agar background tidak ikut scroll)
  useEffect(() => {
    if (selectedResult) {
      const scrollY = window.scrollY
      document.body.style.overflow = 'hidden'
      document.body.style.position = 'fixed'
      document.body.style.top = `-${scrollY}px`
      document.body.style.width = '100%'
    } else {
      const top = document.body.style.top
      document.body.style.overflow = ''
      document.body.style.position = ''
      document.body.style.top = ''
      document.body.style.width = ''
      if (top) window.scrollTo(0, -parseInt(top))
    }
    return () => {
      const top = document.body.style.top
      document.body.style.overflow = ''
      document.body.style.position = ''
      document.body.style.top = ''
      document.body.style.width = ''
      if (top) window.scrollTo(0, -parseInt(top))
    }
  }, [selectedResult])

  const { data: wilayahList = [] } = useQuery({
    queryKey: ['wilayah'],
    queryFn: () => getWilayah(),
    initialData: () => getLocalCache<MasterWilayah[]>('wilayah_all') ?? MOCK_WILAYAH,
    initialDataUpdatedAt: 0,
  })

  const { data: prospekData } = useQuery({
    queryKey: ['prospek'],
    queryFn: () => getProspek({ limit: 100 }),
    initialData: () =>
      getLocalCache('prospek_all') ?? {
        items: MOCK_PROSPEK,
        total: MOCK_PROSPEK.length,
        page: 1,
        limit: 100,
        totalPages: 1,
      },
    initialDataUpdatedAt: 0,
  })

  const { data: priorityConfig } = useQuery({
    queryKey: ['priorityConfig'],
    queryFn: getPriorityConfigApi,
    staleTime: 1000 * 60 * 5,
  })

  const currentConfig = priorityConfig || getPriorityConfig()
  const rankedResults = rankWilayah(wilayahList, prospekData?.items || [])

  // Join full wilayah details
  const fullData = rankedResults.map((r) => {
    const rawWilayah = wilayahList.find((w) => w.idKecamatan === r.idKecamatan)
    const prospekCount = prospekData?.items.filter((p) => p.idKecamatan === r.idKecamatan).length || 0
    return {
      ...r,
      kabupaten: rawWilayah?.kabupaten || '',
      luasLahan: rawWilayah?.luasLahan || 0,
      dataPanen: rawWilayah?.dataPanen || 0,
      jumlahGapoktan: rawWilayah?.jumlahGapoktan || 0,
      komoditas: rawWilayah?.komoditas || [],
      prospekCount,
    }
  })

  // Filter
  const filteredData = fullData.filter((item) => {
    const matchSearch = item.kecamatan.toLowerCase().includes(searchQuery.toLowerCase())
    const matchPriority = priorityFilter === 'ALL' || item.level === priorityFilter
    return matchSearch && matchPriority
  })

  // Sort
  filteredData.sort((a, b) => {
    let diff = 0
    if (sortField === 'score') diff = a.score - b.score
    else if (sortField === 'luas') diff = a.luasLahan - b.luasLahan
    else if (sortField === 'gapoktan') diff = a.jumlahGapoktan - b.jumlahGapoktan
    else if (sortField === 'produksi') diff = a.dataPanen - b.dataPanen

    return sortDirection === 'desc' ? -diff : diff
  })

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection('desc')
    }
  }

  const isLoading = wilayahList.length === 0 && !prospekData

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="page-title">Ranking Prioritas Wilayah</h1>
            <p className="page-subtitle">
              Urutan wilayah kecamatan yang paling direkomendasikan untuk penetrasi prospek alsintan
            </p>
            <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 6px', fontSize: '0.75rem', color: '#64748b' }}>
              <span style={{ fontWeight: 600, color: '#334155' }}>Bobot Formula:</span>
              <span>Lahan {Math.round(currentConfig.weights.luasLahan * 100)}%</span>·
              <span>Gapoktan {Math.round(currentConfig.weights.jumlahGapoktan * 100)}%</span>·
              <span>Produksi {Math.round(currentConfig.weights.produksi * 100)}%</span>·
              <span>Pipeline {Math.round(currentConfig.weights.prospekExisting * 100)}%</span>
            </div>
          </div>
          <Link to="/peta" className="btn btn-secondary">
            <MapPin size={16} />
            Lihat pada Peta
          </Link>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="card" style={{ padding: 14 }}>
        <div className="filter-bar-responsive" style={{ justifyContent: 'space-between' }}>
          {/* Search */}
          <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 180 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Cari kecamatan..."
              className="input"
              style={{ paddingLeft: 36 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Priority filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 auto' }}>
            <Filter size={16} color="#64748b" style={{ flexShrink: 0 }} />
            <select
              className="input"
              style={{ width: '100%', minWidth: 150 }}
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="ALL">Semua Level Prioritas</option>
              <option value="TINGGI">Prioritas Tinggi</option>
              <option value="SEDANG">Prioritas Sedang</option>
              <option value="RENDAH">Prioritas Rendah</option>
            </select>
          </div>

          <div style={{ fontSize: '0.8125rem', color: '#64748b', fontWeight: 600, paddingLeft: 4 }}>
            Total Wilayah: <span style={{ color: '#16a34a' }}>{filteredData.length}</span>
          </div>
        </div>
      </div>

      {/* Main Ranking Table */}
      <div className="card">
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 60 }}>Rank</th>
                <th>Kecamatan</th>
                <th
                  onClick={() => toggleSort('luas')}
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    Luas Lahan <ArrowUpDown size={13} />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('gapoktan')}
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    Gapoktan <ArrowUpDown size={13} />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('produksi')}
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    Produksi <ArrowUpDown size={13} />
                  </div>
                </th>
                <th>Komoditas</th>
                <th
                  onClick={() => toggleSort('score')}
                  style={{ cursor: 'pointer', userSelect: 'none', width: 140 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    Priority Score <ArrowUpDown size={13} />
                  </div>
                </th>
                <th>Level Prioritas</th>
                <th>Pipeline Analis</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                [1, 2, 3, 4, 5].map((i) => (
                  <tr key={i}>
                    <td colSpan={10}>
                      <div className="skeleton" style={{ height: 28, width: '100%' }} />
                    </td>
                  </tr>
                ))
              ) : filteredData.length > 0 ? (
                filteredData.map((item) => {
                  const levelInfo = getPriorityLevelInfo(item.level as PriorityLevel)
                  return (
                    <tr key={item.idKecamatan}>
                      <td data-label="Rank">
                        <span className={`rank-badge rank-${item.rank <= 3 ? item.rank : 'other'}`}>
                          {item.rank}
                        </span>
                      </td>
                      <td data-label="Kecamatan">
                        <div>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>Kec. {item.kecamatan}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Kab. {item.kabupaten}</div>
                        </div>
                      </td>
                      <td data-label="Luas Lahan" style={{ fontWeight: 500 }}>{formatHektar(item.luasLahan)}</td>
                      <td data-label="Gapoktan">{item.jumlahGapoktan} unit</td>
                      <td data-label="Produksi">{item.dataPanen ? `${formatNumber(item.dataPanen)} Ton` : '-'}</td>
                      <td data-label="Komoditas">
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: 210 }} title={item.komoditas.join(', ')}>
                          {item.komoditas.slice(0, 3).map((k) => (
                            <span key={k} className="badge" style={{ background: '#f8fafc', color: '#334155', borderColor: '#e2e8f0', fontSize: '0.7rem', padding: '2px 7px' }}>
                              {k}
                            </span>
                          ))}
                          {item.komoditas.length > 3 && (
                            <span className="badge" style={{ background: '#f1f5f9', color: '#475569', borderColor: '#cbd5e1', fontSize: '0.7rem', padding: '2px 7px' }}>
                              +{item.komoditas.length - 3} lainnya
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Priority Score">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 120 }}>
                          <span style={{ fontWeight: 800, fontSize: '0.9375rem' }} className={getScoreColor(item.score)}>
                            {item.score}
                          </span>
                          <div className="score-bar" style={{ flex: 1, minWidth: 45 }}>
                            <div className={`score-bar-fill ${getScoreBarColor(item.score)}`} style={{ width: `${item.score}%` }} />
                          </div>
                        </div>
                      </td>
                      <td data-label="Level Prioritas">
                        <span className={`badge ${levelInfo.badge}`}>
                          {levelInfo.label}
                        </span>
                      </td>
                      <td data-label="Pipeline Analis">
                        <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: item.prospekCount > 0 ? '#16a34a' : '#94a3b8' }}>
                          {item.prospekCount} Prospek
                        </span>
                      </td>
                      <td data-label="Aksi" style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            onClick={() => setSelectedResult(item)}
                            className="btn btn-secondary btn-sm"
                            title="Detail Breakdown Skor"
                          >
                            <Info size={14} /> Detail
                          </button>
                          <Link
                            to={`/prospek?kecamatan=${item.kecamatan}`}
                            className="btn btn-primary btn-sm"
                          >
                            Prospek
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '36px 16px', color: '#94a3b8' }}>
                    Tidak ada wilayah yang sesuai dengan filter pencarian
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail Breakdown Skor */}
      {selectedResult && (
        <div
          className="bottom-sheet-overlay"
          onClick={() => setSelectedResult(null)}
        >
          <div
            className="card bottom-sheet-panel animate-slide-from-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header">
              <button
                type="button"
                onClick={() => setSelectedResult(null)}
                className="btn btn-ghost btn-icon btn-sm bs-header-back-mobile"
                style={{ color: '#64748b' }}
                title="Kembali"
              >
                <ArrowLeft size={20} />
              </button>
              <div className="bs-header-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Sliders size={18} color="#16a34a" />
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                  Breakdown Skor: Kec. {selectedResult.kecamatan}
                </h3>
              </div>
              <span className="bs-header-spacer" />
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ textAlign: 'center', padding: '12px 0', background: '#f8fafc', borderRadius: 10 }}>
                <div style={{ fontSize: '0.8125rem', color: '#64748b' }}>Total Priority Score</div>
                <div style={{ fontSize: '2.25rem', fontWeight: 800 }} className={getScoreColor(selectedResult.score)}>
                  {selectedResult.score} <span style={{ fontSize: '1rem', color: '#94a3b8' }}>/100</span>
                </div>
                <span className={`badge ${getPriorityLevelInfo(selectedResult.level).badge}`}>
                  {getPriorityLevelInfo(selectedResult.level).label}
                </span>
              </div>

              {/* Components breakdown */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Komponen Analisis Potensi:
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: 4 }}>
                    <span>Potensi Luas Lahan (Bobot 30%)</span>
                    <strong>{selectedResult.components.luasLahan}/100</strong>
                  </div>
                  <div className="score-bar">
                    <div className="score-bar-fill bg-green-500" style={{ width: `${selectedResult.components.luasLahan}%` }} />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: 4 }}>
                    <span>Kepadatan Gapoktan (Bobot 25%)</span>
                    <strong>{selectedResult.components.jumlahGapoktan}/100</strong>
                  </div>
                  <div className="score-bar">
                    <div className="score-bar-fill bg-emerald-500" style={{ width: `${selectedResult.components.jumlahGapoktan}%` }} />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: 4 }}>
                    <span>Estimasi Panen / Produksi (Bobot 25%)</span>
                    <strong>{selectedResult.components.produksi}/100</strong>
                  </div>
                  <div className="score-bar">
                    <div className="score-bar-fill bg-blue-500" style={{ width: `${selectedResult.components.produksi}%` }} />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: 4 }}>
                    <span>Kebutuhan Penetrasi Baru (Bobot 20%)</span>
                    <strong>{selectedResult.components.prospekExisting}/100</strong>
                  </div>
                  <div className="score-bar">
                    <div className="score-bar-fill bg-amber-500" style={{ width: `${selectedResult.components.prospekExisting}%` }} />
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
                * Catatan: Formula ini bertindak sebagai decision-support engine dan dapat dikonfigurasi melalui priority-config.ts
              </div>
            </div>
            <div className="card-footer" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Link
                to={`/prospek?kecamatan=${selectedResult.kecamatan}`}
                className="btn btn-primary btn-sm btn-submit-full"
                style={{ justifyContent: 'center' }}
              >
                Lihat Prospek di Wilayah Ini
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
