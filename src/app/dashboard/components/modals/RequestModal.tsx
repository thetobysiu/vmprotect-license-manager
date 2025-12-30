'use client'

import { useState } from 'react'
import { X, Loader2, RefreshCw, Key } from 'lucide-react'
import { useDashboard } from '../../context'
import { License, RequestType } from '@/lib/types'

interface RequestModalProps {
  license: License
  requestType: RequestType
  onClose: () => void
}

export function RequestModal({ license, requestType, onClose }: RequestModalProps) {
  const { tr, refreshRequests } = useDashboard()
  
  const [reason, setReason] = useState('')
  const [newHwid, setNewHwid] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const isRefund = requestType === 'refund'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!reason.trim()) {
      setError('Reason is required')
      return
    }
    
    if (!isRefund && !newHwid.trim()) {
      setError('New HWID is required')
      return
    }

    setSubmitting(true)
    setError('')

    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          license_id: license.id,
          request_type: requestType,
          reason: reason.trim(),
          new_hwid: isRefund ? null : newHwid.trim()
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to submit request')
        return
      }

      setSuccess(true)
      await refreshRequests()
      setTimeout(onClose, 1500)
    } catch (err) {
      setError('Failed to submit request')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${isRefund ? 'bg-red-600/20' : 'bg-yellow-600/20'}`}>
              {isRefund ? <RefreshCw className="w-5 h-5 text-red-400" /> : <Key className="w-5 h-5 text-yellow-400" />}
            </div>
            <h3 className="text-lg font-semibold text-white">
              {isRefund ? tr('requestRefund') : tr('requestHwidChange')}
            </h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* License Info */}
        <div className="bg-gray-700/50 rounded-lg p-4 mb-4">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <span className="text-gray-400">{tr('customer')}:</span>
              <span className="text-white ml-2">{license.customer_name || 'N/A'}</span>
            </div>
            <div>
              <span className="text-gray-400">{tr('expiry')}:</span>
              <span className="text-white ml-2">{license.expiry_date || 'N/A'}</span>
            </div>
          </div>
          <div className="mt-2 text-xs text-gray-400">
            <span>{tr('hwid')}: </span>
            <span className="font-mono text-gray-300">{license.hwid?.substring(0, 30)}...</span>
          </div>
        </div>

        {success ? (
          <div className="bg-green-900/50 border border-green-700 text-green-400 p-4 rounded-lg text-center">
            {tr('requestSubmitted')}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isRefund && (
              <div>
                <label className="block text-sm text-gray-400 mb-2">{tr('newHwid')}</label>
                <input
                  type="text"
                  value={newHwid}
                  onChange={e => setNewHwid(e.target.value)}
                  placeholder="New HWID"
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white font-mono text-sm"
                  required
                />
              </div>
            )}
            
            <div>
              <label className="block text-sm text-gray-400 mb-2">{tr('reason')}</label>
              <textarea
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder={tr('reason')}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white h-24 resize-none"
                required
              />
            </div>

            {error && (
              <div className="bg-red-900/50 border border-red-700 text-red-400 text-sm p-3 rounded-lg">
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className={`flex-1 ${isRefund ? 'bg-red-600 hover:bg-red-700' : 'bg-yellow-600 hover:bg-yellow-700'} disabled:opacity-50 text-white rounded-lg py-2.5 font-medium`}
              >
                {submitting ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : tr('submit')}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2.5"
              >
                {tr('cancel')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
