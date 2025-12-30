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
    .from('licenses')
    .select('*')
    .order('created_at', { ascending: false })

  if (session.role !== 'admin') {
    // Non-admin users don't see refunded licenses
    query = query.eq('seller_id', session.userId).or('refunded.is.null,refunded.eq.false')
  }

  const { data: licenses, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ licenses })
}

// DELETE - Bulk delete licenses (admin only)
export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized - Admin only' }, { status: 401 })
  }

  const { license_ids, clear_all } = await request.json()

  if (clear_all) {
    // Clear all licenses
    const { error } = await supabase.from('licenses').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ success: true, message: 'All licenses cleared' })
  }

  if (!license_ids || !Array.isArray(license_ids) || license_ids.length === 0) {
    return NextResponse.json({ error: 'No license IDs provided' }, { status: 400 })
  }

  const { error } = await supabase.from('licenses').delete().in('id', license_ids)
  
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, deleted: license_ids.length })
}
