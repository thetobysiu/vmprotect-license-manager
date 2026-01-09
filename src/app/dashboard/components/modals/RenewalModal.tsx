'use client'

import { useState, useMemo, useEffect } from 'react'
import { X, Loader2, RotateCcw, Copy, Check } from 'lucide-react'
import { format, addMonths, addDays } from 'date-fns'
import { useDashboard } from '../../context'
import { License } from '@/lib/types'

interface RenewalModalProps {
  license: License
  onClose: () => void
}

export function RenewalModal({ license, onClose }: RenewalModalProps) {
  const { user, products, tr, lang, refreshLicenses, refreshTransactions, updateUserCredits } = useDashboard()
  
  const [duration, setDuration] = useState<number>(1)
  const [renewing, setRenewing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [newKey, setNewKey] = useState('')
  const [copied, setCopied] = useState(false)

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

  const product = products.find(p => p.id === license.product_id)
  
  const newExpiry = useMemo(() => {
    const currentExpiry = new Date(license.expiry_date)
    const now = new Date()
    const baseDate = currentExpiry > now ? currentExpiry : now
    // 0.3 = 7 days, otherwise months
    if (duration === 0.3) {
      return addDays(baseDate, 7)
    }
    return addMonths(baseDate, duration)
  }, [license.expiry_date, duration])

  const canRenew = user?.role === 'admin' || (user?.credit_balance || 0) >= duration

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!canRenew) {
      setError(`Insufficient credits. Need ${duration}, have ${user?.credit_balance}`)
      return
    }

    setRenewing(true)
    setError('')

    try {
      const res = await fetch('/api/licenses/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          license_id: license.id,
          duration_months: duration
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to renew')
        return
      }

      // Update user credits locally
      if (user && user.role !== 'admin') {
        updateUserCredits(user.credit_balance - duration)
      }

      setSuccess(true)
      setNewKey(data.license?.license_key || '')
      
      await Promise.all([refreshLicenses(), refreshTransactions()])
    } catch (err) {
      setError('Failed to renew license')
    } finally {
      setRenewing(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600/20 rounded-lg">
              <RotateCcw className="w-5 h-5 text-blue-400" />
            </div>
            <h3 className="text-lg font-semibold text-white">{tr('renewLicense')}</h3>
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
              <span className="text-gray-400">{tr('product')}:</span>
              <span className="text-white ml-2">{product?.name || 'N/A'}</span>
            </div>
          </div>
        </div>

        {success ? (
          <div className="space-y-4">
            <div className="bg-green-900/50 border border-green-700 text-green-400 p-4 rounded-lg text-center">
              {tr('licenseRenewed')}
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
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">{tr('currentExpiry')}</label>
                <div className="bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white">
                  {format(new Date(license.expiry_date), 'yyyy-MM-dd')}
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">{tr('newExpiry')}</label>
                <div className="bg-gray-700 border border-green-600 rounded-lg px-4 py-2.5 text-green-400">
                  {format(newExpiry, 'yyyy-MM-dd')}
                </div>
              </div>
            </div>
            
            <div>
              <label className="block text-sm text-gray-400 mb-2">{tr('duration')}</label>
              <select
                value={duration}
                onChange={e => setDuration(parseFloat(e.target.value))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white"
              >
                <option value={0.3}>7 {lang === 'zh' ? '日' : 'days'} (0.3 {tr('credits')})</option>
                {[1, 2, 3, 4, 5, 6].map(m => (
                  <option key={m} value={m}>{m} {lang === 'zh' ? '月' : (m === 1 ? 'month' : 'months')}</option>
                ))}
              </select>
            </div>

            <div className="bg-gray-700/50 rounded-lg p-3 text-sm text-gray-400">
              {tr('creditWarning')} <span className="text-blue-400 font-bold">{duration}</span> {tr('credit')}
            </div>

            {error && (
              <div className="bg-red-900/50 border border-red-700 text-red-400 text-sm p-3 rounded-lg">
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={renewing || !canRenew}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg py-2.5 font-medium"
              >
                {renewing ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : tr('renew')}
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
