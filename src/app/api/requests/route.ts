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

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let query = supabase
    .from('approval_requests')
    .select('*')
    .order('created_at', { ascending: false })

  if (session.role !== 'admin') {
    query = query.eq('seller_id', session.userId)
  }

  const { data: requests, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ requests })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { license_id, request_type, reason, new_hwid } = await request.json()

  const { data, error } = await supabase
    .from('approval_requests')
    .insert({
      license_id,
      seller_id: session.userId,
      request_type,
      reason,
      new_hwid: request_type === 'change_hwid' ? new_hwid : null,
      status: 'pending'
    })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ request: data })
}

export async function PATCH(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { request_id, status, new_hwid } = await request.json()

  // Get the request details (use maybeSingle to handle missing joins gracefully)
  const { data: req, error: reqError } = await supabase
    .from('approval_requests')
    .select('*')
    .eq('id', request_id)
    .maybeSingle()

  if (reqError || !req) {
    return NextResponse.json({ error: 'Request not found' }, { status: 404 })
  }

  // Get license separately (may be null if already deleted)
  const { data: license } = req.license_id ? await supabase
    .from('licenses')
    .select('*, products(*)')
    .eq('id', req.license_id)
    .maybeSingle() : { data: null }

  let newLicenseKey = null

  // Handle approval logic
  if (status === 'approved' && license) {
    const product = license.products

    if (req.request_type === 'refund') {
      // Refund: refund credits to seller, mark license as refunded (not deleted)
      const creditsToRefund = license.credits_used || 1

      // Refund credits to seller
      const { data: seller } = await supabase
        .from('users')
        .select('credit_balance')
        .eq('id', req.seller_id)
        .maybeSingle()

      if (seller) {
        await supabase
          .from('users')
          .update({ credit_balance: seller.credit_balance + creditsToRefund })
          .eq('id', req.seller_id)

        // Record refund transaction
        await supabase.from('credit_transactions').insert({
          seller_id: req.seller_id,
          amount: creditsToRefund,
          transaction_type: 'add',
          reason: `Refund for license (${license.customer_name || 'N/A'})`,
          admin_id: session.userId,
          license_id: req.license_id
        })
      }

      // Mark license as refunded instead of deleting
      await supabase
        .from('licenses')
        .update({ is_active: false, refunded: true })
        .eq('id', req.license_id)
    } else if (req.request_type === 'change_hwid') {
      // HWID Change: regenerate key with new HWID, same expiry
      const finalHwid = new_hwid || req.new_hwid

      if (!finalHwid || !product) {
        return NextResponse.json({ error: 'New HWID and product required' }, { status: 400 })
      }

      // Generate new license key with same expiry date
      newLicenseKey = generateLicenseKey(
        product,
        license.customer_name || '',
        finalHwid,
        new Date(license.expiry_date)
      )

      // Update license with new HWID and key
      await supabase
        .from('licenses')
        .update({
          hwid: finalHwid,
          license_key: newLicenseKey
        })
        .eq('id', req.license_id)
    }
  }

  // Update request status FIRST
  const { data, error } = await supabase
    .from('approval_requests')
    .update({
      status,
      new_hwid: new_hwid || req.new_hwid,
      resolved_at: new Date().toISOString(),
      resolved_by: session.userId
    })
    .eq('id', request_id)
    .select()
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ request: data, new_license_key: newLicenseKey })
}

export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Check for clear_resolved query param (admin only)
  const url = new URL(request.url)
  const clearResolved = url.searchParams.get('clear_resolved') === 'true'

  if (clearResolved) {
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { error } = await supabase
      .from('approval_requests')
      .delete()
      .neq('status', 'pending')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  }

  const { request_id } = await request.json()

  // Get request to verify ownership
  const { data: req } = await supabase
    .from('approval_requests')
    .select('seller_id, status')
    .eq('id', request_id)
    .single()

  if (!req) {
    return NextResponse.json({ error: 'Request not found' }, { status: 404 })
  }

  // Only allow canceling own pending requests (or admin can cancel any)
  if (session.role !== 'admin' && req.seller_id !== session.userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (req.status !== 'pending') {
    return NextResponse.json({ error: 'Can only cancel pending requests' }, { status: 400 })
  }

  const { error } = await supabase
    .from('approval_requests')
    .delete()
    .eq('id', request_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
