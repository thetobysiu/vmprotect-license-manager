'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, LogOut, Loader2, Globe, Key, History, FileText, Package, Users, CreditCard } from 'lucide-react'
import { DashboardProvider, useDashboard, TabType } from './context'
import { LicensesTab, CreditHistoryTab, RequestsTab, ProductsTab, UsersTab, CreditsTab } from './components'
import { 
  PasswordModal, 
  QuickAddModal, 
  RequestModal, 
  RenewalModal, 
  HwidChangeModal, 
  LanguageModal,
  ImportLicensesModal,
  GenerateModal
} from './components/modals'
import { License, ApprovalRequest } from '@/lib/types'

function DashboardContent() {
  const router = useRouter()
  const { 
    user, 
    isAdmin, 
    loading, 
    tr, 
    activeTab, 
    setActiveTab,
    pendingCount 
  } = useDashboard()

  // Modal states
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [showQuickAddModal, setShowQuickAddModal] = useState(false)
  const [showLanguageModal, setShowLanguageModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  
  // Request modals
  const [refundLicense, setRefundLicense] = useState<License | null>(null)
  const [hwidChangeLicense, setHwidChangeLicense] = useState<License | null>(null)
  const [renewLicense, setRenewLicense] = useState<License | null>(null)
  const [processHwidRequest, setProcessHwidRequest] = useState<ApprovalRequest | null>(null)

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    )
  }

  const tabs: { id: TabType; label: string; icon: React.ReactNode; adminOnly?: boolean; badge?: number }[] = [
    { id: 'licenses', label: tr('licenses'), icon: <Key className="w-4 h-4" /> },
    { id: 'history', label: tr('creditHistory'), icon: <History className="w-4 h-4" /> },
    { id: 'requests', label: tr('requests'), icon: <FileText className="w-4 h-4" />, badge: isAdmin ? pendingCount : undefined },
    { id: 'products', label: tr('products'), icon: <Package className="w-4 h-4" /> },
    { id: 'users', label: tr('users'), icon: <Users className="w-4 h-4" />, adminOnly: true },
    { id: 'credits', label: tr('creditMgmt'), icon: <CreditCard className="w-4 h-4" />, adminOnly: true },
  ]

  const visibleTabs = tabs.filter(t => !t.adminOnly || isAdmin)

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100">
      {/* Header */}
      <header className="bg-gray-800 border-b border-gray-700 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            {/* Logo & Title */}
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="p-1.5 sm:p-2 bg-blue-600 rounded-lg">
                <KeyRound className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <h1 className="text-lg font-bold text-white hidden md:block">{tr('licenseManager')}</h1>
            </div>

            {/* User Info & Actions */}
            <div className="flex items-center gap-2 sm:gap-4">
              {/* Credits */}
              <div className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 bg-gray-700 rounded-lg">
                <span className="text-xs sm:text-sm text-gray-400 hidden sm:inline">{tr('credits')}:</span>
                <span className="text-xs sm:text-sm font-bold text-blue-400">{user?.credit_balance || 0}</span>
              </div>

              {/* User Name & Role */}
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-white">{user?.name || user?.username}</p>
                <p className="text-xs text-gray-400">{user?.role === 'admin' ? tr('admin') : tr('seller')}</p>
              </div>

              {/* Language */}
              <button
                onClick={() => setShowLanguageModal(true)}
                className="p-2 hover:bg-gray-700 rounded-lg text-gray-400 hover:text-white"
                title={tr('language')}
              >
                <Globe className="w-5 h-5" />
              </button>

              {/* Change Password - hidden on mobile */}
              <button
                onClick={() => setShowPasswordModal(true)}
                className="hidden sm:block px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm text-gray-300"
              >
                {tr('changePassword')}
              </button>

              {/* Logout */}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-sm"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">{tr('logout')}</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="bg-gray-800/50 border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-4">
          <nav className="flex gap-1 overflow-x-auto py-2">
            {visibleTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-400 hover:bg-gray-700 hover:text-white'
                }`}
              >
                {tab.icon}
                {tab.label}
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="px-1.5 py-0.5 bg-yellow-500 text-black text-xs font-bold rounded-full min-w-[20px] text-center">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {activeTab === 'licenses' && (
          <LicensesTab
            onQuickAdd={() => setShowQuickAddModal(true)}
            onGenerate={() => setShowGenerateModal(true)}
            onRenew={setRenewLicense}
            onRefund={setRefundLicense}
            onHwidChange={setHwidChangeLicense}
            onImport={() => setShowImportModal(true)}
          />
        )}
        {activeTab === 'history' && <CreditHistoryTab />}
        {activeTab === 'requests' && (
          <RequestsTab onProcessHwid={setProcessHwidRequest} />
        )}
        {activeTab === 'products' && <ProductsTab />}
        {activeTab === 'users' && isAdmin && <UsersTab />}
        {activeTab === 'credits' && isAdmin && <CreditsTab />}
      </main>

      {/* Modals */}
      {showPasswordModal && (
        <PasswordModal onClose={() => setShowPasswordModal(false)} />
      )}
      {showQuickAddModal && (
        <QuickAddModal onClose={() => setShowQuickAddModal(false)} />
      )}
      {showLanguageModal && (
        <LanguageModal onClose={() => setShowLanguageModal(false)} />
      )}
      {showImportModal && isAdmin && (
        <ImportLicensesModal onClose={() => setShowImportModal(false)} />
      )}
      {showGenerateModal && (
        <GenerateModal onClose={() => setShowGenerateModal(false)} />
      )}
      {refundLicense && (
        <RequestModal
          license={refundLicense}
          requestType="refund"
          onClose={() => setRefundLicense(null)}
        />
      )}
      {hwidChangeLicense && (
        <RequestModal
          license={hwidChangeLicense}
          requestType="change_hwid"
          onClose={() => setHwidChangeLicense(null)}
        />
      )}
      {renewLicense && (
        <RenewalModal
          license={renewLicense}
          onClose={() => setRenewLicense(null)}
        />
      )}
      {processHwidRequest && (
        <HwidChangeModal
          request={processHwidRequest}
          onClose={() => setProcessHwidRequest(null)}
        />
      )}
    </div>
  )
}

export default function DashboardPage() {
  return (
    <DashboardProvider>
      <DashboardContent />
    </DashboardProvider>
  )
}
