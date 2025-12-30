import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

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
    .from('credit_transactions')
    .select('*')
    .order('created_at', { ascending: false })

  if (session.role !== 'admin') {
    query = query.eq('seller_id', session.userId)
  }

  const { data: transactions, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ transactions })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { seller_id, amount, transaction_type, reason, update_balance } = await request.json()

  // If update_balance is true, atomically update user balance on server
  if (update_balance) {
    // Get current balance from database (not from stale frontend state)
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('credit_balance')
      .eq('id', seller_id)
      .single()

    if (userError || !user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const currentBalance = user.credit_balance || 0
    const newBalance = transaction_type === 'add'
      ? currentBalance + amount
      : Math.max(0, currentBalance - amount)

    // Update user balance
    const { error: updateError } = await supabase
      .from('users')
      .update({ credit_balance: newBalance })
      .eq('id', seller_id)

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }
  }

  // Record transaction
  const { data, error } = await supabase
    .from('credit_transactions')
    .insert({
      seller_id,
      amount,
      transaction_type,
      reason,
      admin_id: session.userId
    })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ transaction: data })
}

// DELETE - Clear all or specific credit history (admin only)
export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized - Admin only' }, { status: 401 })
  }

  // Check if specific IDs provided
  let ids: string[] | null = null
  try {
    const body = await request.json()
    ids = body.ids
  } catch {
    // No body means clear all
  }

  if (ids && Array.isArray(ids) && ids.length > 0) {
    // Delete specific transactions
    const { error } = await supabase
      .from('credit_transactions')
      .delete()
      .in('id', ids)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, deleted: ids.length })
  }

  // Clear all
  const { error } = await supabase
    .from('credit_transactions')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, message: 'Credit history cleared' })
}
