export type UserRole = 'admin' | 'seller'

export interface User {
  id: string
  username: string
  role: UserRole
  name: string
  credit_balance: number
  created_at: string
}

export interface Product {
  id: string
  name: string
  product_code: string
  algorithm: string
  bits: number
  public_exp: string
  private_exp: string
  modulus: string
  created_at: string
}

export type TransactionType = 'add' | 'deduct'

export interface CreditTransaction {
  id: string
  seller_id: string
  amount: number
  transaction_type: TransactionType
  reason: string | null
  admin_id: string | null
  license_id: string | null
  created_at: string
  seller?: User
  admin?: User
  license?: License
}

export interface License {
  id: string
  license_key: string
  seller_id: string
  product_id: string
  customer_name: string
  hwid: string
  created_at: string
  expiry_date: string
  duration_months: number
  credits_used: number
  is_active: boolean
  refunded?: boolean
  hwid_change_count: number
  last_hwid_change_at?: string
  seller?: User
  product?: Product
}

export type RequestType = 'refund' | 'change_hwid'
export type RequestStatus = 'pending' | 'approved' | 'rejected'

export interface ApprovalRequest {
  id: string
  license_id: string
  seller_id: string
  request_type: RequestType
  reason: string
  original_hwid: string | null
  original_license_key: string | null
  new_hwid: string | null
  status: RequestStatus
  created_at: string
  resolved_at: string | null
  resolved_by: string | null
  license?: License
  seller?: User
  resolver?: User
}

export interface GenerateLicenseInput {
  hwid: string
  customer_name: string
  duration_months: number
}

export interface ParsedLicense {
  customer_name: string
  hwid: string
  expiry_date: string
  created_at: string
}
