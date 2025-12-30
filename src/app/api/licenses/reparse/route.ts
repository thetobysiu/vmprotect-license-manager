import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { parseLicenseKey } from '@/lib/license-generator'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

async function getSession() {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get('session')
  if (!sessionCookie) return null
  try {
    const session = JSON.parse(sessionCookie.value)
    if (session.exp < Date.now()) return null
    return session
  } catch {
    return null
  }
}

export async function POST() {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized - Admin only' }, { status: 401 })
  }

  // Get all licenses with their products
  const { data: licenses, error: fetchError } = await supabase
    .from('licenses')
    .select('*, products(*)')

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 })
  }

  let updated = 0
  let failed = 0

  for (const license of licenses || []) {
    if (!license.license_key || !license.products) {
      failed++
      continue
    }

    const parsed = parseLicenseKey(license.products, license.license_key)
    
    if (parsed && parsed.hwid) {
      const { error: updateError } = await supabase
        .from('licenses')
        .update({
          customer_name: parsed.customerName || license.customer_name,
          hwid: parsed.hwid,
          expiry_date: parsed.expiryDate || license.expiry_date
        })
        .eq('id', license.id)

      if (updateError) {
        failed++
      } else {
        updated++
      }
    } else {
      failed++
    }
  }

  return NextResponse.json({ 
    success: true, 
    updated, 
    failed,
    message: `Reparsed ${updated} licenses, ${failed} failed`
  })
}
