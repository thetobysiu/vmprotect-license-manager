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

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let products: any[] = []

  if (session.role === 'admin') {
    // Admin sees all products with full details (for management)
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    products = data || []
  } else {
    // Sellers only see assigned products, WITHOUT sensitive keys
    const { data: assignments } = await supabase
      .from('seller_products')
      .select('product_id, products(id, name, bits, created_at)')
      .eq('seller_id', session.userId)

    products = (assignments || []).map((a: any) => a.products).filter(Boolean)
  }

  // For non-admin, strip sensitive data
  if (session.role !== 'admin') {
    products = products.map(p => ({
      id: p.id,
      name: p.name,
      bits: p.bits,
      created_at: p.created_at
    }))
  }

  return NextResponse.json({ products })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { name, product_code, bits, public_exp, private_exp, modulus } = body

  const { data, error } = await supabase
    .from('products')
    .insert({
      name,
      product_code,
      algorithm: 'RSA',
      bits: bits || 1024,
      public_exp,
      private_exp,
      modulus
    })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ product: data })
}

export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { product_id } = await request.json()

  // Check if product has licenses
  const { data: licenses } = await supabase
    .from('licenses')
    .select('id')
    .eq('product_id', product_id)
    .limit(1)

  if (licenses && licenses.length > 0) {
    return NextResponse.json({ error: 'Cannot delete product with existing licenses' }, { status: 400 })
  }

  // Delete seller assignments first
  await supabase
    .from('seller_products')
    .delete()
    .eq('product_id', product_id)

  // Delete product
  const { error } = await supabase
    .from('products')
    .delete()
    .eq('id', product_id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
