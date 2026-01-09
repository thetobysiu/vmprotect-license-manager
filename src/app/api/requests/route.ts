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

  // Select all columns except original_license_key for sellers
  const selectColumns = session.role === 'admin' 
    ? '*' 
    : 'id, license_id, seller_id, request_type, reason, original_hwid, new_hwid, status, created_at, resolved_at, resolved_by'

  let query = supabase
    .from('approval_requests')
    .select(selectColumns)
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

  const { license_id, request_type, reason, new_hwid, pay_for_change } = await request.json()

  // Get license to store original HWID
  const { data: license } = await supabase
    .from('licenses')
    .select('*, products(*)')
    .eq('id', license_id)
    .single()

  const originalHwid = license?.hwid || null
  const originalLicenseKey = license?.license_key || null

  // For HWID change, check if free or paid auto-approval
  if (request_type === 'change_hwid' && new_hwid && license) {
    const product = license.products
    
    // Check monthly free change availability
    const lastChange = license.last_hwid_change_at ? new Date(license.last_hwid_change_at) : null
    const now = new Date()
    let hasFreeChange = false
    if (!lastChange) {
      hasFreeChange = true
    } else {
      const nextFree = new Date(lastChange)
      nextFree.setMonth(nextFree.getMonth() + 1)
      hasFreeChange = now >= nextFree
    }

    // Auto-approve if free change available OR paid change requested
    if ((hasFreeChange || pay_for_change) && product) {
      let creditsDeducted = 0

      // Handle paid change
      if (!hasFreeChange && pay_for_change) {
        // Get hwid_change_cost_percent from settings (default 30%)
        const { data: settingsData } = await supabase
          .from('settings')
          .select('value')
          .eq('key', 'hwid_change_cost_percent')
          .single()
        
        const costPercent = parseFloat(settingsData?.value || '30') / 100
        creditsDeducted = Math.round((license.credits_used || 1) * costPercent * 100) / 100

        // Get user profile for credit check
        const { data: profile } = await supabase
          .from('users')
          .select('*')
          .eq('id', session.userId)
          .single()

        if (profile?.role !== 'admin') {
          if ((profile?.credit_balance || 0) < creditsDeducted) {
            return NextResponse.json({ error: 'Insufficient credits' }, { status: 400 })
          }

          // Deduct credits
          await supabase
            .from('users')
            .update({ credit_balance: (profile?.credit_balance || 0) - creditsDeducted })
            .eq('id', session.userId)

          // Create credit transaction
          await supabase.from('credit_transactions').insert({
            seller_id: session.userId,
            amount: creditsDeducted,
            transaction_type: 'deduct',
            reason: `Paid HWID change for ${license.customer_name || 'N/A'}`,
            license_id: license_id
          })
        }
      }

      // Generate new license key with new HWID
      const newLicenseKey = generateLicenseKey(
        product,
        license.customer_name || '',
        new_hwid,
        new Date(license.expiry_date)
      )

      // Update license with new HWID, key, increment change count
      // Only update last_hwid_change_at for FREE changes (not paid ones)
      const updateData: Record<string, any> = {
        hwid: new_hwid,
        license_key: newLicenseKey,
        hwid_change_count: (license.hwid_change_count || 0) + 1
      }
      if (hasFreeChange) {
        updateData.last_hwid_change_at = now.toISOString()
      }
      
      await supabase
        .from('licenses')
        .update(updateData)
        .eq('id', license_id)

      // Create request record as auto-approved with original HWID and license key
      const approvalReason = hasFreeChange 
        ? (reason || 'Monthly free HWID change')
        : (reason || `Paid HWID change (${creditsDeducted} credits)`)
      
      const { data, error } = await supabase
        .from('approval_requests')
        .insert({
          license_id,
          seller_id: session.userId,
          request_type,
          reason: approvalReason,
          original_hwid: originalHwid,
          original_license_key: originalLicenseKey,
          new_hwid,
          status: 'approved',
          resolved_at: now.toISOString(),
          resolved_by: session.userId
        })
        .select()
        .single()

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      return NextResponse.json({ 
        request: data, 
        new_license_key: newLicenseKey,
        auto_approved: true,
        credits_deducted: creditsDeducted
      })
    }
  }

  // Normal flow - create pending request with original HWID and license key
  const { data, error } = await supabase
    .from('approval_requests')
    .insert({
      license_id,
      seller_id: session.userId,
      request_type,
      reason,
      original_hwid: request_type === 'change_hwid' ? originalHwid : null,
      original_license_key: request_type === 'change_hwid' ? originalLicenseKey : null,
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

  const { request_id, status, new_hwid, charge_credits, update_free_change_date } = await request.json()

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

      // Handle credit charge if specified by admin
      if (charge_credits && charge_credits > 0) {
        const { data: seller } = await supabase
          .from('users')
          .select('credit_balance, role')
          .eq('id', req.seller_id)
          .maybeSingle()

        if (seller && seller.role !== 'admin') {
          // Deduct credits from seller
          await supabase
            .from('users')
            .update({ credit_balance: (seller.credit_balance || 0) - charge_credits })
            .eq('id', req.seller_id)

          // Record transaction
          await supabase.from('credit_transactions').insert({
            seller_id: req.seller_id,
            amount: charge_credits,
            transaction_type: 'deduct',
            reason: `Admin-approved HWID change (${license.customer_name || 'N/A'})`,
            admin_id: session.userId,
            license_id: req.license_id
          })
        }
      }

      // Generate new license key with same expiry date
      newLicenseKey = generateLicenseKey(
        product,
        license.customer_name || '',
        finalHwid,
        new Date(license.expiry_date)
      )

      // Update license with new HWID, key, increment change count
      // Only update last_hwid_change_at if admin chooses to (for free changes)
      const licenseUpdateData: Record<string, any> = {
        hwid: finalHwid,
        license_key: newLicenseKey,
        hwid_change_count: (license.hwid_change_count || 0) + 1
      }
      if (update_free_change_date) {
        licenseUpdateData.last_hwid_change_at = new Date().toISOString()
      }
      
      await supabase
        .from('licenses')
        .update(licenseUpdateData)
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
