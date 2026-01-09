'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { AlertCircle, CheckCircle, XCircle, Clock, Loader2, Copy, Check, AlertTriangle, X, Info } from 'lucide-react'
import { useDashboard } from '../context'
import { ApprovalRequest, License } from '@/lib/types'

interface RequestsTabProps {
  onProcessHwid: (request: ApprovalRequest) => void
}

export function RequestsTab({ onProcessHwid }: RequestsTabProps) {
  const { requests, licenses, users, products, isAdmin, tr, lang, refreshRequests, refreshLicenses, refreshTransactions } = useDashboard()
  const [processing, setProcessing] = useState<string | null>(null)
  const [copiedHwid, setCopiedHwid] = useState<string | null>(null)
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [selectedLicense, setSelectedLicense] = useState<License | null>(null)

  const getProductName = (productId: string) => {
    return products.find(p => p.id === productId)?.name || 'Unknown'
  }

  const handleClearHistory = async () => {
    setClearing(true)
    try {
      const res = await fetch('/api/requests?clear_resolved=true', { method: 'DELETE' })
      if (res.ok) {
        setShowClearConfirm(false)
        await refreshRequests()
      }
    } catch (err) {
      console.error('Failed to clear history:', err)
    } finally {
      setClearing(false)
    }
  }

  const copyHwid = async (hwid: string, id: string) => {
    await navigator.clipboard.writeText(hwid)
    setCopiedHwid(id)
    setTimeout(() => setCopiedHwid(null), 1500)
  }

  const pendingRequests = requests.filter(r => r.status === 'pending')
  const resolvedRequests = requests.filter(r => r.status !== 'pending')
  const myRequests = requests

  const getLicense = (licenseId: string): License | undefined => {
    return licenses.find(l => l.id === licenseId)
  }

  const getSellerName = (sellerId: string) => {
    const user = users.find(u => u.id === sellerId)
    return user?.name || user?.username || 'Unknown'
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle className="w-4 h-4 text-green-400" />
      case 'rejected':
        return <XCircle className="w-4 h-4 text-red-400" />
      default:
        return <Clock className="w-4 h-4 text-yellow-400" />
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'text-green-400 bg-green-400/10'
      case 'rejected':
        return 'text-red-400 bg-red-400/10'
      default:
        return 'text-yellow-400 bg-yellow-400/10'
    }
  }

  const handleApprove = async (request: ApprovalRequest) => {
    if (request.request_type === 'change_hwid') {
      onProcessHwid(request)
      return
    }

    setProcessing(request.id)
    try {
      const res = await fetch('/api/requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: request.id, status: 'approved' })
      })
      
      if (res.ok) {
        await Promise.all([refreshRequests(), refreshLicenses(), refreshTransactions()])
      }
    } catch (err) {
      console.error('Failed to approve:', err)
    } finally {
      setProcessing(null)
    }
  }

  const handleReject = async (requestId: string) => {
    setProcessing(requestId)
    try {
      const res = await fetch('/api/requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: requestId, status: 'rejected' })
      })
      
      if (res.ok) {
        await refreshRequests()
      }
    } catch (err) {
      console.error('Failed to reject:', err)
    } finally {
      setProcessing(null)
    }
  }

  const handleCancel = async (requestId: string) => {
    setProcessing(requestId)
    try {
      const res = await fetch('/api/requests', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: requestId })
      })
      
      if (res.ok) {
        await refreshRequests()
      }
    } catch (err) {
      console.error('Failed to cancel:', err)
    } finally {
      setProcessing(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Pending Approvals (Admin) */}
      {isAdmin && (
        <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-700 bg-gray-750">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-yellow-400" />
              {tr('pendingApprovals')}
              {pendingRequests.length > 0 && (
                <span className="px-2 py-0.5 bg-yellow-500 text-black text-xs font-bold rounded-full">
                  {pendingRequests.length}
                </span>
              )}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-750 border-b border-gray-700">
                  <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('date')}</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('seller')}</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('type')}</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('licenseInfo')}</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('reason')}</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-700">
                {pendingRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      {tr('noRequests')}
                    </td>
                  </tr>
                ) : (
                  pendingRequests.map(req => {
                    const license = getLicense(req.license_id)
                    return (
                      <tr key={req.id} className="hover:bg-gray-750">
                        <td className="px-4 py-3 text-gray-300">
                          {format(new Date(req.created_at), 'MM-dd HH:mm')}
                        </td>
                        <td className="px-4 py-3 text-gray-300">
                          {getSellerName(req.seller_id)}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            req.request_type === 'refund' 
                              ? 'text-red-400 bg-red-400/10' 
                              : 'text-yellow-400 bg-yellow-400/10'
                          }`}>
                            {req.request_type === 'refund' ? tr('refund') : tr('hwidChange')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-300">
                          {license ? (
                            <button
                              onClick={() => setSelectedLicense(license)}
                              className="text-xs text-left hover:bg-gray-700 rounded p-1 -m-1"
                            >
                              <div className="flex items-center gap-1 text-blue-400 hover:text-blue-300">
                                <Info className="w-3 h-3" />
                                <span>{license.customer_name || 'N/A'}</span>
                              </div>
                              <div className="text-gray-500 font-mono truncate max-w-[150px]">
                                {license.hwid?.substring(0, 20)}...
                              </div>
                            </button>
                          ) : 'N/A'}
                        </td>
                        <td className="px-4 py-3 text-gray-400 max-w-[200px] truncate" title={req.reason}>
                          {req.reason}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleApprove(req)}
                              disabled={processing === req.id}
                              className="px-3 py-1.5 bg-green-600 hover:bg-green-700 disabled:opacity-50 rounded text-xs text-white font-medium"
                            >
                              {processing === req.id ? <Loader2 className="w-3 h-3 animate-spin" /> : tr('approve')}
                            </button>
                            <button
                              onClick={() => handleReject(req.id)}
                              disabled={processing === req.id}
                              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded text-xs text-white font-medium"
                            >
                              {tr('reject')}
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
      )}

      {/* Request History (Admin) or My Requests (Seller) */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-700 bg-gray-750 flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">
            {isAdmin ? (tr('requestHistory') || 'Request History') : tr('myRequests')}
          </h3>
          {isAdmin && resolvedRequests.length > 0 && (
            <button
              onClick={() => setShowClearConfirm(true)}
              className="flex items-center gap-2 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-xs"
            >
              <AlertTriangle className="w-3 h-3" /> {lang === 'zh' ? '清空历史' : 'Clear History'}
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-750 border-b border-gray-700">
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('date')}</th>
                {isAdmin && <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('seller')}</th>}
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('type')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('licenseInfo')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('reason')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('status')}</th>
                {!isAdmin && <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('actions')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {(isAdmin ? resolvedRequests : myRequests).length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 7} className="px-4 py-8 text-center text-gray-500">
                    {tr('noRequests')}
                  </td>
                </tr>
              ) : (
                (isAdmin ? resolvedRequests : myRequests).map(req => {
                  const license = getLicense(req.license_id)
                  return (
                    <tr key={req.id} className="hover:bg-gray-750">
                      <td className="px-4 py-3 text-gray-300">
                        {format(new Date(req.created_at), 'MM-dd HH:mm')}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-gray-300">
                          {getSellerName(req.seller_id)}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          req.request_type === 'refund' 
                            ? 'text-red-400 bg-red-400/10' 
                            : 'text-yellow-400 bg-yellow-400/10'
                        }`}>
                          {req.request_type === 'refund' ? tr('refund') : tr('hwidChange')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-300">
                        {license ? (
                          <div className="text-xs space-y-1">
                            <button
                              onClick={() => setSelectedLicense(license)}
                              className="flex items-center gap-1 text-blue-400 hover:text-blue-300"
                            >
                              <Info className="w-3 h-3" />
                              <span className="font-medium">{license.customer_name || 'N/A'}</span>
                            </button>
                            {req.request_type === 'change_hwid' && (
                              <div className="space-y-1 mt-1">
                                <div className="text-gray-500 font-mono text-[10px] break-all">
                                  <span className="text-gray-600">Old HWID:</span> {req.original_hwid || license.hwid || 'N/A'}
                                </div>
                                <div className="text-gray-400 font-mono text-[10px] break-all">
                                  <span className="text-gray-600">New HWID:</span> {req.new_hwid || 'N/A'}
                                </div>
                                {req.original_license_key && isAdmin && (
                                  <div className="flex items-center gap-1">
                                    <div className="text-red-400 font-mono text-[10px] break-all">
                                      <span className="text-gray-600">Old Key:</span> {req.original_license_key.substring(0, 25)}...
                                    </div>
                                    <button
                                      onClick={() => copyHwid(req.original_license_key || '', `old-${req.id}`)}
                                      className="p-0.5 hover:bg-gray-600 rounded"
                                      title="Copy old license key"
                                    >
                                      {copiedHwid === `old-${req.id}` ? (
                                        <Check className="w-3 h-3 text-green-400" />
                                      ) : (
                                        <Copy className="w-3 h-3 text-gray-400" />
                                      )}
                                    </button>
                                  </div>
                                )}
                                {req.status === 'approved' && (
                                  <div className="flex items-center gap-1 mt-1">
                                    <span className="text-green-500 font-mono text-[10px] truncate max-w-[180px]">
                                      {license.license_key.substring(0, 25)}...
                                    </span>
                                    <button
                                      onClick={() => copyHwid(license.license_key, req.id)}
                                      className="p-0.5 hover:bg-gray-600 rounded"
                                      title={tr('copyToClipboard')}
                                    >
                                      {copiedHwid === req.id ? (
                                        <Check className="w-3 h-3 text-green-400" />
                                      ) : (
                                        <Copy className="w-3 h-3 text-gray-400" />
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-500 text-xs">{isAdmin ? tr('licenseDeletedRefunded') : 'N/A'}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-400 max-w-[200px] truncate" title={req.reason}>
                        {req.reason}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(req.status)}
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(req.status)}`}>
                            {tr(req.status as 'pending' | 'approved' | 'rejected')}
                          </span>
                        </div>
                      </td>
                      {!isAdmin && (
                        <td className="px-4 py-3">
                          {req.status === 'pending' && (
                            <button
                              onClick={() => handleCancel(req.id)}
                              disabled={processing === req.id}
                              className="px-3 py-1.5 bg-gray-600 hover:bg-gray-500 disabled:opacity-50 rounded text-xs text-white"
                            >
                              {processing === req.id ? <Loader2 className="w-3 h-3 animate-spin" /> : tr('cancel')}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clear History Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-red-600/20 rounded-lg">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <h3 className="text-lg font-semibold text-white">
                {lang === 'zh' ? '确认清空请求历史' : 'Confirm Clear Request History'}
              </h3>
            </div>
            <p className="text-gray-400 mb-6">
              {lang === 'zh' 
                ? '此操作将永久删除所有已处理的请求记录，无法恢复。确定要继续吗？' 
                : 'This will permanently delete all resolved request records and cannot be undone. Are you sure?'}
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
    </div>
  )
}
