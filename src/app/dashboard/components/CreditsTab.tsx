'use client'

import { useState } from 'react'
import { Plus, Minus, Loader2 } from 'lucide-react'
import { useDashboard } from '../context'

export function CreditsTab() {
  const { users, tr, refreshUsers, refreshTransactions } = useDashboard()
  
  const [selectedSeller, setSelectedSeller] = useState('')
  const [amount, setAmount] = useState(10)
  const [reason, setReason] = useState('')
  const [transactionType, setTransactionType] = useState<'add' | 'deduct'>('add')
  const [processing, setProcessing] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const sellers = users.filter(u => u.role === 'seller')
  const selectedSellerData = sellers.find(s => s.id === selectedSeller)

  const handleSubmit = async () => {
    if (!selectedSeller || amount <= 0) {
      setError('Select a seller and enter valid amount')
      return
    }

    setProcessing(true)
    setError('')
    setSuccess('')

    try {
      // Add transaction and update balance atomically on server
      const transRes = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seller_id: selectedSeller,
          amount,
          transaction_type: transactionType,
          reason: reason || (transactionType === 'add' ? 'Credits added by admin' : 'Credits deducted by admin'),
          update_balance: true
        })
      })

      if (!transRes.ok) {
        const data = await transRes.json()
        throw new Error(data.error || 'Failed to process transaction')
      }

      await Promise.all([refreshUsers(), refreshTransactions()])
      
      setSuccess(`Successfully ${transactionType === 'add' ? 'added' : 'deducted'} ${amount} credits`)
      setReason('')
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
        <h3 className="text-lg font-semibold text-white mb-6">{tr('addCredits')}</h3>
        
        <div className="space-y-4">
          {/* Seller Selection */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">{tr('selectSeller')}</label>
            <select
              value={selectedSeller}
              onChange={e => setSelectedSeller(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white"
            >
              <option value="">{tr('selectSeller')}...</option>
              {sellers.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name || s.username} ({tr('credits')}: {s.credit_balance})
                </option>
              ))}
            </select>
          </div>

          {/* Current Balance Display */}
          {selectedSellerData && (
            <div className="bg-gray-700/50 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <span className="text-gray-400">Current Balance:</span>
                <span className="text-2xl font-bold text-blue-400">{selectedSellerData.credit_balance}</span>
              </div>
            </div>
          )}

          {/* Transaction Type */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">{tr('type')}</label>
            <div className="flex gap-3">
              <button
                onClick={() => setTransactionType('add')}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border ${
                  transactionType === 'add'
                    ? 'bg-green-600 border-green-500 text-white'
                    : 'bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600'
                }`}
              >
                <Plus className="w-5 h-5" /> {tr('add')}
              </button>
              <button
                onClick={() => setTransactionType('deduct')}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border ${
                  transactionType === 'deduct'
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600'
                }`}
              >
                <Minus className="w-5 h-5" /> {tr('deduct')}
              </button>
            </div>
          </div>

          {/* Amount */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">{tr('amount')}</label>
            <input
              type="number"
              min={1}
              value={amount}
              onChange={e => setAmount(Math.max(1, parseInt(e.target.value) || 0))}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white text-lg"
            />
          </div>

          {/* Reason */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">{tr('reason')}</label>
            <input
              type="text"
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Optional reason..."
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white"
            />
          </div>

          {/* Preview */}
          {selectedSellerData && (
            <div className="bg-gray-700/50 rounded-lg p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">New Balance:</span>
                <span className={`text-xl font-bold ${transactionType === 'add' ? 'text-green-400' : 'text-red-400'}`}>
                  {transactionType === 'add' 
                    ? selectedSellerData.credit_balance + amount
                    : Math.max(0, selectedSellerData.credit_balance - amount)
                  }
                </span>
              </div>
            </div>
          )}

          {/* Messages */}
          {error && (
            <div className="bg-red-900/50 border border-red-700 text-red-400 text-sm p-3 rounded-lg">
              {error}
            </div>
          )}
          {success && (
            <div className="bg-green-900/50 border border-green-700 text-green-400 text-sm p-3 rounded-lg">
              {success}
            </div>
          )}

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={processing || !selectedSeller}
            className={`w-full py-3 rounded-lg font-medium disabled:opacity-50 ${
              transactionType === 'add'
                ? 'bg-green-600 hover:bg-green-700 text-white'
                : 'bg-red-600 hover:bg-red-700 text-white'
            }`}
          >
            {processing ? (
              <Loader2 className="w-5 h-5 animate-spin mx-auto" />
            ) : (
              `${transactionType === 'add' ? tr('add') : tr('deduct')} ${amount} ${tr('credits')}`
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
