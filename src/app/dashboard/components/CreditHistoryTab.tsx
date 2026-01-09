'use client'

import { useState, useMemo } from 'react'
import { format } from 'date-fns'
import { ArrowUpCircle, ArrowDownCircle, Info, X, AlertTriangle, Edit3, Trash2 } from 'lucide-react'
import { useDashboard } from '../context'
import { License } from '@/lib/types'

type FilterType = 'all' | 'add' | 'deduct'

export function CreditHistoryTab() {
  const { transactions, users, licenses, products, isAdmin, tr, lang, refreshTransactions } = useDashboard()
  const [filter, setFilter] = useState<FilterType>('all')
  const [sellerFilter, setSellerFilter] = useState<string>('all')
  const [selectedLicense, setSelectedLicense] = useState<License | null>(null)
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState(false)

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds)
    if (newSet.has(id)) {
      newSet.delete(id)
    } else {
      newSet.add(id)
    }
    setSelectedIds(newSet)
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredTransactions.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredTransactions.map(t => t.id)))
    }
  }

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return
    setDeleting(true)
    try {
      const res = await fetch('/api/transactions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds) })
      })
      if (res.ok) {
        setSelectedIds(new Set())
        await refreshTransactions()
      }
    } catch (err) {
      console.error('Failed to delete:', err)
    } finally {
      setDeleting(false)
    }
  }

  const handleClearHistory = async () => {
    setClearing(true)
    try {
      const res = await fetch('/api/transactions', { method: 'DELETE' })
      if (res.ok) {
        setShowClearConfirm(false)
        await refreshTransactions()
      }
    } catch (err) {
      console.error('Failed to clear history:', err)
    } finally {
      setClearing(false)
    }
  }

  const filteredTransactions = useMemo(() => {
    let filtered = transactions
    
    // Filter by transaction type
    if (filter !== 'all') {
      filtered = filtered.filter(t => t.transaction_type === filter)
    }
    
    // Filter by seller (admin only)
    if (isAdmin && sellerFilter !== 'all') {
      filtered = filtered.filter(t => t.seller_id === sellerFilter)
    }
    
    return filtered
  }, [transactions, filter, sellerFilter, isAdmin])

  const getSellerName = (sellerId: string) => {
    const user = users.find(u => u.id === sellerId)
    return user?.name || user?.username || 'Unknown'
  }

  const getProductName = (productId: string) => {
    return products.find(p => p.id === productId)?.name || 'Unknown'
  }

  const getRelatedLicense = (licenseId: string | null) => {
    if (!licenseId) return null
    return licenses.find(l => l.id === licenseId) || null
  }

  const totals = useMemo(() => {
    return transactions.reduce((acc, t) => {
      if (t.transaction_type === 'add') {
        acc.added += t.amount
      } else {
        acc.deducted += t.amount
      }
      return acc
    }, { added: 0, deducted: 0 })
  }, [transactions])

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-600/20 rounded-lg">
              <ArrowUpCircle className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-sm text-gray-400">{tr('added')}</p>
              <p className="text-xl font-bold text-green-400">+{totals.added}</p>
            </div>
          </div>
        </div>
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-600/20 rounded-lg">
              <ArrowDownCircle className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <p className="text-sm text-gray-400">{tr('used')}</p>
              <p className="text-xl font-bold text-red-400">-{totals.deducted}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex rounded-lg border border-gray-600 overflow-hidden">
          {(['all', 'add', 'deduct'] as FilterType[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 text-sm ${filter === f ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
            >
              {f === 'all' ? tr('allTransactions') : f === 'add' ? tr('creditsAdded') : tr('creditsUsed')}
            </button>
          ))}
        </div>
        
        {isAdmin && (
          <div className="ml-auto flex items-center gap-2">
            <select
              value={sellerFilter}
              onChange={(e) => setSellerFilter(e.target.value)}
              className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm text-gray-300 focus:outline-none focus:border-blue-500"
            >
              <option value="all">{tr('allSellers') || 'All Sellers'}</option>
              {users.filter(u => u.role === 'seller').map(user => (
                <option key={user.id} value={user.id}>
                  {user.name || user.username}
                </option>
              ))}
            </select>
            <button
              onClick={() => { setEditMode(!editMode); setSelectedIds(new Set()) }}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
                editMode ? 'bg-blue-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
              }`}
            >
              <Edit3 className="w-4 h-4" /> {editMode ? (lang === 'zh' ? '关闭编辑' : 'Close Edit') : (lang === 'zh' ? '编辑' : 'Edit')}
            </button>
            {editMode && selectedIds.size > 0 && (
              <button
                onClick={handleDeleteSelected}
                disabled={deleting}
                className="flex items-center gap-2 px-3 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-sm"
              >
                <Trash2 className="w-4 h-4" /> {lang === 'zh' ? `删除 (${selectedIds.size})` : `Delete (${selectedIds.size})`}
              </button>
            )}
            {!editMode && (
              <button
                onClick={() => setShowClearConfirm(true)}
                className="flex items-center gap-2 px-3 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-sm"
              >
                <AlertTriangle className="w-4 h-4" /> {lang === 'zh' ? '清空历史' : 'Clear History'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-750 border-b border-gray-700">
                {editMode && (
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === filteredTransactions.length && filteredTransactions.length > 0}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-gray-600 bg-gray-700"
                    />
                  </th>
                )}
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('date')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('type')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('amount')}</th>
                {isAdmin && <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('beneficiary')}</th>}
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('reason')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('licenseInfo')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? (editMode ? 7 : 6) : 5} className="px-4 py-8 text-center text-gray-500">
                    {tr('noTransactions')}
                  </td>
                </tr>
              ) : (
                filteredTransactions.map(t => {
                  const relatedLicense = getRelatedLicense(t.license_id)
                  return (
                    <tr key={t.id} className={`hover:bg-gray-750 ${selectedIds.has(t.id) ? 'bg-blue-900/20' : ''}`}>
                      {editMode && (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(t.id)}
                            onChange={() => toggleSelect(t.id)}
                            className="w-4 h-4 rounded border-gray-600 bg-gray-700"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 text-gray-300">
                        {format(new Date(t.created_at), 'yyyy-MM-dd HH:mm')}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          t.transaction_type === 'add' 
                            ? 'text-green-400 bg-green-400/10' 
                            : 'text-red-400 bg-red-400/10'
                        }`}>
                          {t.transaction_type === 'add' ? tr('add') : tr('deduct')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={t.transaction_type === 'add' ? 'text-green-400' : 'text-red-400'}>
                          {t.transaction_type === 'add' ? '+' : '-'}{t.amount}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-gray-300">
                          {getSellerName(t.seller_id)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-gray-400 max-w-[200px] truncate" title={t.reason || ''}>
                        {t.reason || '-'}
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {relatedLicense ? (
                          <button
                            onClick={() => setSelectedLicense(relatedLicense)}
                            className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
                          >
                            <Info className="w-3 h-3" />
                            {relatedLicense.customer_name || tr('viewLicense')}
                          </button>
                        ) : '-'}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* License Detail Modal */}
      {selectedLicense && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">{tr('licenseInfo')}</h3>
              <button onClick={() => setSelectedLicense(null)} className="p-1 hover:bg-gray-700 rounded text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-3">
              <div>
                <p className="text-xs text-gray-500 mb-1">{tr('customer')}</p>
                <p className="text-white">{selectedLicense.customer_name || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-1">{tr('product')}</p>
                <p className="text-white">{getProductName(selectedLicense.product_id)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-1">{tr('hwid')}</p>
                <p className="text-white font-mono text-xs break-all">{selectedLicense.hwid || '-'}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500 mb-1">{tr('creationDate')}</p>
                  <p className="text-white">{selectedLicense.created_at ? format(new Date(selectedLicense.created_at), 'yyyy-MM-dd') : '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">{tr('expiry')}</p>
                  <p className="text-white">{selectedLicense.expiry_date ? format(new Date(selectedLicense.expiry_date), 'yyyy-MM-dd') : '-'}</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-1">{tr('serialNumber')}</p>
                <p className="text-white font-mono text-xs break-all">{selectedLicense.license_key}</p>
              </div>
            </div>
            
            <button
              onClick={() => setSelectedLicense(null)}
              className="w-full mt-4 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2"
            >
              {tr('close')}
            </button>
          </div>
        </div>
      )}

      {/* Clear History Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-red-600/20 rounded-lg">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <h3 className="text-lg font-semibold text-white">
                {lang === 'zh' ? '确认清空信用历史' : 'Confirm Clear Credit History'}
              </h3>
            </div>
            <p className="text-gray-400 mb-6">
              {lang === 'zh' 
                ? '此操作将永久删除所有信用交易记录，无法恢复。确定要继续吗？' 
                : 'This will permanently delete all credit transaction records and cannot be undone. Are you sure?'}
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleClearHistory}
                disabled={clearing}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg py-2.5 font-medium"
              >
                {clearing ? '...' : (lang === 'zh' ? '确认清空' : 'Yes, Clear All')}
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
