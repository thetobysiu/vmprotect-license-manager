'use client'

import { useState, useMemo } from 'react'
import { format } from 'date-fns'
import { Plus, FileDown, Trash2, Loader2, UserPlus, Users } from 'lucide-react'
import { useDashboard } from '../context'
import { Product } from '@/lib/types'

export function ProductsTab() {
  const { products, users, licenses, sellerProducts, isAdmin, tr, lang, refreshProducts, refreshSellerProducts } = useDashboard()
  
  const [showAddForm, setShowAddForm] = useState(false)
  const [showXmlInput, setShowXmlInput] = useState(false)
  const [xmlInput, setXmlInput] = useState('')
  const [newProduct, setNewProduct] = useState({
    name: '',
    product_code: '',
    bits: 1024,
    public_exp: '',
    private_exp: '',
    modulus: ''
  })
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [assigning, setAssigning] = useState<string | null>(null)
  // Per-product seller selection state
  const [selectedSellerByProduct, setSelectedSellerByProduct] = useState<Record<string, string>>({})

  const sellers = users.filter(u => u.role === 'seller')

  const parseXml = () => {
    try {
      const parser = new DOMParser()
      const doc = parser.parseFromString(xmlInput.trim(), 'text/xml')
      
      // Try to find LicenseManager element (could be root or child)
      const lm = doc.querySelector('LicenseManager') || doc.documentElement
      
      // Parse from attributes first (VMProtect format)
      let productCode = lm?.getAttribute('ProductCode') || ''
      let algorithm = lm?.getAttribute('Algorithm') || 'RSA'
      let bits = parseInt(lm?.getAttribute('Bits') || '1024')
      let modulus = lm?.getAttribute('Modulus') || ''
      let publicExp = lm?.getAttribute('PublicExp') || lm?.getAttribute('PublicExponent') || ''
      let privateExp = lm?.getAttribute('PrivateExp') || lm?.getAttribute('PrivateExponent') || ''
      
      // Fallback to child elements if attributes are empty
      if (!modulus) {
        algorithm = doc.querySelector('Algorithm')?.textContent || algorithm
        bits = parseInt(doc.querySelector('Bits')?.textContent || String(bits))
        modulus = doc.querySelector('Modulus')?.textContent || ''
        publicExp = doc.querySelector('PublicExponent')?.textContent || publicExp
        privateExp = doc.querySelector('PrivateExponent')?.textContent || privateExp
        productCode = doc.querySelector('ProductCode')?.textContent || productCode
      }
      
      if (!modulus || !privateExp || !publicExp) {
        alert(lang === 'zh' ? '无法解析XML，请检查格式' : 'Failed to parse XML. Check the format.')
        return
      }
      
      setNewProduct({
        name: productCode || 'New Product',
        product_code: productCode,
        bits,
        public_exp: publicExp,
        private_exp: privateExp,
        modulus
      })
      
      setShowXmlInput(false)
      setShowAddForm(true)
      setXmlInput('')
    } catch (err) {
      console.error('Failed to parse XML:', err)
      alert(lang === 'zh' ? '解析XML失败' : 'Failed to parse XML')
    }
  }

  const getProductLicenses = (productId: string) => {
    return licenses.filter(l => l.product_id === productId)
  }

  const getAssignedSellers = (productId: string) => {
    // Find sellers assigned to this product via seller_products table
    const assignments = sellerProducts.filter(sp => sp.product_id === productId)
    const sellerIds = new Set(assignments.map(sp => sp.seller_id))
    return users.filter(u => sellerIds.has(u.id))
  }

  const exportXml = (product: Product) => {
    const productLicenses = getProductLicenses(product.id)
    
    // Build license entries
    const licenseEntries = productLicenses.map(lic => {
      const createdDate = lic.created_at ? format(new Date(lic.created_at), 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd')
      return `    <License Date="${createdDate}" CustomerName="${lic.customer_name || ''}" SerialNumber="${lic.license_key}" />`
    }).join('\n')
    
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<LicenseManager ProductCode="${product.product_code || ''}" Algorithm="${product.algorithm || 'RSA'}" Bits="${product.bits}" PublicExp="${product.public_exp}" PrivateExp="${product.private_exp}" Modulus="${product.modulus}">
${licenseEntries}
</LicenseManager>`
    
    const blob = new Blob([xml], { type: 'application/xml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${product.name}_licenses.xml`
    a.click()
  }

  const handleAddProduct = async () => {
    if (!newProduct.name || !newProduct.modulus || !newProduct.private_exp || !newProduct.public_exp) {
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newProduct)
      })
      
      if (res.ok) {
        await refreshProducts()
        setShowAddForm(false)
        setNewProduct({ name: '', product_code: '', bits: 1024, public_exp: '', private_exp: '', modulus: '' })
      }
    } catch (err) {
      console.error('Failed to add product:', err)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('Delete this product? This cannot be undone.')) return
    
    setDeleting(productId)
    try {
      const res = await fetch('/api/products', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: productId })
      })
      
      if (res.ok) {
        await refreshProducts()
      } else {
        const data = await res.json()
        alert(data.error || 'Failed to delete')
      }
    } catch (err) {
      console.error('Failed to delete product:', err)
    } finally {
      setDeleting(null)
    }
  }

  const handleAssignProduct = async (productId: string) => {
    const sellerId = selectedSellerByProduct[productId]
    if (!sellerId) return
    
    setAssigning(productId)
    try {
      const res = await fetch('/api/seller-products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seller_id: sellerId, product_id: productId })
      })
      
      if (res.ok) {
        await refreshSellerProducts()
        setSelectedSellerByProduct(prev => ({ ...prev, [productId]: '' }))
      }
    } catch (err) {
      console.error('Failed to assign product:', err)
    } finally {
      setAssigning(null)
    }
  }

  const handleUnassignSeller = async (productId: string, sellerId: string) => {
    try {
      const res = await fetch('/api/seller-products', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seller_id: sellerId, product_id: productId })
      })
      
      if (res.ok) {
        await refreshSellerProducts()
      }
    } catch (err) {
      console.error('Failed to unassign seller:', err)
    }
  }

  if (!isAdmin) {
    // Seller view - simple list (hide bits and created date)
    return (
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-700 bg-gray-750">
          <h3 className="text-base font-semibold text-white">{tr('assignedProducts')}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-750 border-b border-gray-700">
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('name')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('productCode')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-4 py-8 text-center text-gray-500">
                    {tr('noProducts')}
                  </td>
                </tr>
              ) : (
                products.map(p => (
                  <tr key={p.id} className="hover:bg-gray-750">
                    <td className="px-4 py-3 text-white font-medium">{p.name}</td>
                    <td className="px-4 py-3 text-gray-300 font-mono text-xs">{p.product_code || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // Admin view
  return (
    <div className="space-y-4">
      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={() => setShowXmlInput(true)}
          className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm text-white"
        >
          <FileDown className="w-4 h-4" /> {tr('parseXml')}
        </button>
        <button
          onClick={() => setShowAddForm(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm text-white"
        >
          <Plus className="w-4 h-4" /> {tr('addProduct')}
        </button>
      </div>

      {/* XML Input Modal */}
      {showXmlInput && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-2xl border border-gray-700">
            <h3 className="text-lg font-semibold text-white mb-4">{tr('parseXml')}</h3>
            <textarea
              value={xmlInput}
              onChange={e => setXmlInput(e.target.value)}
              placeholder={tr('xmlInput')}
              className="w-full h-64 bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white font-mono text-sm resize-none"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={parseXml}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2"
              >
                {lang === 'zh' ? '解析' : 'Parse'}
              </button>
              <button
                onClick={() => { setShowXmlInput(false); setXmlInput('') }}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2"
              >
                {tr('cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Product Form */}
      {showAddForm && (
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
          <h3 className="text-lg font-semibold text-white mb-4">{tr('addProduct')}</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">{tr('name')}</label>
              <input
                type="text"
                value={newProduct.name}
                onChange={e => setNewProduct({ ...newProduct, name: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">{tr('productCode')}</label>
              <input
                type="text"
                value={newProduct.product_code}
                onChange={e => setNewProduct({ ...newProduct, product_code: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm text-gray-400 mb-1">Modulus</label>
              <textarea
                value={newProduct.modulus}
                onChange={e => setNewProduct({ ...newProduct, modulus: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white font-mono text-xs h-20"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Public Exponent</label>
              <input
                type="text"
                value={newProduct.public_exp}
                onChange={e => setNewProduct({ ...newProduct, public_exp: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Private Exponent</label>
              <input
                type="text"
                value={newProduct.private_exp}
                onChange={e => setNewProduct({ ...newProduct, private_exp: e.target.value })}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white font-mono text-xs"
              />
            </div>
          </div>
          <div className="flex gap-3 mt-4">
            <button
              onClick={handleAddProduct}
              disabled={saving}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg py-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : tr('create')}
            </button>
            <button
              onClick={() => setShowAddForm(false)}
              className="flex-1 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2"
            >
              {tr('cancel')}
            </button>
          </div>
        </div>
      )}

      {/* Products Table */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-750 border-b border-gray-700">
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('name')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('productCode')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('bits')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{lang === 'zh' ? '已分配销售商' : 'Assigned Sellers'}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('assignProduct')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    {tr('noProducts')}
                  </td>
                </tr>
              ) : (
                products.map(p => (
                  <tr key={p.id} className="hover:bg-gray-750">
                    <td className="px-4 py-3 text-white font-medium">{p.name}</td>
                    <td className="px-4 py-3 text-gray-300 font-mono text-xs">{p.product_code || '-'}</td>
                    <td className="px-4 py-3 text-gray-300">{p.bits}</td>
                    <td className="px-4 py-3">
                      {(() => {
                        const assigned = getAssignedSellers(p.id)
                        if (assigned.length === 0) return <span className="text-gray-500">-</span>
                        return (
                          <div className="flex flex-wrap gap-1">
                            {assigned.map(seller => (
                              <span key={seller.id} className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-600/20 text-blue-400 rounded text-xs">
                                {seller.name || seller.username}
                                <button
                                  onClick={() => handleUnassignSeller(p.id, seller.id)}
                                  className="hover:text-red-400 ml-0.5"
                                  title={lang === 'zh' ? '取消分配' : 'Unassign'}
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <select
                          value={selectedSellerByProduct[p.id] || ''}
                          onChange={e => setSelectedSellerByProduct(prev => ({ ...prev, [p.id]: e.target.value }))}
                          className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-sm text-white"
                        >
                          <option value="">{tr('selectSeller')}</option>
                          {sellers.map(s => (
                            <option key={s.id} value={s.id}>{s.name || s.username}</option>
                          ))}
                        </select>
                        <button
                          onClick={() => handleAssignProduct(p.id)}
                          disabled={!selectedSellerByProduct[p.id] || assigning === p.id}
                          className="p-1.5 bg-green-600 hover:bg-green-700 disabled:opacity-50 rounded text-white"
                        >
                          {assigning === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => exportXml(p)}
                          className="p-1.5 hover:bg-gray-600 rounded text-blue-400"
                          title={tr('exportXml')}
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p.id)}
                          disabled={deleting === p.id}
                          className="p-1.5 hover:bg-red-600/20 rounded text-red-400"
                          title={tr('removeProduct')}
                        >
                          {deleting === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
