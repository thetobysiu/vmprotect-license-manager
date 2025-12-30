import { NextRequest, NextResponse } from 'next/server'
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

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized - Admin only' }, { status: 401 })
  }

  const { product_id, seller_id, entries } = await request.json()

  if (!product_id || !seller_id || !entries || !Array.isArray(entries)) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
  }

  // Get full product details for parsing
  const { data: product } = await supabase
    .from('products')
    .select('*')
    .eq('id', product_id)
    .single()

  if (!product) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 })
  }

  // Verify seller exists
  const { data: seller } = await supabase
    .from('users')
    .select('id')
    .eq('id', seller_id)
    .single()

  if (!seller) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  // Parse each license key and extract data
  const licensesToInsert = []
  const parseErrors = []
  
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i] as { license_key: string; created_at?: string; hwid?: string }
    const licenseKey = entry.license_key?.trim()
    
    if (!licenseKey) {
      parseErrors.push(`Row ${i + 1}: Empty license key`)
      continue
    }
    
    // Parse the license key using product's RSA keys
    const parsed = parseLicenseKey(product, licenseKey)
    
    // Use provided HWID or parsed HWID
    const hwid = entry.hwid || parsed?.hwid
    
    if (!hwid) {
      parseErrors.push(`Row ${i + 1}: Failed to parse - invalid key or wrong product`)
      continue
    }
    
    licensesToInsert.push({
      license_key: licenseKey,
      seller_id: seller_id,
      product_id: product_id,
      customer_name: parsed?.customerName || null,
      hwid: hwid,
      created_at: entry.created_at || undefined, // Use XML Date if provided
      expiry_date: parsed?.expiryDate || null, // null = infinite key
      duration_months: 0, // Imported - unknown duration
      credits_used: 0, // Imported - no credits used
      is_active: true
    })
  }
  
  if (licensesToInsert.length === 0) {
    return NextResponse.json({ 
      error: `No valid licenses to import:\n${parseErrors.join('\n')}` 
    }, { status: 400 })
  }

  // Insert licenses one by one to handle duplicates gracefully
  const inserted = []
  const errors = []
  
  for (let i = 0; i < licensesToInsert.length; i++) {
    const license = licensesToInsert[i]
    const { data, error } = await supabase
      .from('licenses')
      .insert(license)
      .select()
      .maybeSingle()
    
    if (error) {
      if (error.code === '23505') {
        // Duplicate key - find existing license to show info
        const { data: existing } = await supabase
          .from('licenses')
          .select('expiry_date, created_at')
          .eq('license_key', license.license_key)
          .maybeSingle()
        
        const expiryInfo = existing?.expiry_date 
          ? ` (expires: ${existing.expiry_date})` 
          : existing?.created_at 
            ? ` (created: ${existing.created_at.split('T')[0]})` 
            : ''
        errors.push(`Row ${i + 1}: Duplicate serial number${expiryInfo}`)
      } else {
        errors.push(`Row ${i + 1}: ${error.message}`)
      }
    } else if (data) {
      inserted.push(data)
    }
  }

  if (errors.length > 0 && inserted.length === 0) {
    return NextResponse.json({ 
      error: `Import failed:\n${errors.join('\n')}` 
    }, { status: 400 })
  }

  const allErrors = [...parseErrors, ...errors]
  
  return NextResponse.json({ 
    success: true, 
    imported: inserted.length,
    licenses: inserted,
    errors: allErrors.length > 0 ? allErrors : undefined,
    message: allErrors.length > 0 
      ? `Imported ${inserted.length}, skipped ${allErrors.length} (parse/duplicate errors)` 
      : undefined
  })
}
