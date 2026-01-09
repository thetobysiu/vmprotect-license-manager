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

    const { data: profile } = await supabase
      .from('users')
      .select('*')
      .eq('id', session.userId)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 })
    }

    const body = await request.json()
    const { entries, product_id } = body

    if (!entries || !Array.isArray(entries) || entries.length === 0) {
      return NextResponse.json({ error: 'No entries provided' }, { status: 400 })
    }

    const { data: product } = await supabase
      .from('products')
      .select('*')
      .eq('id', product_id)
      .single()

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }

    // Verify seller has access to this product (admin has access to all)
    if (profile.role !== 'admin') {
      const { data: assignment } = await supabase
        .from('seller_products')
        .select('id')
        .eq('seller_id', session.userId)
        .eq('product_id', product_id)
        .single()

      if (!assignment) {
        return NextResponse.json({ error: 'Product not assigned to you' }, { status: 403 })
      }
    }

    const totalCredits = entries.reduce((sum: number, e: any) => sum + (e.duration_months || 1), 0)

    if (profile.role !== 'admin' && profile.credit_balance < totalCredits) {
      return NextResponse.json({ 
        error: `Insufficient credits. Need ${totalCredits}, have ${profile.credit_balance}` 
      }, { status: 400 })
    }

    const generatedLicenses = []
    const now = new Date()

    for (const entry of entries) {
      const { hwid, customer_name, duration_months = 1 } = entry

      const expiryDate = new Date(now)
      // 0.3 = 7 days, otherwise months (use tolerance for float comparison)
      if (duration_months < 0.5) {
        expiryDate.setDate(expiryDate.getDate() + 7)
      } else {
        expiryDate.setMonth(expiryDate.getMonth() + Math.floor(duration_months))
      }

      const licenseKey = generateLicenseKey(
        product,
        customer_name || '',
        hwid,
        expiryDate
      )

      const { data: license, error: insertError } = await supabase
        .from('licenses')
        .insert({
          license_key: licenseKey,
          seller_id: session.userId,
          product_id: product.id,
          customer_name: customer_name || '',
          hwid: hwid,
          expiry_date: expiryDate.toISOString().split('T')[0],
          duration_months: duration_months,
          credits_used: duration_months,
          is_active: true
        })
        .select()
        .single()

      if (insertError) {
        console.error('Error inserting license:', insertError)
        continue
      }

      generatedLicenses.push(license)
    }

    if (profile.role !== 'admin' && generatedLicenses.length > 0) {
      await supabase
        .from('users')
        .update({ credit_balance: profile.credit_balance - totalCredits })
        .eq('id', session.userId)

      // Create individual transactions for each license so they can be linked in Credit History
      const transactions = generatedLicenses.map(lic => ({
        seller_id: session.userId,
        amount: lic.credits_used || lic.duration_months || 1,
        transaction_type: 'deduct',
        reason: `Generated license for ${lic.customer_name || 'N/A'}`,
        license_id: lic.id
      }))
      
      await supabase.from('credit_transactions').insert(transactions)
    }

    return NextResponse.json({
      success: true,
      licenses: generatedLicenses,
      credits_used: totalCredits
    })

  } catch (error: any) {
    console.error('License generation error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
