'use client'

import { useState, useMemo } from 'react'
import { format } from 'date-fns'
import { Search, FileDown, Plus, Zap, RotateCcw, RefreshCw, Key, Copy, Check, Trash2, AlertTriangle, RefreshCcw } from 'lucide-react'
import { useDashboard } from '../context'
import { License } from '@/lib/types'

interface LicensesTabProps {
  onQuickAdd: () => void
  onGenerate: () => void
  onRenew: (license: License) => void
  onRefund: (license: License) => void
  onHwidChange: (license: License) => void
  onImport: () => void
}

type FilterType = 'all' | 'active' | 'expired' | 'expiring' | 'refunded'

export function LicensesTab({ onQuickAdd, onGenerate, onRenew, onRefund, onHwidChange, onImport }: LicensesTabProps) {
  const { licenses, products, users, isAdmin, tr, lang, refreshLicenses } = useDashboard()
  
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FilterType>('all')
  const [sellerFilter, setSellerFilter] = useState('')
  const [productFilter, setProductFilter] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [editMode, setEditMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState(false)
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [reparsing, setReparsing] = useState(false)

  const sellers = useMemo(() => users.filter(u => u.role === 'seller'), [users])

  const filteredLicenses = useMemo(() => {
    const now = new Date()
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    
    return licenses.filter(lic => {
      // Search filter (customer only)
      if (search && !lic.customer_name?.toLowerCase().includes(search.toLowerCase())) {
        return false
      }
      
      // Seller filter (admin only)
      if (isAdmin && sellerFilter && lic.seller_id !== sellerFilter) {
        return false
      }
      
      // Product filter
      if (productFilter && lic.product_id !== productFilter) {
        return false
      }
      
      // Status filter
      const expiry = lic.expiry_date ? new Date(lic.expiry_date) : null
      const isRefunded = (lic as any).refunded === true
      
      switch (filter) {
        case 'active':
          return !isRefunded && expiry && expiry > now && lic.is_active
        case 'expired':
          return !isRefunded && ((!expiry) || expiry <= now || !lic.is_active)
        case 'expiring':
          return !isRefunded && expiry && expiry > now && expiry <= soon && lic.is_active
        case 'refunded':
          return isRefunded
        default:
          return true
      }
    })
  }, [licenses, search, filter, sellerFilter, productFilter, isAdmin])

  const getProductName = (productId: string) => {
    return products.find(p => p.id === productId)?.name || 'Unknown'
  }

  const getSellerName = (sellerId: string) => {
    return users.find(u => u.id === sellerId)?.name || users.find(u => u.id === sellerId)?.username || 'Unknown'
  }

  const getStatus = (license: License) => {
    const isRefunded = (license as any).refunded === true
    if (isRefunded) return { text: lang === 'zh' ? '已退款' : 'Refunded', color: 'text-purple-400 bg-purple-400/10' }
    if (!license.is_active) return { text: tr('expired'), color: 'text-red-400 bg-red-400/10' }
    if (!license.expiry_date) return { text: lang === 'zh' ? '永久' : 'Infinite', color: 'text-blue-400 bg-blue-400/10' }
    
    const expiry = new Date(license.expiry_date)
    const now = new Date()
    const soon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    
    if (expiry <= now) return { text: tr('expired'), color: 'text-red-400 bg-red-400/10' }
    if (expiry <= soon) return { text: tr('expiringSoon'), color: 'text-yellow-400 bg-yellow-400/10' }
    return { text: tr('active'), color: 'text-green-400 bg-green-400/10' }
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredLicenses.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredLicenses.map(l => l.id)))
    }
  }

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds)
    if (newSet.has(id)) {
      newSet.delete(id)
    } else {
      newSet.add(id)
    }
    setSelectedIds(newSet)
  }

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return
    setDeleting(true)
    try {
      const res = await fetch('/api/licenses', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ license_ids: Array.from(selectedIds) })
      })
      if (res.ok) {
        setSelectedIds(new Set())
        setEditMode(false)
        await refreshLicenses()
      }
    } catch (err) {
      console.error('Failed to delete licenses:', err)
    } finally {
      setDeleting(false)
    }
  }

  const handleClearAll = async () => {
    setDeleting(true)
    try {
      const res = await fetch('/api/licenses', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear_all: true })
      })
      if (res.ok) {
        setShowClearConfirm(false)
        await refreshLicenses()
      }
    } catch (err) {
      console.error('Failed to clear licenses:', err)
    } finally {
      setDeleting(false)
    }
  }

  const handleReparse = async () => {
    if (!isAdmin) return
    setReparsing(true)
    try {
      const res = await fetch('/api/licenses/reparse', { method: 'POST' })
      if (res.ok) {
        await refreshLicenses()
      }
    } catch (err) {
      console.error('Failed to reparse licenses:', err)
    } finally {
      setReparsing(false)
    }
  }

  const exportCSV = () => {
    // CSV headers always in English
    const headers = ['Customer', 'HWID', 'Product', 'Created', 'Expiry', 'License Key']
    const rows = filteredLicenses.map(lic => [
      lic.customer_name || '',
      lic.hwid || '',
      getProductName(lic.product_id),
      lic.created_at ? format(new Date(lic.created_at), 'yyyy-MM-dd') : '',
      lic.expiry_date || '',
      lic.license_key || ''
    ])
    
    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `licenses_${format(new Date(), 'yyyy-MM-dd')}.csv`
    a.click()
  }

  const copyToClipboard = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="space-y-4">
      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={tr('searchCustomer')}
            className="w-full pl-10 pr-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        
        {/* Status Filter */}
        <div className="flex rounded-lg border border-gray-600 overflow-hidden">
          {(isAdmin ? ['all', 'active', 'expired', 'expiring', 'refunded'] as FilterType[] : ['all', 'active', 'expired', 'expiring'] as FilterType[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-2 text-sm ${filter === f ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
            >
              {f === 'all' ? tr('all') : f === 'active' ? tr('active') : f === 'expired' ? tr('expired') : f === 'expiring' ? tr('expiringSoon') : lang === 'zh' ? '已退款' : 'Refunded'}
            </button>
          ))}
        </div>
        
        {/* Product Filter */}
        <select
          value={productFilter}
          onChange={e => setProductFilter(e.target.value)}
          className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm"
        >
          <option value="">{lang === 'zh' ? '所有产品' : 'All Products'}</option>
          {products.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        
        {/* Seller Filter (Admin only) */}
        {isAdmin && (
          <select
            value={sellerFilter}
            onChange={e => setSellerFilter(e.target.value)}
            className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm"
          >
            <option value="">{tr('allSellers')}</option>
            {sellers.map(s => (
              <option key={s.id} value={s.id}>{s.name || s.username}</option>
            ))}
          </select>
        )}
        
        {/* Total Count */}
        <div className="px-3 py-2 bg-gray-700/50 rounded-lg text-sm text-gray-300">
          {lang === 'zh' ? `共 ${filteredLicenses.length} 条` : `${filteredLicenses.length} total`}
        </div>
        
        {/* Action Buttons */}
        <div className="flex gap-2 ml-auto">
          {isAdmin && (
            <>
              <button 
                onClick={() => { setEditMode(!editMode); setSelectedIds(new Set()) }}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${editMode ? 'bg-yellow-600 hover:bg-yellow-700 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}
              >
                <Trash2 className="w-4 h-4" /> {editMode ? (lang === 'zh' ? '关闭编辑' : 'Close Edit') : (lang === 'zh' ? '编辑' : 'Edit')}
              </button>
              {editMode && (
                <button 
                  onClick={() => setShowClearConfirm(true)}
                  className="flex items-center gap-2 px-3 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-sm"
                >
                  <AlertTriangle className="w-4 h-4" /> {lang === 'zh' ? '清空' : 'Clear All'}
                </button>
              )}
            </>
          )}
          <button onClick={exportCSV} className="flex items-center gap-2 px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm text-gray-300">
            <FileDown className="w-4 h-4" /> {tr('csv')}
          </button>
          {isAdmin && (
            <>
              <button 
                onClick={handleReparse}
                disabled={reparsing}
                className="flex items-center gap-2 px-3 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg text-sm text-gray-300"
                title={lang === 'zh' ? '从序列号重新解析许可证数据' : 'Reparse license data from serial numbers'}
              >
                <RefreshCcw className={`w-4 h-4 ${reparsing ? 'animate-spin' : ''}`} /> {lang === 'zh' ? '重解析' : 'Reparse'}
              </button>
              <button onClick={onImport} className="flex items-center gap-2 px-3 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm text-white">
                <Plus className="w-4 h-4" /> {lang === 'zh' ? '导入' : 'Import'}
              </button>
            </>
          )}
          <button onClick={onQuickAdd} className="flex items-center gap-2 px-3 py-2 bg-green-600 hover:bg-green-700 rounded-lg text-sm text-white">
            <Zap className="w-4 h-4" /> {tr('quickAdd')}
          </button>
          <button onClick={onGenerate} className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm text-white">
            <Plus className="w-4 h-4" /> {tr('generate')}
          </button>
        </div>
      </div>

      {/* Edit Mode Toolbar */}
      {isAdmin && editMode && (
        <div className="flex items-center gap-4 p-3 bg-yellow-900/20 border border-yellow-700/50 rounded-lg">
          <span className="text-sm text-yellow-400">
            {lang === 'zh' ? `已选择 ${selectedIds.size} 项` : `${selectedIds.size} selected`}
          </span>
          <button
            onClick={handleBulkDelete}
            disabled={selectedIds.size === 0 || deleting}
            className="flex items-center gap-2 px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded text-sm text-white"
          >
            <Trash2 className="w-4 h-4" /> {lang === 'zh' ? '删除选中' : 'Delete Selected'}
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-750 border-b border-gray-700">
                {isAdmin && editMode && (
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === filteredLicenses.length && filteredLicenses.length > 0}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-600"
                    />
                  </th>
                )}
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('customer')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('hwid')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('product')}</th>
                {isAdmin && <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('seller')}</th>}
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('creationDate')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('expiry')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('status')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('licenseKey')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {filteredLicenses.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? (editMode ? 10 : 9) : 8} className="px-4 py-8 text-center text-gray-500">
                    {tr('noLicenses')}
                  </td>
                </tr>
              ) : (
                filteredLicenses.map(lic => {
                  const status = getStatus(lic)
                  return (
                    <tr key={lic.id} className={`hover:bg-gray-750 ${selectedIds.has(lic.id) ? 'bg-blue-900/20' : ''}`}>
                      {isAdmin && editMode && (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(lic.id)}
                            onChange={() => toggleSelect(lic.id)}
                            className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-600"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 text-white">{lic.customer_name || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-gray-400 truncate max-w-[120px]" title={lic.hwid}>
                            {lic.hwid?.substring(0, 16)}...
                          </span>
                          <button
                            onClick={() => copyToClipboard(lic.hwid || '', `hwid-${lic.id}`)}
                            className="p-1 hover:bg-gray-600 rounded text-gray-400 hover:text-white"
                            title="Copy HWID"
                          >
                            {copiedId === `hwid-${lic.id}` ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-300">{getProductName(lic.product_id)}</td>
                      {isAdmin && <td className="px-4 py-3 text-gray-300">{getSellerName(lic.seller_id)}</td>}
                      <td className="px-4 py-3 text-gray-300">{lic.created_at ? format(new Date(lic.created_at), 'yyyy-MM-dd') : '-'}</td>
                      <td className="px-4 py-3 text-gray-300">{lic.expiry_date ? format(new Date(lic.expiry_date), 'yyyy-MM-dd') : '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${status.color}`}>
                          {status.text}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-gray-400 truncate max-w-[100px]" title={lic.license_key}>
                            {lic.license_key?.substring(0, 12)}...
                          </span>
                          <button
                            onClick={() => copyToClipboard(lic.license_key || '', `key-${lic.id}`)}
                            className="p-1 hover:bg-gray-600 rounded text-gray-400 hover:text-white"
                            title="Copy Key"
                          >
                            {copiedId === `key-${lic.id}` ? <Check className="w-3 h-3 text-green-400" /> : <Key className="w-3 h-3" />}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onRenew(lic)}
                            className="p-1.5 hover:bg-blue-600/20 rounded text-blue-400"
                            title={tr('renew')}
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onRefund(lic)}
                            className="p-1.5 hover:bg-red-600/20 rounded text-red-400"
                            title={tr('refund')}
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onHwidChange(lic)}
                            className="p-1.5 hover:bg-yellow-600/20 rounded text-yellow-400"
                            title={tr('hwidChange')}
                          >
                            <Key className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clear All Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-red-600/20 rounded-lg">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <h3 className="text-lg font-semibold text-white">
                {lang === 'zh' ? '确认清空所有许可证' : 'Confirm Clear All Licenses'}
              </h3>
            </div>
            <p className="text-gray-400 mb-6">
              {lang === 'zh' 
                ? '此操作将永久删除所有许可证记录，无法恢复。确定要继续吗？' 
                : 'This action will permanently delete all license records and cannot be undone. Are you sure?'}
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleClearAll}
                disabled={deleting}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg py-2.5 font-medium"
              >
                {deleting ? '...' : (lang === 'zh' ? '确认清空' : 'Yes, Clear All')}
              </button>
              <button
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2.5"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
