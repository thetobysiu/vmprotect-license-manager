import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET() {
  try {
    const cookieStore = await cookies()
    const sessionCookie = cookieStore.get('session')
    
    if (!sessionCookie) {
      return NextResponse.json({ user: null })
    }

    const session = JSON.parse(sessionCookie.value)
    
    if (session.exp < Date.now()) {
      return NextResponse.json({ user: null })
    }

    // Get fresh user data
    const { data: user } = await supabase
      .from('users')
      .select('id, username, role, name, credit_balance')
      .eq('id', session.userId)
      .single()

    if (!user) {
      return NextResponse.json({ user: null })
    }

    return NextResponse.json({ user })
  } catch {
    return NextResponse.json({ user: null })
  }
}
