import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import crypto from 'crypto'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex')
}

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
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: users, error } = await supabase
    .from('users')
    .select('id, username, role, name, credit_balance, created_at')
    .order('created_at', { ascending: false })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ users })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { username, name, password } = await request.json()

  if (!username || !password) {
    return NextResponse.json({ error: 'Username and password required' }, { status: 400 })
  }

  const { data: existing } = await supabase
    .from('users')
    .select('id')
    .eq('username', username)
    .single()

  if (existing) {
    return NextResponse.json({ error: 'Username already exists' }, { status: 400 })
  }

  const { data: user, error } = await supabase
    .from('users')
    .insert({
      username,
      password_hash: hashPassword(password),
      role: 'seller',
      name: name || username,
      credit_balance: 0
    })
    .select('id, username, role, name, credit_balance')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ user })
}

export async function PATCH(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { userId, credit_balance, newPassword, currentPassword } = await request.json()

  if (session.role !== 'admin' && userId !== session.userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const updates: any = {}
  
  if (credit_balance !== undefined && session.role === 'admin') {
    updates.credit_balance = credit_balance
  }
  
  // Password change requires current password verification
  if (newPassword) {
    if (!currentPassword) {
      return NextResponse.json({ error: 'Current password required' }, { status: 400 })
    }
    
    // Verify current password
    const { data: currentUser } = await supabase
      .from('users')
      .select('password_hash')
      .eq('id', userId)
      .single()
    
    if (!currentUser || currentUser.password_hash !== hashPassword(currentPassword)) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 })
    }
    
    updates.password_hash = hashPassword(newPassword)
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No updates' }, { status: 400 })
  }

  const { data: user, error } = await supabase
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select('id, username, role, name, credit_balance')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ user })
}

export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { user_id } = await request.json()

  if (!user_id) {
    return NextResponse.json({ error: 'User ID required' }, { status: 400 })
  }

  // Prevent deleting yourself
  if (user_id === session.userId) {
    return NextResponse.json({ error: 'Cannot delete yourself' }, { status: 400 })
  }

  const { error } = await supabase
    .from('users')
    .delete()
    .eq('id', user_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
