'use client'

import { useState, useMemo } from 'react'
import { X, Loader2, RefreshCw, Key, Copy, Check, AlertCircle } from 'lucide-react'
import { useDashboard } from '../../context'
import { License, RequestType } from '@/lib/types'

interface RequestModalProps {
  license: License
  requestType: RequestType
  onClose: () => void
}

export function RequestModal({ license, requestType, onClose }: RequestModalProps) {
  const { tr, lang, refreshRequests, refreshLicenses, refreshTransactions, user, settings, updateUserCredits } = useDashboard()
  
  const [reason, setReason] = useState('')
  const [newHwid, setNewHwid] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [autoApproved, setAutoApproved] = useState(false)
  const [newLicenseKey, setNewLicenseKey] = useState('')
  const [copied, setCopied] = useState(false)
  const [payForChange, setPayForChange] = useState(false)

  const isRefund = requestType === 'refund'
  
  // Calculate free change availability (one per month)
  const freeChangeInfo = useMemo(() => {
    if (!license.last_hwid_change_at) {
      return { hasFree: true, nextFreeDate: null }
    }
    const lastChange = new Date(license.last_hwid_change_at)
    const nextFree = new Date(lastChange)
    nextFree.setMonth(nextFree.getMonth() + 1)
    const now = new Date()
    return { 
      hasFree: now >= nextFree, 
      nextFreeDate: nextFree 
    }
  }, [license.last_hwid_change_at])

  // Calculate credit cost for paid HWID change
  const hwidChangeCostPercent = parseFloat(settings.hwid_change_cost_percent || '30') / 100
  const creditCost = Math.round((license.credits_used || 1) * hwidChangeCostPercent * 100) / 100
  const canAffordPaidChange = user?.role === 'admin' || (user?.credit_balance || 0) >= creditCost

  const copyKey = async () => {
    if (newLicenseKey) {
      await navigator.clipboard.writeText(newLicenseKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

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

    // Check if paid change is selected but can't afford
    if (!isRefund && !freeChangeInfo.hasFree && payForChange && !canAffordPaidChange) {
      setError(lang === 'zh' ? '积分不足' : 'Insufficient credits')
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
          new_hwid: isRefund ? null : newHwid.trim(),
          pay_for_change: !isRefund && !freeChangeInfo.hasFree && payForChange
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to submit request')
        return
      }

      setSuccess(true)
      
      // Check if auto-approved (free or paid HWID change)
      if (data.auto_approved && data.new_license_key) {
        setAutoApproved(true)
        setNewLicenseKey(data.new_license_key)
        // Update user credits if paid change
        if (data.credits_deducted && user && user.role !== 'admin') {
          updateUserCredits(user.credit_balance - data.credits_deducted)
        }
        await Promise.all([refreshRequests(), refreshLicenses(), refreshTransactions()])
      } else {
        await refreshRequests()
        setTimeout(onClose, 1500)
      }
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
          <div className="space-y-4">
            <div className="bg-green-900/50 border border-green-700 text-green-400 p-4 rounded-lg text-center">
              {autoApproved 
                ? (lang === 'zh' ? '免费换机成功！' : 'Free HWID change approved!')
                : tr('requestSubmitted')
              }
            </div>
            {autoApproved && newLicenseKey && (
              <div className="bg-gray-700 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-gray-400">{tr('serialNumber')}:</p>
                  <button
                    onClick={copyKey}
                    className="flex items-center gap-1 px-2 py-1 bg-gray-600 hover:bg-gray-500 rounded text-xs text-white"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? tr('copied') : tr('copyToClipboard')}
                  </button>
                </div>
                <p className="font-mono text-xs text-white break-all">{newLicenseKey}</p>
              </div>
            )}
            {autoApproved && (
              <button
                onClick={onClose}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2.5"
              >
                {tr('close')}
              </button>
            )}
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
                {freeChangeInfo.hasFree ? (
                  <p className="mt-2 text-xs text-green-400">
                    ✓ {lang === 'zh' ? '本月免费换机可用，无需审批' : 'Monthly free change available - no approval needed'}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs text-yellow-400">
                      {lang === 'zh' 
                        ? `下次免费换机: ${freeChangeInfo.nextFreeDate?.toLocaleDateString()}`
                        : `Next free change: ${freeChangeInfo.nextFreeDate?.toLocaleDateString()}`
                      }
                    </p>
                    <label className="flex items-center gap-2 p-2 bg-gray-700/50 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={payForChange}
                        onChange={e => setPayForChange(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-600"
                      />
                      <span className="text-sm text-gray-300">
                        {lang === 'zh' 
                          ? `立即换机 (消耗 ${creditCost} 积分，无需审批)`
                          : `Change now (${creditCost} credits, no approval)`
                        }
                      </span>
                    </label>
                    {payForChange && !canAffordPaidChange && (
                      <p className="text-xs text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {lang === 'zh' ? '积分不足' : 'Insufficient credits'}
                      </p>
                    )}
                  </div>
                )}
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
