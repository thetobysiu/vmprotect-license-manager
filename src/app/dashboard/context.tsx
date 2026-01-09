'use client'

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Language, t, TranslationKey } from '@/lib/translations'
import { User, Product, License, CreditTransaction, ApprovalRequest } from '@/lib/types'

interface SellerProduct {
  id: string
  seller_id: string
  product_id: string
  products?: { id: string; name: string }
}

export type TabType = 'licenses' | 'history' | 'requests' | 'products' | 'users' | 'credits'

interface DashboardContextType {
  // User & Auth
  user: User | null
  isAdmin: boolean
  
  // Language
  lang: Language
  setLang: (lang: Language) => void
  setDefaultLang: (lang: Language) => Promise<void>
  tr: (key: TranslationKey) => string
  
  // Settings
  settings: Record<string, string>
  updateSetting: (key: string, value: string) => Promise<void>
  
  // Data
  licenses: License[]
  products: Product[]
  users: User[]
  transactions: CreditTransaction[]
  requests: ApprovalRequest[]
  sellerProducts: SellerProduct[]
  pendingCount: number
  
  // Loading states
  loading: boolean
  
  // Actions
  refreshData: () => Promise<void>
  refreshLicenses: () => Promise<void>
  refreshTransactions: () => Promise<void>
  refreshRequests: () => Promise<void>
  refreshProducts: () => Promise<void>
  refreshUsers: () => Promise<void>
  refreshSellerProducts: () => Promise<void>
  updateUserCredits: (newBalance: number) => void
  
  // Tab
  activeTab: TabType
  setActiveTab: (tab: TabType) => void
}

const DashboardContext = createContext<DashboardContextType | null>(null)

export function useDashboard() {
  const context = useContext(DashboardContext)
  if (!context) {
    throw new Error('useDashboard must be used within DashboardProvider')
  }
  return context
}

interface DashboardProviderProps {
  children: ReactNode
}

export function DashboardProvider({ children }: DashboardProviderProps) {
  const router = useRouter()
  
  // Core state
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [lang, setLang] = useState<Language>('en')
  const [activeTab, setActiveTab] = useState<TabType>('licenses')
  
  // Data state
  const [licenses, setLicenses] = useState<License[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [users, setUsers] = useState<User[]>([])
  const [transactions, setTransactions] = useState<CreditTransaction[]>([])
  const [requests, setRequests] = useState<ApprovalRequest[]>([])
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>([])

  const isAdmin = user?.role === 'admin'
  const pendingCount = requests.filter(r => r.status === 'pending').length

  const tr = useCallback((key: TranslationKey) => t(lang, key), [lang])

  // Load language and settings
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const res = await fetch('/api/settings')
        if (res.ok) {
          const data = await res.json()
          setSettings(data.settings || {})
          
          // Check localStorage first for language (user override)
          const saved = localStorage.getItem('lang') as Language
          if (saved) {
            setLang(saved)
          } else if (data.settings?.language) {
            setLang(data.settings.language as Language)
          }
        }
      } catch (err) {
        console.error('Failed to load settings:', err)
      }
    }
    loadSettings()
  }, [])

  // Save language changes to localStorage
  useEffect(() => {
    localStorage.setItem('lang', lang)
  }, [lang])

  // Admin function to set default language for all users
  const setDefaultLang = useCallback(async (newLang: Language) => {
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'language', value: newLang })
      })
      if (res.ok) {
        setLang(newLang)
        setSettings(prev => ({ ...prev, language: newLang }))
      }
    } catch (err) {
      console.error('Failed to save default language:', err)
    }
  }, [])

  // Update any setting (admin only)
  const updateSetting = useCallback(async (key: string, value: string) => {
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value })
      })
      if (res.ok) {
        setSettings(prev => ({ ...prev, [key]: value }))
      }
    } catch (err) {
      console.error('Failed to save setting:', err)
    }
  }, [])

  // Fetch functions
  const refreshLicenses = useCallback(async () => {
    try {
      const res = await fetch('/api/licenses')
      if (res.ok) {
        const data = await res.json()
        setLicenses(data.licenses || [])
      }
    } catch (err) {
      console.error('Failed to fetch licenses:', err)
    }
  }, [])

  const refreshProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/products')
      if (res.ok) {
        const data = await res.json()
        setProducts(data.products || [])
      }
    } catch (err) {
      console.error('Failed to fetch products:', err)
    }
  }, [])

  const refreshUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/users')
      if (res.ok) {
        const data = await res.json()
        setUsers(data.users || [])
      }
    } catch (err) {
      console.error('Failed to fetch users:', err)
    }
  }, [])

  const refreshTransactions = useCallback(async () => {
    try {
      const res = await fetch('/api/transactions')
      if (res.ok) {
        const data = await res.json()
        setTransactions(data.transactions || [])
      }
    } catch (err) {
      console.error('Failed to fetch transactions:', err)
    }
  }, [])

  const refreshRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/requests')
      if (res.ok) {
        const data = await res.json()
        setRequests(data.requests || [])
      }
    } catch (err) {
      console.error('Failed to fetch requests:', err)
    }
  }, [])

  const refreshSellerProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/seller-products')
      if (res.ok) {
        const data = await res.json()
        setSellerProducts(data.assignments || [])
      }
    } catch (err) {
      console.error('Failed to fetch seller products:', err)
    }
  }, [])

  const refreshData = useCallback(async () => {
    await Promise.all([
      refreshLicenses(),
      refreshProducts(),
      refreshTransactions(),
      refreshRequests(),
      ...(isAdmin ? [refreshUsers()] : [])
    ])
  }, [refreshLicenses, refreshProducts, refreshTransactions, refreshRequests, refreshUsers, isAdmin])

  const updateUserCredits = useCallback((newBalance: number) => {
    if (user) {
      setUser({ ...user, credit_balance: newBalance })
    }
  }, [user])

  // Initial load
  useEffect(() => {
    const loadInitial = async () => {
      try {
        const sessionRes = await fetch('/api/auth/session')
        const sessionData = await sessionRes.json()
        
        if (!sessionData.user) {
          router.push('/login')
          return
        }
        
        setUser(sessionData.user)
        
        // Load all data in parallel
        const promises = [
          fetch('/api/licenses').then(r => r.ok ? r.json() : { licenses: [] }),
          fetch('/api/products').then(r => r.ok ? r.json() : { products: [] }),
          fetch('/api/transactions').then(r => r.ok ? r.json() : { transactions: [] }),
          fetch('/api/requests').then(r => r.ok ? r.json() : { requests: [] }),
          fetch('/api/seller-products').then(r => r.ok ? r.json() : { assignments: [] }),
        ]
        
        if (sessionData.user.role === 'admin') {
          promises.push(fetch('/api/users').then(r => r.ok ? r.json() : { users: [] }))
        }
        
        const results = await Promise.all(promises)
        
        setLicenses(results[0].licenses || [])
        setProducts(results[1].products || [])
        setTransactions(results[2].transactions || [])
        setRequests(results[3].requests || [])
        setSellerProducts(results[4].assignments || [])
        if (results[5]) {
          setUsers(results[5].users || [])
        }
      } catch (err) {
        console.error('Failed to load dashboard:', err)
      } finally {
        setLoading(false)
      }
    }
    
    loadInitial()
  }, [router])

  const value: DashboardContextType = {
    user,
    isAdmin,
    lang,
    setLang,
    setDefaultLang,
    tr,
    settings,
    updateSetting,
    licenses,
    products,
    users,
    transactions,
    requests,
    sellerProducts,
    pendingCount,
    loading,
    refreshData,
    refreshLicenses,
    refreshTransactions,
    refreshRequests,
    refreshProducts,
    refreshUsers,
    refreshSellerProducts,
    updateUserCredits,
    activeTab,
    setActiveTab,
  }

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  )
}
