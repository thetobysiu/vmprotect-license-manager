'use client'

import { useState, useRef } from 'react'
import { X, Loader2, FileUp, Trash2, Plus, Download, Zap, Copy, Check } from 'lucide-react'
import { useDashboard } from '../../context'

interface GenerateEntry {
  id: number
  customerName: string
  hwid: string
  durationMonths: number // Can be 0.3 for 7 days
}

let entryIdCounter = 0

interface GenerateModalProps {
  onClose: () => void
}

export function GenerateModal({ onClose }: GenerateModalProps) {
  const { products, user, tr, lang, refreshLicenses, refreshTransactions, updateUserCredits } = useDashboard()
  
  const [productId, setProductId] = useState(products[0]?.id || '')
  const [entries, setEntries] = useState<GenerateEntry[]>([])
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [generatedLicenses, setGeneratedLicenses] = useState<any[]>([])
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  
  const fileInputRef = useRef<HTMLInputElement>(null)

  const totalCredits = entries.reduce((sum, e) => sum + e.durationMonths, 0)
  const hasEnoughCredits = user?.role === 'admin' || (user?.credit_balance || 0) >= totalCredits

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const text = event.target?.result as string
      parseCSV(text)
    }
    reader.readAsText(file)
    
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const parseCSV = (text: string) => {
    const lines = text.split('\n').filter(l => l.trim())
    const newEntries: GenerateEntry[] = []
    
    // Check if first line is header
    const firstLine = lines[0]?.toLowerCase() || ''
    const startIndex = firstLine.includes('customer') || firstLine.includes('hwid') ? 1 : 0
    
    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line) continue
      
      const parts = line.split(',').map(p => p.trim().replace(/^["']|["']$/g, ''))
      
      if (parts.length >= 3) {
        // Format: customer, duration, hwid
        const [customerName, durationStr, hwid] = parts
        newEntries.push({
          id: ++entryIdCounter,
          customerName,
          hwid,
          durationMonths: Math.min(12, Math.max(0.3, parseFloat(durationStr) || 1))
        })
      } else if (parts.length === 1 && parts[0]) {
        // Just HWID
        newEntries.push({
          id: ++entryIdCounter,
          customerName: '',
          hwid: parts[0],
          durationMonths: 1
        })
      }
    }
    
    if (newEntries.length === 0) {
      setError(lang === 'zh' ? '没有解析到有效条目' : 'No valid entries parsed from file')
      return
    }
    
    setEntries([...entries, ...newEntries])
    setError('')
  }

  const downloadTemplate = () => {
    const template = 'customer_name,duration_months,hwid\nJohn Doe,1,AAAAAAAAAAAAAAAAAAAAAA==\nJane Smith,3,BBBBBBBBBBBBBBBBBBBBBB=='
    const blob = new Blob([template], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'license_template.csv'
    a.click()
  }

  const addEntry = () => {
    setEntries([...entries, {
      id: ++entryIdCounter,
      customerName: '',
      hwid: '',
      durationMonths: 1
    }])
  }

  const updateEntry = (id: number, field: keyof GenerateEntry, value: string | number) => {
    setEntries(entries.map(e => e.id === id ? { ...e, [field]: value } : e))
  }

  const removeEntry = (id: number) => {
    setEntries(entries.filter(e => e.id !== id))
  }

  const copyToClipboard = async (key: string) => {
    await navigator.clipboard.writeText(key)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const handleGenerate = async () => {
    if (!productId) {
      setError(lang === 'zh' ? '请选择产品' : 'Select a product')
      return
    }
    
    const validEntries = entries.filter(e => e.hwid.trim())
    if (validEntries.length === 0) {
      setError(lang === 'zh' ? '没有有效条目' : 'No valid entries')
      return
    }

    if (!hasEnoughCredits) {
      setError(lang === 'zh' 
        ? `积分不足。需要 ${totalCredits}，现有 ${user?.credit_balance}`
        : `Insufficient credits. Need ${totalCredits}, have ${user?.credit_balance}`)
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
          entries: validEntries.map(e => ({
            hwid: e.hwid.trim(),
            customer_name: e.customerName.trim(),
            duration_months: e.durationMonths
          }))
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to generate')
        return
      }

      setSuccess(true)
      setGeneratedLicenses(data.licenses || [])
      
      // Update credits
      if (user?.role !== 'admin' && data.credits_used) {
        updateUserCredits((user?.credit_balance || 0) - data.credits_used)
      }
      
      await refreshLicenses()
      await refreshTransactions()
    } catch (err) {
      setError(lang === 'zh' ? '生成许可证失败' : 'Failed to generate licenses')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-full max-w-3xl border border-gray-700 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600/20 rounded-lg">
              <Zap className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">{tr('generate')}</h3>
              <p className="text-sm text-gray-400">
                {tr('credits')}: <span className="font-bold text-blue-400">{user?.credit_balance || 0}</span>
              </p>
            </div>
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
            
            {generatedLicenses.length > 0 && (
              <div className="bg-gray-700/50 rounded-lg p-4 max-h-64 overflow-y-auto">
                <div className="text-sm text-gray-400 mb-2">
                  {lang === 'zh' ? '生成的许可证:' : 'Generated Licenses:'}
                </div>
                {generatedLicenses.map((lic, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2 border-b border-gray-600 last:border-0">
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-gray-400">{lic.customer_name || 'N/A'}</div>
                      <div className="font-mono text-xs text-white truncate">{lic.license_key}</div>
                    </div>
                    <button
                      onClick={() => copyToClipboard(lic.license_key)}
                      className="ml-2 p-1.5 hover:bg-gray-600 rounded text-gray-400"
                    >
                      {copiedKey === lic.license_key ? (
                        <Check className="w-4 h-4 text-green-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))}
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
          <div className="space-y-4">
            {/* Product Selection */}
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
              {products.length === 0 && (
                <p className="text-sm text-red-400 mt-1">
                  {lang === 'zh' ? '没有产品。管理员需要先创建。' : 'No products. Admin needs to create one.'}
                </p>
              )}
            </div>

            {/* CSV Upload */}
            <div className="bg-gray-700/50 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-gray-400">
                  {lang === 'zh' ? '格式: 客户名, 时长(月), HWID' : 'Format: customer_name, duration_months, hwid'}
                </span>
                <div className="flex gap-2">
                  <button 
                    onClick={downloadTemplate}
                    className="flex items-center gap-1 px-3 py-1.5 bg-gray-600 hover:bg-gray-500 rounded text-xs text-gray-300"
                  >
                    <Download className="w-3 h-3" /> {lang === 'zh' ? '模板' : 'Template'}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button 
                    onClick={() => fileInputRef.current?.click()} 
                    className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded text-xs text-white"
                  >
                    <FileUp className="w-3 h-3" /> {lang === 'zh' ? '上传' : 'Upload'}
                  </button>
                </div>
              </div>
            </div>

            {/* Entries Table */}
            <div className="bg-gray-700/30 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-400">
                    {lang === 'zh' ? `条目 (${entries.length})` : `Entries (${entries.length})`}
                  </span>
                  <span className={`text-sm font-bold ${hasEnoughCredits ? 'text-green-400' : 'text-red-400'}`}>
                    {totalCredits} {tr('credits')}
                  </span>
                </div>
                <button
                  onClick={addEntry}
                  className="flex items-center gap-1 px-3 py-1.5 bg-gray-600 hover:bg-gray-500 rounded text-sm text-white"
                >
                  <Plus className="w-3 h-3" /> {lang === 'zh' ? '添加' : 'Add'}
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-700 text-gray-400 text-xs">
                      <th className="text-left px-3 py-2">{tr('customer')}</th>
                      <th className="text-left px-3 py-2">{tr('hwid')}</th>
                      <th className="text-left px-3 py-2 w-24">{tr('duration')}</th>
                      <th className="px-3 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                    {entries.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-gray-500">
                          {lang === 'zh' ? '没有条目。上传文件或手动添加。' : 'No entries. Upload file or add manually.'}
                        </td>
                      </tr>
                    ) : (
                      entries.map(entry => (
                        <tr key={entry.id}>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={entry.customerName}
                              onChange={e => updateEntry(entry.id, 'customerName', e.target.value)}
                              className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white text-xs"
                              placeholder={lang === 'zh' ? '客户名' : 'Customer'}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={entry.hwid}
                              onChange={e => updateEntry(entry.id, 'hwid', e.target.value)}
                              className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1 text-white font-mono text-xs"
                              placeholder="HWID"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={entry.durationMonths}
                              onChange={e => updateEntry(entry.id, 'durationMonths', parseFloat(e.target.value))}
                              className="w-full bg-gray-700 border border-gray-600 rounded px-1 py-1 text-white text-xs"
                            >
                              <option value={0.3}>7{lang === 'zh' ? '日' : 'd'}</option>
                              {[1,2,3,4,5,6].map(m => (
                                <option key={m} value={m}>{m}{lang === 'zh' ? '月' : 'm'}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <button
                              onClick={() => removeEntry(entry.id)}
                              className="p-1 text-red-400 hover:bg-red-900/50 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {error && (
              <div className="bg-red-900/50 border border-red-700 text-red-400 text-sm p-3 rounded-lg">
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                onClick={handleGenerate}
                disabled={generating || entries.length === 0 || !productId || !hasEnoughCredits}
                className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg py-2.5 font-medium"
              >
                {generating ? (
                  <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                ) : (
                  lang === 'zh' 
                    ? `生成 ${entries.filter(e => e.hwid.trim()).length} 个许可证`
                    : `Generate ${entries.filter(e => e.hwid.trim()).length} License(s)`
                )}
              </button>
              <button
                onClick={onClose}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2.5"
              >
                {tr('cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
