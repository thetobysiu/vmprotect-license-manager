import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { generateLicenseKey } from '@/lib/license-generator'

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

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { license_id, duration_months } = await request.json()

    if (!license_id || !duration_months) {
      return NextResponse.json({ error: 'Missing license_id or duration_months' }, { status: 400 })
    }

    // Get user profile for credit check
    const { data: profile } = await supabase
      .from('users')
      .select('*')
      .eq('id', session.userId)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Check credits (admin has unlimited)
    if (profile.role !== 'admin' && profile.credit_balance < duration_months) {
      return NextResponse.json({ error: 'Insufficient credits' }, { status: 400 })
    }

    // Get the license
    const { data: license } = await supabase
      .from('licenses')
      .select('*, products(*)')
      .eq('id', license_id)
      .single()

    if (!license) {
      return NextResponse.json({ error: 'License not found' }, { status: 404 })
    }

    // Check ownership (admin can renew any, seller only their own)
    if (profile.role !== 'admin' && license.seller_id !== session.userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Calculate new expiry date
    const product = license.products
    const currentExpiry = license.expiry_date ? new Date(license.expiry_date) : new Date()
    const now = new Date()
    const baseDate = currentExpiry > now ? currentExpiry : now
    
    // Add duration to the base date (< 0.5 = 7 days, otherwise months)
    const expiryDate = new Date(baseDate)
    if (duration_months < 0.5) {
      expiryDate.setDate(expiryDate.getDate() + 7)
    } else {
      expiryDate.setMonth(expiryDate.getMonth() + Math.floor(duration_months))
    }
    
    // Format as YYYY-MM-DD for database
    const newExpiryStr = expiryDate.toISOString().split('T')[0]
    
    const newLicenseKey = generateLicenseKey(
      product,
      license.customer_name || '',
      license.hwid,
      expiryDate
    )

    // Update license
    const { error: updateError } = await supabase
      .from('licenses')
      .update({
        license_key: newLicenseKey,
        expiry_date: newExpiryStr,
        duration_months: (license.duration_months || 0) + duration_months,
        credits_used: (license.credits_used || 0) + duration_months
      })
      .eq('id', license_id)

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    // Deduct credits (if not admin)
    if (profile.role !== 'admin') {
      await supabase
        .from('users')
        .update({ credit_balance: profile.credit_balance - duration_months })
        .eq('id', session.userId)

      await supabase.from('credit_transactions').insert({
        seller_id: session.userId,
        amount: duration_months,
        transaction_type: 'deduct',
        reason: `Renewed license for ${license.customer_name || license.hwid?.substring(0, 16)}`,
        license_id: license_id
      })
    }

    // Return updated license info
    const { data: updatedLicense } = await supabase
      .from('licenses')
      .select('*')
      .eq('id', license_id)
      .single()

    return NextResponse.json({ 
      success: true, 
      new_license_key: newLicenseKey,
      license: updatedLicense
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
