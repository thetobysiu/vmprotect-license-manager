'use client'

import { useState } from 'react'
import { X, Loader2, Zap, Copy, Check } from 'lucide-react'
import { useDashboard } from '../../context'

interface QuickAddModalProps {
  onClose: () => void
}

export function QuickAddModal({ onClose }: QuickAddModalProps) {
  const { user, products, tr, lang, refreshLicenses, refreshTransactions, updateUserCredits } = useDashboard()
  
  const [productId, setProductId] = useState(products[0]?.id || '')
  const [customerName, setCustomerName] = useState('')
  const [hwid, setHwid] = useState('')
  const [duration, setDuration] = useState<number>(1)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [generatedKey, setGeneratedKey] = useState('')
  const [copied, setCopied] = useState(false)

  // No auto-close - let user click close manually

  const copyKey = async () => {
    if (generatedKey) {
      await navigator.clipboard.writeText(generatedKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!hwid.trim()) {
      setError('HWID is required')
      return
    }
    
    if (!productId) {
      setError('Select a product')
      return
    }

    if (user?.role !== 'admin' && (user?.credit_balance || 0) < duration) {
      setError(`Insufficient credits. Need ${duration}, have ${user?.credit_balance}`)
      return
    }

    setGenerating(true)
    setError('')

    try {
      const res = await fetch('/api/generate-licenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          entries: [{
            hwid: hwid.trim(),
            customer_name: customerName.trim(),
            duration_months: duration
          }]
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to generate')
        return
      }

      // Update user credits locally
      if (user && user.role !== 'admin') {
        updateUserCredits(user.credit_balance - duration)
      }

      setSuccess(true)
      setGeneratedKey(data.licenses?.[0]?.license_key || '')
      
      await Promise.all([refreshLicenses(), refreshTransactions()])
    } catch (err) {
      setError('Failed to generate license')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-600/20 rounded-lg">
              <Zap className="w-5 h-5 text-green-400" />
            </div>
            <h3 className="text-lg font-semibold text-white">{tr('quickGenerate')}</h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {success ? (
          <div className="space-y-4">
            <div className="bg-green-900/50 border border-green-700 text-green-400 p-4 rounded-lg text-center">
              {tr('licenseGenerated')}
            </div>
            {generatedKey && (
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
                <p className="font-mono text-xs text-white break-all">{generatedKey}</p>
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
              <label className="block text-sm text-gray-400 mb-2">{tr('product')}</label>
              <select
                value={productId}
                onChange={e => setProductId(e.target.value)}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            
            <div>
              <label className="block text-sm text-gray-400 mb-2">{tr('customerName')}</label>
              <input
                type="text"
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder={tr('customerName')}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white"
              />
            </div>
            
            <div>
              <label className="block text-sm text-gray-400 mb-2">{tr('hwid')}</label>
              <input
                type="text"
                value={hwid}
                onChange={e => setHwid(e.target.value)}
                placeholder="HWID"
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white font-mono text-sm"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm text-gray-400 mb-2">{tr('duration')}</label>
              <select
                value={duration}
                onChange={e => setDuration(parseFloat(e.target.value))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white"
              >
                <option value={0.3}>7 {lang === 'zh' ? '日' : 'days'}</option>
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
                disabled={generating || products.length === 0}
                className="flex-1 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-lg py-2.5 font-medium"
              >
                {generating ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : tr('generate')}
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
