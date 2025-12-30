'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { Plus, Loader2, Shield, User as UserIcon, Package, Trash2 } from 'lucide-react'
import { useDashboard } from '../context'

export function UsersTab() {
  const { users, products, sellerProducts, tr, lang, refreshUsers, user: currentUser } = useDashboard()

  const getAssignedProducts = (userId: string) => {
    const assignments = sellerProducts.filter(sp => sp.seller_id === userId)
    return assignments.map(sp => products.find(p => p.id === sp.product_id)).filter(Boolean)
  }
  
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newUser, setNewUser] = useState({ username: '', password: '', name: '' })
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState('')

  const handleDeleteUser = async (userId: string, username: string) => {
    if (!confirm(lang === 'zh' ? `确定要删除用户 "${username}" 吗？此操作无法撤销。` : `Delete user "${username}"? This cannot be undone.`)) return
    
    setDeleting(userId)
    try {
      const res = await fetch('/api/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId })
      })
      
      if (res.ok) {
        await refreshUsers()
      } else {
        const data = await res.json()
        alert(data.error || 'Failed to delete user')
      }
    } catch (err) {
      console.error('Failed to delete user:', err)
    } finally {
      setDeleting(null)
    }
  }

  const handleCreate = async () => {
    if (!newUser.username || !newUser.password) {
      setError('Username and password required')
      return
    }

    setCreating(true)
    setError('')
    
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser)
      })
      
      const data = await res.json()
      
      if (!res.ok) {
        setError(data.error || 'Failed to create user')
        return
      }
      
      await refreshUsers()
      setShowCreateForm(false)
      setNewUser({ username: '', password: '', name: '' })
    } catch (err) {
      setError('Failed to create user')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Create User Form */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-white">{tr('createSeller')}</h3>
          {!showCreateForm && (
            <button
              onClick={() => setShowCreateForm(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm text-white"
            >
              <Plus className="w-4 h-4" /> {tr('create')}
            </button>
          )}
        </div>
        
        {showCreateForm && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">{tr('username')}</label>
                <input
                  type="text"
                  value={newUser.username}
                  onChange={e => setNewUser({ ...newUser, username: e.target.value })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                  placeholder={tr('username')}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">{tr('password')}</label>
                <input
                  type="password"
                  value={newUser.password}
                  onChange={e => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                  placeholder={tr('password')}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">{tr('displayName')}</label>
                <input
                  type="text"
                  value={newUser.name}
                  onChange={e => setNewUser({ ...newUser, name: e.target.value })}
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                  placeholder={tr('displayName')}
                />
              </div>
            </div>
            
            {error && (
              <div className="bg-red-900/50 border border-red-700 text-red-400 text-sm p-3 rounded-lg">
                {error}
              </div>
            )}
            
            <div className="flex gap-3">
              <button
                onClick={handleCreate}
                disabled={creating}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg text-white"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : tr('create')}
              </button>
              <button
                onClick={() => { setShowCreateForm(false); setError('') }}
                className="px-6 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white"
              >
                {tr('cancel')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Users Table */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-700 bg-gray-750">
          <h3 className="text-base font-semibold text-white">{tr('allUsers')}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-750 border-b border-gray-700">
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('username')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('displayName')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('role')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('credits')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{lang === 'zh' ? '已分配产品' : 'Assigned Products'}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('created')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{tr('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {users.map(u => (
                <tr key={u.id} className="hover:bg-gray-750">
                  <td className="px-4 py-3 text-white font-medium">{u.username}</td>
                  <td className="px-4 py-3 text-gray-300">{u.name || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${
                      u.role === 'admin' 
                        ? 'text-purple-400 bg-purple-400/10' 
                        : 'text-blue-400 bg-blue-400/10'
                    }`}>
                      {u.role === 'admin' ? <Shield className="w-3 h-3" /> : <UserIcon className="w-3 h-3" />}
                      {u.role === 'admin' ? tr('admin') : tr('seller')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-300 font-medium">{u.credit_balance}</td>
                  <td className="px-4 py-3">
                    {u.role === 'seller' ? (
                      (() => {
                        const assigned = getAssignedProducts(u.id)
                        if (assigned.length === 0) return <span className="text-gray-500">-</span>
                        return (
                          <div className="flex items-center gap-1 flex-wrap">
                            <Package className="w-3 h-3 text-green-400" />
                            <span className="text-xs text-green-400" title={assigned.map(p => p?.name).join(', ')}>
                              {assigned.length} {lang === 'zh' ? '个产品' : 'product(s)'}
                            </span>
                          </div>
                        )
                      })()
                    ) : (
                      <span className="text-gray-500">{lang === 'zh' ? '全部' : 'All'}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-300">
                    {u.created_at ? format(new Date(u.created_at), 'yyyy-MM-dd') : '-'}
                  </td>
                  <td className="px-4 py-3">
                    {u.id !== currentUser?.id && (
                      <button
                        onClick={() => handleDeleteUser(u.id, u.username)}
                        disabled={deleting === u.id}
                        className="p-1.5 hover:bg-red-600/20 rounded text-red-400"
                        title={lang === 'zh' ? '删除用户' : 'Delete user'}
                      >
                        {deleting === u.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
