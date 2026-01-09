'use client'

import { useState, useEffect } from 'react'
import { X, Loader2, Key, Copy, Check } from 'lucide-react'
import { useDashboard } from '../../context'
import { ApprovalRequest } from '@/lib/types'

interface HwidChangeModalProps {
  request: ApprovalRequest
  onClose: () => void
}

export function HwidChangeModal({ request, onClose }: HwidChangeModalProps) {
  const { licenses, tr, lang, refreshRequests, refreshLicenses, refreshTransactions, settings } = useDashboard()
  
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [newKey, setNewKey] = useState('')
  const [copied, setCopied] = useState(false)
  const [chargeCredits, setChargeCredits] = useState(false)
  const [customCredits, setCustomCredits] = useState('')
  const [updateFreeChangeDate, setUpdateFreeChangeDate] = useState(false)

  const license = licenses.find(l => l.id === request.license_id)
  
  // Calculate default credit cost (30% of license credits)
  const defaultCostPercent = parseFloat(settings.hwid_change_cost_percent || '30') / 100
  const defaultCost = license ? Math.round((license.credits_used || 1) * defaultCostPercent * 100) / 100 : 0

  // Auto-close after success
  useEffect(() => {
    if (success) {
      const timer = setTimeout(onClose, 2000)
      return () => clearTimeout(timer)
    }
  }, [success, onClose])

  const copyKey = async () => {
    if (newKey) {
      await navigator.clipboard.writeText(newKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    setProcessing(true)
    setError('')

    try {
      const creditsToCharge = chargeCredits 
        ? (customCredits ? parseFloat(customCredits) : defaultCost)
        : 0

      const res = await fetch('/api/requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_id: request.id,
          status: 'approved',
          new_hwid: request.new_hwid,
          charge_credits: creditsToCharge,
          update_free_change_date: updateFreeChangeDate
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to process')
        return
      }

      setSuccess(true)
      setNewKey(data.new_license_key || '')
      
      await Promise.all([refreshRequests(), refreshLicenses(), refreshTransactions()])
    } catch (err) {
      setError('Failed to process request')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-yellow-600/20 rounded-lg">
              <Key className="w-5 h-5 text-yellow-400" />
            </div>
            <h3 className="text-lg font-semibold text-white">{tr('processHwidChange')}</h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* License Info */}
        {license && (
          <div className="bg-gray-700/50 rounded-lg p-4 mb-4">
            <div className="text-sm">
              <div className="flex justify-between mb-2">
                <span className="text-gray-400">{tr('customer')}:</span>
                <span className="text-white">{license.customer_name || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{tr('expiry')}:</span>
                <span className="text-white">{license.expiry_date}</span>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-600">
              <p className="text-xs text-gray-400 mb-1">Current {tr('hwid')}:</p>
              <p className="font-mono text-xs text-gray-300 break-all">{license.hwid}</p>
            </div>
          </div>
        )}

        {success ? (
          <div className="space-y-4">
            <div className="bg-green-900/50 border border-green-700 text-green-400 p-4 rounded-lg text-center">
              {tr('hwidChanged')}
            </div>
            {newKey && (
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
                <p className="font-mono text-xs text-white break-all">{newKey}</p>
              </div>
            )}
            <button
              onClick={onClose}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2.5"
            >
              {tr('close')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-400 mb-2">{tr('newHwid')}</label>
              <div className="bg-gray-700 border border-green-600 rounded-lg px-4 py-2.5 text-green-400 font-mono text-xs break-all">
                {request.new_hwid || 'N/A'}
              </div>
            </div>

            <div className="bg-yellow-900/30 border border-yellow-700 rounded-lg p-3 text-sm text-yellow-400">
              {tr('newKeyGenerated')}
            </div>

            {/* Admin Options */}
            <div className="bg-gray-700/50 rounded-lg p-3 space-y-3">
              {/* Charge Credits */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chargeCredits}
                  onChange={e => setChargeCredits(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-600"
                />
                <span className="text-sm text-gray-300">
                  {lang === 'zh' ? '扣除积分' : 'Charge credits'}
                </span>
              </label>
              {chargeCredits && (
                <div className="flex items-center gap-2 ml-6">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={customCredits}
                    onChange={e => setCustomCredits(e.target.value)}
                    placeholder={`${defaultCost}`}
                    className="w-24 px-2 py-1 bg-gray-700 border border-gray-600 rounded text-white text-sm"
                  />
                  <span className="text-xs text-gray-400">
                    {lang === 'zh' ? `默认: ${defaultCost}` : `Default: ${defaultCost}`}
                  </span>
                </div>
              )}
              
              {/* Update Free Change Date */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateFreeChangeDate}
                  onChange={e => setUpdateFreeChangeDate(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-green-600"
                />
                <span className="text-sm text-gray-300">
                  {lang === 'zh' ? '更新免费换机日期 (视为免费换机)' : 'Update free change date (count as free)'}
                </span>
              </label>
            </div>

            {error && (
              <div className="bg-red-900/50 border border-red-700 text-red-400 text-sm p-3 rounded-lg">
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={processing}
                className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-lg py-2.5 font-medium"
              >
                {processing ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : tr('approve')}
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
