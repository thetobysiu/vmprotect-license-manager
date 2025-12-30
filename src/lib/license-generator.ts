import { Product } from './types'

// VMProtect Block IDs
const BLOCK_VERSION = 1
const BLOCK_NAME = 2
const BLOCK_EMAIL = 3
const BLOCK_HWID = 4
const BLOCK_EXP_DATE = 5
const BLOCK_TIME_LIMIT = 6
const BLOCK_PRODUCT_CODE = 7
const BLOCK_USER_DATA = 8
const BLOCK_MAX_BUILD = 9
const BLOCK_CHECKSUM = 255

// Helper to decode base64 in Node.js or browser
function base64Decode(str: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(str, 'base64'))
  }
  return Uint8Array.from(atob(str), c => c.charCodeAt(0))
}

function base64Encode(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64')
  }
  return btoa(String.fromCharCode(...bytes))
}

function sha1(data: Uint8Array): Uint8Array {
  // Simple SHA-1 implementation for browser
  const h0 = 0x67452301
  const h1 = 0xEFCDAB89
  const h2 = 0x98BADCFE
  const h3 = 0x10325476
  const h4 = 0xC3D2E1F0

  const ml = data.length * 8
  const paddedLength = Math.ceil((data.length + 9) / 64) * 64
  const padded = new Uint8Array(paddedLength)
  padded.set(data)
  padded[data.length] = 0x80
  
  const view = new DataView(padded.buffer)
  view.setUint32(paddedLength - 4, ml, false)

  let [a, b, c, d, e] = [h0, h1, h2, h3, h4]
  const w = new Uint32Array(80)

  for (let chunk = 0; chunk < paddedLength; chunk += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(chunk + i * 4, false)
    }
    for (let i = 16; i < 80; i++) {
      w[i] = ((w[i-3] ^ w[i-8] ^ w[i-14] ^ w[i-16]) << 1) | ((w[i-3] ^ w[i-8] ^ w[i-14] ^ w[i-16]) >>> 31)
    }

    let [ta, tb, tc, td, te] = [a, b, c, d, e]

    for (let i = 0; i < 80; i++) {
      let f: number, k: number
      if (i < 20) {
        f = (tb & tc) | (~tb & td)
        k = 0x5A827999
      } else if (i < 40) {
        f = tb ^ tc ^ td
        k = 0x6ED9EBA1
      } else if (i < 60) {
        f = (tb & tc) | (tb & td) | (tc & td)
        k = 0x8F1BBCDC
      } else {
        f = tb ^ tc ^ td
        k = 0xCA62C1D6
      }

      const temp = (((ta << 5) | (ta >>> 27)) + f + te + k + w[i]) >>> 0
      te = td
      td = tc
      tc = ((tb << 30) | (tb >>> 2)) >>> 0
      tb = ta
      ta = temp
    }

    a = (a + ta) >>> 0
    b = (b + tb) >>> 0
    c = (c + tc) >>> 0
    d = (d + td) >>> 0
    e = (e + te) >>> 0
  }

  const result = new Uint8Array(20)
  const resultView = new DataView(result.buffer)
  resultView.setUint32(0, a, false)
  resultView.setUint32(4, b, false)
  resultView.setUint32(8, c, false)
  resultView.setUint32(12, d, false)
  resultView.setUint32(16, e, false)

  return result
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n
  base = base % mod
  while (exp > 0n) {
    if (exp % 2n === 1n) {
      result = (result * base) % mod
    }
    exp = exp / 2n
    base = (base * base) % mod
  }
  return result
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16)
  }
  return bytes
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('')
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let result = 0n
  for (const byte of bytes) {
    result = (result << 8n) | BigInt(byte)
  }
  return result
}

function bigIntToBytes(n: bigint, length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  for (let i = length - 1; i >= 0; i--) {
    bytes[i] = Number(n & 0xFFn)
    n = n >> 8n
  }
  return bytes
}

export function generateLicenseKey(
  product: Product,
  customerName: string,
  hwid: string,
  expiryDate: Date
): string {
  const keySize = product.bits / 8
  
  // Truncate customer name to fit in RSA key (max ~60 chars for 1024-bit key)
  const maxNameLength = Math.min(60, keySize - 50)
  const truncatedName = customerName.slice(0, maxNameLength)
  
  // Build serial data blocks (matching Python vmprotect_keygen_v2.py format exactly)
  const serial: number[] = []
  
  // Version block: BLOCK_VERSION, version_number (no length byte)
  serial.push(BLOCK_VERSION)
  serial.push(1) // version 1
  
  // Customer name block: BLOCK_NAME, length, data
  if (truncatedName) {
    const nameBytes = new TextEncoder().encode(truncatedName)
    serial.push(BLOCK_NAME)
    serial.push(nameBytes.length)
    serial.push(...nameBytes)
  }
  
  // HWID block: BLOCK_HWID, length, data (base64 decode first)
  if (hwid) {
    let hwidBytes: Uint8Array
    try {
      // Fix base64 padding if needed
      let paddedHwid = hwid
      const missing = paddedHwid.length % 4
      if (missing) paddedHwid += '='.repeat(4 - missing)
      hwidBytes = base64Decode(paddedHwid)
    } catch {
      hwidBytes = new TextEncoder().encode(hwid)
    }
    serial.push(BLOCK_HWID)
    serial.push(hwidBytes.length)
    serial.push(...hwidBytes)
  }
  
  // Expiry date block: BLOCK_EXP_DATE, day, month, year_lo, year_hi (no length byte!)
  const year = expiryDate.getFullYear()
  const month = expiryDate.getMonth() + 1
  const day = expiryDate.getDate()
  serial.push(BLOCK_EXP_DATE)
  serial.push(day)
  serial.push(month)
  serial.push(year % 256)  // year_lo
  serial.push(Math.floor(year / 256))  // year_hi
  
  // Product code block: BLOCK_PRODUCT_CODE, [8 bytes] (no length byte!)
  // Product code is stored as base64 in database, decode it
  let productCodeBytes: Uint8Array
  try {
    productCodeBytes = base64Decode(product.product_code)
  } catch {
    // If it's hex, convert
    productCodeBytes = hexToBytes(product.product_code.padStart(16, '0'))
  }
  // Ensure 8 bytes
  const finalProductCode = new Uint8Array(8)
  finalProductCode.set(productCodeBytes.slice(0, 8))
  serial.push(BLOCK_PRODUCT_CODE)
  serial.push(...finalProductCode)
  
  // Checksum block: BLOCK_CHECKSUM, [4 bytes SHA-1 reversed] (no length byte!)
  const dataForHash = new Uint8Array(serial)
  const hash = sha1(dataForHash)
  serial.push(BLOCK_CHECKSUM)
  serial.push(hash[3])  // reversed
  serial.push(hash[2])
  serial.push(hash[1])
  serial.push(hash[0])
  
  const serialData = new Uint8Array(serial)
  
  // PKCS#1 v1.5 padding: 00 02 [random non-zero 8-16 bytes] 00 [serial_data] [random padding to fill]
  const padded = new Uint8Array(keySize)
  padded[0] = 0x00
  padded[1] = 0x02
  
  // Random padding size at front (8-16 non-zero bytes)
  const frontPaddingSize = 8 + Math.floor(Math.random() * 9) // 8 to 16
  for (let i = 0; i < frontPaddingSize; i++) {
    padded[2 + i] = Math.floor(Math.random() * 254) + 1 // 1-255, non-zero
  }
  padded[2 + frontPaddingSize] = 0x00 // separator
  
  // Copy serial data after separator
  padded.set(serialData, 3 + frontPaddingSize)
  
  // Fill rest with random bytes
  const contentEnd = 3 + frontPaddingSize + serialData.length
  for (let i = contentEnd; i < keySize; i++) {
    padded[i] = Math.floor(Math.random() * 256)
  }
  
  // RSA encrypt with private key
  // Private/public exp and modulus are stored as base64 in database
  let privateExpBytes: Uint8Array
  let modulusBytes: Uint8Array
  try {
    privateExpBytes = base64Decode(product.private_exp)
    modulusBytes = base64Decode(product.modulus)
  } catch {
    // If hex format
    privateExpBytes = hexToBytes(product.private_exp)
    modulusBytes = hexToBytes(product.modulus)
  }
  
  const privateExp = bytesToBigInt(privateExpBytes)
  const modulus = bytesToBigInt(modulusBytes)
  const paddedNum = bytesToBigInt(padded)
  const encrypted = modPow(paddedNum, privateExp, modulus)
  const encryptedBytes = bigIntToBytes(encrypted, keySize)
  
  // Base64 encode
  return base64Encode(encryptedBytes)
}

export function parseLicenseKey(
  product: Product,
  licenseKey: string
): { customerName: string; hwid: string; expiryDate: string; startDate: string } | null {
  try {
    const keySize = product.bits / 8
    
    // Base64 decode
    const encryptedBytes = base64Decode(licenseKey)
    
    // RSA decrypt with public key
    let publicExpBytes: Uint8Array
    let modulusBytes: Uint8Array
    try {
      publicExpBytes = base64Decode(product.public_exp)
      modulusBytes = base64Decode(product.modulus)
    } catch {
      publicExpBytes = hexToBytes(product.public_exp)
      modulusBytes = hexToBytes(product.modulus)
    }
    
    const publicExp = bytesToBigInt(publicExpBytes)
    const modulus = bytesToBigInt(modulusBytes)
    const encryptedNum = bytesToBigInt(encryptedBytes)
    const decrypted = modPow(encryptedNum, publicExp, modulus)
    const decryptedBytes = bigIntToBytes(decrypted, keySize)
    
    // Remove PKCS#1 padding: 00 02 [non-zero bytes] 00 [data]
    if (decryptedBytes[0] !== 0x00 || decryptedBytes[1] !== 0x02) {
      console.error('Invalid padding start')
      return null
    }
    
    let dataStart = 2
    while (dataStart < decryptedBytes.length && decryptedBytes[dataStart] !== 0) {
      dataStart++
    }
    dataStart++ // Skip the 0x00 separator
    
    const serialData = decryptedBytes.slice(dataStart)
    
    // Parse blocks (matching Python vmprotect_keygen_v2.py format)
    let customerName = ''
    let hwid = ''
    let expiryDate = ''
    
    let i = 0
    while (i < serialData.length) {
      const blockId = serialData[i]
      i++
      
      if (blockId === BLOCK_VERSION) {
        // Version: 1 byte value, no length
        i++ // skip version byte
      } else if (blockId === BLOCK_NAME) {
        // Name: length byte + data
        const len = serialData[i]
        i++
        customerName = new TextDecoder().decode(serialData.slice(i, i + len))
        i += len
      } else if (blockId === BLOCK_EMAIL) {
        // Email: length byte + data
        const len = serialData[i]
        i++
        i += len // skip email
      } else if (blockId === BLOCK_HWID) {
        // HWID: length byte + data
        const len = serialData[i]
        i++
        hwid = base64Encode(serialData.slice(i, i + len))
        i += len
      } else if (blockId === BLOCK_EXP_DATE) {
        // Expiry: day, month, year_lo, year_hi (4 bytes, no length)
        const day = serialData[i]
        const month = serialData[i + 1]
        const yearLo = serialData[i + 2]
        const yearHi = serialData[i + 3]
        const year = yearLo + yearHi * 256
        expiryDate = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`
        i += 4
      } else if (blockId === BLOCK_TIME_LIMIT) {
        // Time limit: 1 byte, no length
        i++
      } else if (blockId === BLOCK_PRODUCT_CODE) {
        // Product code: 8 bytes, no length
        i += 8
      } else if (blockId === BLOCK_USER_DATA) {
        // User data: length byte + data
        const len = serialData[i]
        i++
        i += len
      } else if (blockId === BLOCK_MAX_BUILD) {
        // Max build: 4 bytes, no length
        i += 4
      } else if (blockId === BLOCK_CHECKSUM) {
        // Checksum: 4 bytes, no length - end of data
        break
      } else {
        // Unknown block, stop parsing
        break
      }
    }
    
    // Calculate start date (30 days before expiry as estimate)
    let startDate = ''
    if (expiryDate) {
      const expDateObj = new Date(expiryDate)
      const startDateObj = new Date(expDateObj)
      startDateObj.setDate(startDateObj.getDate() - 30)
      startDate = startDateObj.toISOString().split('T')[0]
    }
    
    return { customerName, hwid, expiryDate, startDate }
  } catch (e) {
    console.error('Failed to parse license key:', e)
    return null
  }
}

export function validateLicenseData(
  product: Product,
  licenseKey: string,
  expectedHwid: string,
  expectedCustomerName: string
): boolean {
  const parsed = parseLicenseKey(product, licenseKey)
  if (!parsed) return false
  
  return parsed.hwid === expectedHwid && parsed.customerName === expectedCustomerName
}
