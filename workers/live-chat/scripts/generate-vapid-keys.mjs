// Prints a new VAPID (RFC 8292) P-256 key pair in the format the Worker's
// push library expects. Uses only Node's built-in Web Crypto.
//
//   node scripts/generate-vapid-keys.mjs
//
// The private key is a secret: paste it straight into `.dev.vars` or
// `wrangler secret put`, and never commit or share it.
const { publicKey, privateKey } = await crypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' },
  true,
  ['sign', 'verify']
)

// Public key: the uncompressed 65-byte point, base64url. Browsers take this
// as `applicationServerKey`.
const rawPublicKey = Buffer.from(await crypto.subtle.exportKey('raw', publicKey))
// Private key: the 32-byte scalar `d`, already base64url in the JWK.
const { d } = await crypto.subtle.exportKey('jwk', privateKey)

console.log(`VAPID_PUBLIC_KEY=${rawPublicKey.toString('base64url')}`)
console.log(`VAPID_PRIVATE_KEY=${d}`)
