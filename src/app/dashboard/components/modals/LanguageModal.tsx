'use client'

import { useState } from 'react'
import { X, Globe, Loader2 } from 'lucide-react'
import { useDashboard } from '../../context'
import { Language } from '@/lib/translations'

interface LanguageModalProps {
  onClose: () => void
}

export function LanguageModal({ onClose }: LanguageModalProps) {
  const { lang, setLang, setDefaultLang, isAdmin, tr } = useDashboard()
  const [saving, setSaving] = useState(false)

  const handleSelect = (newLang: Language) => {
    setLang(newLang)
    onClose()
  }

  const handleSetDefault = async (newLang: Language) => {
    setSaving(true)
    await setDefaultLang(newLang)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-full max-w-sm border border-gray-700">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-600/20 rounded-lg">
              <Globe className="w-5 h-5 text-purple-400" />
            </div>
            <h3 className="text-lg font-semibold text-white">{tr('languageSettings')}</h3>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => handleSelect('en')}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border ${
              lang === 'en' 
                ? 'bg-blue-600/20 border-blue-500 text-blue-400' 
                : 'bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600'
            }`}
          >
            <span className="flex items-center gap-3">
              <span className="text-xl">🇬🇧</span>
              <span>{tr('english')}</span>
            </span>
            {lang === 'en' && <span className="text-blue-400">✓</span>}
          </button>
          
          <button
            onClick={() => handleSelect('zh')}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border ${
              lang === 'zh' 
                ? 'bg-blue-600/20 border-blue-500 text-blue-400' 
                : 'bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600'
            }`}
          >
            <span className="flex items-center gap-3">
              <span className="text-xl">🇨🇳</span>
              <span>{tr('chinese')}</span>
            </span>
            {lang === 'zh' && <span className="text-blue-400">✓</span>}
          </button>
        </div>

        {/* Admin: Set Default Language */}
        {isAdmin && (
          <div className="mt-6 pt-4 border-t border-gray-700">
            <p className="text-sm text-gray-400 mb-3">{tr('defaultLanguage')}</p>
            <div className="flex gap-2">
              <button
                onClick={() => handleSetDefault('en')}
                disabled={saving}
                className="flex-1 px-3 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-lg text-sm text-white"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : '🇬🇧 Set English'}
              </button>
              <button
                onClick={() => handleSetDefault('zh')}
                disabled={saving}
                className="flex-1 px-3 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-lg text-sm text-white"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : '🇨🇳 Set 中文'}
              </button>
            </div>
          </div>
        )}

        <button
          onClick={onClose}
          className="w-full mt-4 bg-gray-700 hover:bg-gray-600 text-white rounded-lg py-2.5"
        >
          {tr('cancel')}
        </button>
      </div>
    </div>
  )
}
