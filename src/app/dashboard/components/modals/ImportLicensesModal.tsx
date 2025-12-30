'use client'

import { useState } from 'react'
import { X, Loader2, Trash2, FileText } from 'lucide-react'
import { useDashboard } from '../../context'

interface ImportEntry {
  id: number
  license_key: string
  created_at?: string
}

let entryIdCounter = 0

interface ImportLicensesModalProps {
  onClose: () => void
}

export function ImportLicensesModal({ onClose }: ImportLicensesModalProps) {
  const { products, users, tr, lang, refreshLicenses } = useDashboard()
  
  const [productId, setProductId] = useState(products[0]?.id || '')
  const [assignTo, setAssignTo] = useState('')
  const [entries, setEntries] = useState<ImportEntry[]>([])
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [importCount, setImportCount] = useState(0)
  const [xmlInput, setXmlInput] = useState('')
  const [serialInput, setSerialInput] = useState('')

  const admins = users.filter(u => u.role === 'admin')
  const sellers = users.filter(u => u.role === 'seller')

  // Parse XML format: <License Date="2025-12-02" CustomerName="xxx" SerialNumber="xxx" />
  const parseXml = () => {
    if (!xmlInput.trim()) {
      setError(lang === 'zh' ? '请粘贴XML内容' : 'Please paste XML content')
      return
    }

    const licenseRegex = /<License[^>]*Date="([^"]*)"[^>]*SerialNumber="([^"]*)"[^>]*\/?>/gi
    const matches = [...xmlInput.matchAll(licenseRegex)]
    
    if (matches.length === 0) {
      setError(lang === 'zh' ? '未找到有效的License标签' : 'No valid License tags found')
      return
    }

    const newEntries: ImportEntry[] = matches.map(match => ({
      id: ++entryIdCounter,
      license_key: match[2],
      created_at: match[1]
    }))

    setEntries([...entries, ...newEntries])
    setXmlInput('')
    setError('')
  }

  // Parse serial keys from text box (one per line)
  const parseSerialKeys = () => {
    if (!serialInput.trim()) {
      setError(lang === 'zh' ? '请输入序列号' : 'Please enter serial keys')
      return
    }

    const lines = serialInput.split('\n').map(l => l.trim()).filter(l => l.length > 10)
    
    if (lines.length === 0) {
      setError(lang === 'zh' ? '未找到有效的序列号' : 'No valid serial keys found')
      return
    }

    const newEntries: ImportEntry[] = lines.map(key => ({
      id: ++entryIdCounter,
      license_key: key
    }))

    setEntries([...entries, ...newEntries])
    setSerialInput('')
    setError('')
  }

  const removeEntry = (id: number) => {
    setEntries(entries.filter(e => e.id !== id))
  }

  const handleImport = async () => {
    if (!productId) {
      setError(lang === 'zh' ? '请选择产品' : 'Select a product')
      return
    }
    
    if (!assignTo) {
      setError(lang === 'zh' ? '请选择分配给谁' : 'Select who to assign the licenses to')
      return
    }
    
    const validEntries = entries.filter(e => e.license_key.trim())
    if (validEntries.length === 0) {
      setError(lang === 'zh' ? '没有有效的条目' : 'No valid entries to import')
      return
    }

    setImporting(true)
    setError('')

    try {
      const res = await fetch('/api/licenses/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          seller_id: assignTo,
          entries: validEntries.map(e => ({
            license_key: e.license_key.trim(),
            created_at: e.created_at
          }))
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to import')
        return
      }

      setSuccess(true)
      setImportCount(data.imported || validEntries.length)
      await refreshLicenses()
    } catch (err) {
      setError('Failed to import licenses')
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-full max-w-2xl border border-gray-700 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-600/20 rounded-lg">
              <FileText className="w-5 h-5 text-purple-400" />
            </div>
            <h3 className="text-lg font-semibold text-white">
              {lang === 'zh' ? '导入现有许可证' : 'Import Existing Licenses'}
            </h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {success ? (
          <div className="space-y-4">
            <div className="bg-green-900/50 border border-green-700 text-green-400 p-4 rounded-lg text-center">
              {lang === 'zh' 
                ? `成功导入 ${importCount} 个许可证！` 
                : `Successfully imported ${importCount} license(s)!`}
            </div>
            <button
              onClick={onClose}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2.5"
            >
              {tr('close')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Product & Assignment */}
            <div className="grid grid-cols-2 gap-4">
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
                <label className="block text-sm text-gray-400 mb-2">
                  {lang === 'zh' ? '分配给' : 'Assign To'}
                </label>
                <select
                  value={assignTo}
                  onChange={e => setAssignTo(e.target.value)}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white"
                >
                  <option value="">{lang === 'zh' ? '选择用户...' : 'Select user...'}</option>
                  <optgroup label={lang === 'zh' ? '管理员' : 'Admins'}>
                    {admins.map(u => (
                      <option key={u.id} value={u.id}>{u.name || u.username} (Admin)</option>
                    ))}
                  </optgroup>
                  <optgroup label={lang === 'zh' ? '销售商' : 'Sellers'}>
                    {sellers.map(u => (
                      <option key={u.id} value={u.id}>{u.name || u.username}</option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {/* XML Input */}
            <div className="bg-gray-700/50 rounded-lg p-4">
              <label className="block text-sm text-gray-400 mb-2">
                {lang === 'zh' ? '粘贴XML (支持VMProtect导出格式)' : 'Paste XML (VMProtect export format)'}
              </label>
              <textarea
                value={xmlInput}
                onChange={e => setXmlInput(e.target.value)}
                placeholder={`<License Date="2025-12-02" CustomerName="xxx" SerialNumber="xxx" />`}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white font-mono text-xs h-24 resize-none"
              />
              <button
                onClick={parseXml}
                className="mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm text-white"
              >
                {lang === 'zh' ? '解析XML' : 'Parse XML'}
              </button>
            </div>

            {/* Serial Keys Text Input (Alternative) */}
            <div className="bg-gray-700/50 rounded-lg p-4">
              <label className="block text-sm text-gray-400 mb-2">
                {lang === 'zh' ? '或者直接粘贴序列号 (每行一个)' : 'Or paste serial keys directly (one per line)'}
              </label>
              <textarea
                value={serialInput}
                onChange={e => setSerialInput(e.target.value)}
                placeholder={lang === 'zh' ? '每行一个序列号...' : 'One serial key per line...'}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2.5 text-white font-mono text-xs h-20 resize-none"
              />
              <button
                onClick={parseSerialKeys}
                className="mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm text-white"
              >
                {lang === 'zh' ? '解析序列号' : 'Parse Serial Keys'}
              </button>
            </div>

            {/* Entries Table */}
            <div className="bg-gray-700/30 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
                <span className="text-sm text-gray-400">
                  {lang === 'zh' ? `已解析 ${entries.length} 个序列号` : `${entries.length} Serial Number(s) Parsed`}
                </span>
                {entries.length > 0 && (
                  <button
                    onClick={() => setEntries([])}
                    className="px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded text-xs"
                  >
                    {lang === 'zh' ? '清空' : 'Clear'}
                  </button>
                )}
              </div>
              <div className="max-h-48 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-700 text-gray-400 text-xs">
                      <th className="text-left px-3 py-2">{tr('date')}</th>
                      <th className="text-left px-3 py-2">{tr('serialNumber')}</th>
                      <th className="px-3 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                    {entries.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-3 py-6 text-center text-gray-500">
                          {lang === 'zh' ? '粘贴XML并点击"解析XML"添加条目' : 'Paste XML and click "Parse XML" to add entries'}
                        </td>
                      </tr>
                    ) : (
                      entries.map(entry => (
                        <tr key={entry.id}>
                          <td className="px-3 py-2 text-gray-400 text-xs">
                            {entry.created_at || '-'}
                          </td>
                          <td className="px-3 py-2 text-white font-mono text-xs truncate max-w-[300px]" title={entry.license_key}>
                            {entry.license_key.substring(0, 40)}...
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
                onClick={handleImport}
                disabled={importing || entries.length === 0 || !productId || !assignTo}
                className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg py-2.5 font-medium"
              >
                {importing ? (
                  <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                ) : (
                  lang === 'zh' ? `导入 ${entries.length} 个许可证` : `Import ${entries.length} License(s)`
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
