const SIGNAL_DB_NAME = 'pubsub-signal-dm-db'
const SIGNAL_DB_VERSION = 2
const SIGNAL_MESSAGE_CACHE_DB_NAME = 'pubsub-signal-dm-message-cache-db'
const SIGNAL_MESSAGE_VAULT_DB_NAME = 'pubsub-signal-dm-message-vault-db'
const SIGNAL_MESSAGE_VAULT_DB_VERSION = 1
const DEFAULT_DEVICE_ID = 1
const PREKEY_BATCH_SIZE = 20
const MESSAGE_VAULT_KDF_ITERATIONS = 310000
const MESSAGE_VAULT_VERIFIER = 'pubsub-signal-dm-vault:v1'

let signalWasmModulePromise
let signalDbPromise
let signalMessageVaultDbPromise

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

const bytesToBase64 = (bytes = new Uint8Array()) => {
  const normalizedBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let binary = ''

  for (let index = 0; index < normalizedBytes.length; index += 0x8000) {
    const chunk = normalizedBytes.subarray(index, index + 0x8000)
    binary += String.fromCharCode(...chunk)
  }

  return btoa(binary)
}

const base64ToBytes = (value = '') => {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  return bytes
}

const requestToPromise = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

const transactionToPromise = (transaction) => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve()
  transaction.onerror = () => reject(transaction.error)
  transaction.onabort = () => reject(transaction.error)
})

const createStore = (db, name, options) => {
  if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options)
}

const openSignalDb = () => {
  if (signalDbPromise) return signalDbPromise

  signalDbPromise = new Promise((resolve, reject) => {
    if (!window?.indexedDB) {
      reject(new Error('IndexedDB is required for encrypted DMs.'))
      return
    }

    const request = indexedDB.open(SIGNAL_DB_NAME, SIGNAL_DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      createStore(db, 'identity', { keyPath: 'uuid' })
      createStore(db, 'prekeys', { keyPath: ['uuid', 'id'] })
      createStore(db, 'signed_prekeys', { keyPath: ['uuid', 'id'] })
      createStore(db, 'kyber_prekeys', { keyPath: ['uuid', 'id'] })
      createStore(db, 'sessions', { keyPath: ['localUuid', 'remoteUuid', 'remoteDeviceId'] })
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

  return signalDbPromise
}

const openSignalMessageVaultDb = () => {
  if (signalMessageVaultDbPromise) return signalMessageVaultDbPromise

  signalMessageVaultDbPromise = new Promise((resolve, reject) => {
    if (!window?.indexedDB) {
      reject(new Error('IndexedDB is required for encrypted DMs.'))
      return
    }

    const request = indexedDB.open(SIGNAL_MESSAGE_VAULT_DB_NAME, SIGNAL_MESSAGE_VAULT_DB_VERSION)

    request.onupgradeneeded = () => {
      createStore(request.result, 'vault_metadata', { keyPath: 'userId' })
      createStore(request.result, 'message_cache', { keyPath: ['userId', 'cacheKey'] })
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

  return signalMessageVaultDbPromise
}

const getStoreValue = async (storeName, key) => {
  const db = await openSignalDb()
  const transaction = db.transaction(storeName, 'readonly')
  return requestToPromise(transaction.objectStore(storeName).get(key))
}

const getStoreValues = async (storeName) => {
  const db = await openSignalDb()
  const transaction = db.transaction(storeName, 'readonly')
  return requestToPromise(transaction.objectStore(storeName).getAll())
}

const putStoreValue = async (storeName, value) => {
  const db = await openSignalDb()
  const transaction = db.transaction(storeName, 'readwrite')
  transaction.objectStore(storeName).put(value)
  await transactionToPromise(transaction)
}

const getVaultStoreValue = async (storeName, key) => {
  const db = await openSignalMessageVaultDb()
  const transaction = db.transaction(storeName, 'readonly')
  return requestToPromise(transaction.objectStore(storeName).get(key))
}

const putVaultStoreValue = async (storeName, value) => {
  const db = await openSignalMessageVaultDb()
  const transaction = db.transaction(storeName, 'readwrite')
  transaction.objectStore(storeName).put(value)
  await transactionToPromise(transaction)
}

const deleteDatabase = (dbName) => new Promise((resolve) => {
  if (!window?.indexedDB) {
    resolve(false)
    return
  }

  const request = indexedDB.deleteDatabase(dbName)
  request.onsuccess = () => resolve(true)
  request.onerror = () => resolve(false)
  request.onblocked = () => resolve(false)
})

const loadWasmModule = async () => {
  if (signalWasmModulePromise) return signalWasmModulePromise

  signalWasmModulePromise = import('../vendor/signal-wasm/pkg/signal_wasm.js')
    .then(async moduleRef => {
      if (typeof moduleRef.default === 'function') await moduleRef.default()
      return moduleRef
    })

  return signalWasmModulePromise
}

const getCrypto = () => {
  const cryptoRef = globalThis.crypto
  if (!cryptoRef?.subtle) throw new Error('WebCrypto is required for encrypted DM history.')
  return cryptoRef
}

const randomBytes = (length) => {
  const bytes = new Uint8Array(length)
  getCrypto().getRandomValues(bytes)
  return bytes
}

const importPassphraseKey = (passphrase) =>
  getCrypto().subtle.importKey(
    'raw',
    textEncoder.encode(String(passphrase || '')),
    'PBKDF2',
    false,
    ['deriveKey']
  )

const deriveVaultKey = async ({ passphrase, salt, iterations = MESSAGE_VAULT_KDF_ITERATIONS }) => {
  const passphraseKey = await importPassphraseKey(passphrase)
  return getCrypto().subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256'
    },
    passphraseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

const encryptVaultText = async (key, text) => {
  const iv = randomBytes(12)
  const ciphertext = await getCrypto().subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    textEncoder.encode(String(text || ''))
  )

  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext))
  }
}

const decryptVaultText = async (key, encryptedRef) => {
  const plaintext = await getCrypto().subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(encryptedRef?.iv || '') },
    key,
    base64ToBytes(encryptedRef?.ciphertext || '')
  )

  return textDecoder.decode(plaintext)
}

const normalizeStoredRows = (rows = [], uuid) => rows.filter(row => row?.uuid === uuid)

const getLatestById = (rows = []) => [...rows].sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0))[0]

const mapPreKeyForBundle = preKey => preKey && ({
  id: preKey.id,
  publicKey: bytesToBase64(preKey.publicKey)
})

const mapSignedPreKeyForBundle = signedPreKey => signedPreKey && ({
  id: signedPreKey.id,
  publicKey: bytesToBase64(signedPreKey.publicKey),
  signature: bytesToBase64(signedPreKey.signature),
  timestamp: signedPreKey.timestamp
})

const mapKyberPreKeyForBundle = kyberPreKey => kyberPreKey && ({
  id: kyberPreKey.id,
  publicKey: bytesToBase64(kyberPreKey.publicKey),
  signature: bytesToBase64(kyberPreKey.signature),
  timestamp: kyberPreKey.timestamp
})

export const isEncryptedDmMessage = message => Boolean(message?.contents?.encrypted?.ciphertext)

export class PubSubSignalDmClient {
  constructor ({ SignalClient, userId, deviceId = DEFAULT_DEVICE_ID }) {
    this.SignalClient = SignalClient
    this.userId = String(userId)
    this.deviceId = Number(deviceId || DEFAULT_DEVICE_ID)
    this.client = undefined
    this.operationQueue = Promise.resolve()
    this.messageVaultKey = undefined
    this.messageVaultMetadata = undefined
  }

  runSignalOperation (operation) {
    const nextOperation = this.operationQueue.then(operation, operation)
    this.operationQueue = nextOperation.catch(() => {})
    return nextOperation
  }

  async initialize () {
    const storedIdentity = await getStoreValue('identity', this.userId)

    this.client = storedIdentity
      ? this.SignalClient.restore(
        storedIdentity.identityPublic,
        storedIdentity.identityPrivate,
        storedIdentity.registrationId,
        storedIdentity.uuid,
        storedIdentity.deviceId,
        storedIdentity.nextPreKeyId,
        storedIdentity.nextSignedPreKeyId,
        storedIdentity.nextKyberPreKeyId
      )
      : new this.SignalClient(this.userId, this.deviceId)

    await this.restoreLocalStores()
    await this.ensureLocalKeyMaterial()
    await this.persistIdentity()
    await this.loadMessageVaultMetadata()
    await this.purgePlaintextMessageCache()

    return this
  }

  assertReady () {
    if (!this.client) throw new Error('Signal DM client is not initialized.')
  }

  async persistIdentity () {
    this.assertReady()
    const keyPair = this.client.get_identity_key_pair()

    await putStoreValue('identity', {
      uuid: this.client.get_local_uuid(),
      deviceId: this.client.get_local_device_id(),
      registrationId: this.client.get_registration_id(),
      identityPublic: this.client.get_identity_public_key(),
      identityPrivate: keyPair.private_key,
      nextPreKeyId: this.client.get_next_pre_key_id(),
      nextSignedPreKeyId: this.client.get_next_signed_pre_key_id(),
      nextKyberPreKeyId: this.client.get_next_kyber_pre_key_id()
    })
  }

  async restoreLocalStores () {
    this.assertReady()
    const [preKeys, signedPreKeys, kyberPreKeys, sessions] = await Promise.all([
      this.loadPreKeys(),
      this.loadSignedPreKeys(),
      this.loadKyberPreKeys(),
      this.loadSessions()
    ])

    for (const preKey of preKeys) {
      if (preKey?.record) await this.client.import_pre_key(preKey.id, preKey.record)
    }

    for (const signedPreKey of signedPreKeys) {
      if (signedPreKey?.record) await this.client.import_signed_pre_key(signedPreKey.id, signedPreKey.record)
    }

    for (const kyberPreKey of kyberPreKeys) {
      if (kyberPreKey?.record) await this.client.import_kyber_pre_key(kyberPreKey.id, kyberPreKey.record)
    }

    for (const session of sessions) {
      if (session?.record) await this.client.import_session(session.remoteUuid, session.remoteDeviceId, session.record)
    }
  }

  async ensureLocalKeyMaterial () {
    this.assertReady()
    const [preKeys, signedPreKeys, kyberPreKeys] = await Promise.all([
      this.loadPreKeys(),
      this.loadSignedPreKeys(),
      this.loadKyberPreKeys()
    ])

    if (preKeys.length < 5) await this.generatePreKeys(PREKEY_BATCH_SIZE)
    if (!signedPreKeys.length) await this.generateSignedPreKey()
    if (!kyberPreKeys.length) await this.generateKyberPreKey()
  }

  async generatePreKeys (count = PREKEY_BATCH_SIZE) {
    this.assertReady()
    const preKeys = Array.from(this.client.generate_pre_keys(count))

    await Promise.all(preKeys.map(preKey => putStoreValue('prekeys', {
      uuid: this.userId,
      id: preKey.id,
      publicKey: preKey.public_key,
      record: preKey.record
    })))
    await this.persistIdentity()

    return preKeys
  }

  async generateSignedPreKey () {
    this.assertReady()
    const signedPreKey = this.client.generate_signed_pre_key()

    await putStoreValue('signed_prekeys', {
      uuid: this.userId,
      id: signedPreKey.id,
      publicKey: signedPreKey.public_key,
      signature: signedPreKey.signature,
      timestamp: Number(signedPreKey.timestamp),
      record: signedPreKey.record
    })
    await this.persistIdentity()

    return signedPreKey
  }

  async generateKyberPreKey () {
    this.assertReady()
    const kyberPreKey = this.client.generate_kyber_pre_key()

    await putStoreValue('kyber_prekeys', {
      uuid: this.userId,
      id: kyberPreKey.id,
      publicKey: kyberPreKey.public_key,
      signature: kyberPreKey.signature,
      timestamp: Number(kyberPreKey.timestamp),
      record: kyberPreKey.record
    })
    await this.persistIdentity()

    return kyberPreKey
  }

  async loadPreKeys () {
    return normalizeStoredRows(await getStoreValues('prekeys'), this.userId)
  }

  async loadSignedPreKeys () {
    return normalizeStoredRows(await getStoreValues('signed_prekeys'), this.userId)
  }

  async loadKyberPreKeys () {
    return normalizeStoredRows(await getStoreValues('kyber_prekeys'), this.userId)
  }

  async loadSessions () {
    const sessions = await getStoreValues('sessions')
    return sessions.filter(session => session?.localUuid === this.userId)
  }

  async saveSession (remoteUuid, remoteDeviceId) {
    this.assertReady()
    const record = await this.client.export_session(String(remoteUuid), Number(remoteDeviceId || DEFAULT_DEVICE_ID))
    if (!record) return undefined

    const session = {
      localUuid: this.userId,
      remoteUuid: String(remoteUuid),
      remoteDeviceId: Number(remoteDeviceId || DEFAULT_DEVICE_ID),
      record
    }

    await putStoreValue('sessions', session)
    return session
  }

  async purgePlaintextMessageCache () {
    await deleteDatabase(SIGNAL_MESSAGE_CACHE_DB_NAME)
  }

  async loadMessageVaultMetadata () {
    this.messageVaultMetadata = await getVaultStoreValue('vault_metadata', this.userId)
    return this.messageVaultMetadata
  }

  isMessageVaultUnlocked () {
    return Boolean(this.messageVaultKey)
  }

  async getMessageVaultState () {
    const metadata = this.messageVaultMetadata || await this.loadMessageVaultMetadata()

    return {
      exists: Boolean(metadata),
      unlocked: this.isMessageVaultUnlocked()
    }
  }

  async setupMessageVault (passphrase) {
    const normalizedPassphrase = String(passphrase || '')
    if (!/^\d{4}$/.test(normalizedPassphrase)) throw new Error('Your encrypted history PIN must be exactly 4 digits.')

    const salt = randomBytes(16)
    const key = await deriveVaultKey({ passphrase: normalizedPassphrase, salt })
    const verifier = await encryptVaultText(key, MESSAGE_VAULT_VERIFIER)
    const metadata = {
      userId: this.userId,
      version: 1,
      kdf: 'PBKDF2-SHA-256',
      iterations: MESSAGE_VAULT_KDF_ITERATIONS,
      salt: bytesToBase64(salt),
      verifier,
      updatedEpoch: Date.now()
    }

    await putVaultStoreValue('vault_metadata', metadata)
    this.messageVaultMetadata = metadata
    this.messageVaultKey = key

    return this.getMessageVaultState()
  }

  async unlockMessageVault (passphrase) {
    const metadata = this.messageVaultMetadata || await this.loadMessageVaultMetadata()
    if (!metadata) return this.setupMessageVault(passphrase)

    const key = await deriveVaultKey({
      passphrase: String(passphrase || ''),
      salt: base64ToBytes(metadata.salt),
      iterations: Number(metadata.iterations || MESSAGE_VAULT_KDF_ITERATIONS)
    })
    const verifier = await decryptVaultText(key, metadata.verifier)
    if (verifier !== MESSAGE_VAULT_VERIFIER) throw new Error('Encrypted history unlock failed.')

    this.messageVaultKey = key
    this.messageVaultMetadata = metadata

    return this.getMessageVaultState()
  }

  lockMessageVault () {
    this.messageVaultKey = undefined
  }

  async saveEncryptedMessageCache ({ clientMessageId, messageId, text, counterpartyId }) {
    const normalizedText = String(text || '')
    const cacheKeys = [clientMessageId, messageId].filter(Boolean)
    if (!normalizedText || !cacheKeys.length || !this.messageVaultKey) return false

    await Promise.all(cacheKeys.map(async cacheKey => {
      const encrypted = await encryptVaultText(this.messageVaultKey, normalizedText)
      return putVaultStoreValue('message_cache', {
        userId: this.userId,
        cacheKey: String(cacheKey),
        counterpartyId: String(counterpartyId || ''),
        ...encrypted,
        updatedEpoch: Date.now()
      })
    }))

    return true
  }

  async loadEncryptedMessageCache ({ clientMessageId, messageId }) {
    const cacheKeys = [messageId, clientMessageId].filter(Boolean)
    if (!cacheKeys.length || !this.messageVaultKey) return undefined

    for (const cacheKey of cacheKeys) {
      const cached = await getVaultStoreValue('message_cache', [this.userId, String(cacheKey)])
      if (cached?.ciphertext && cached?.iv) return decryptVaultText(this.messageVaultKey, cached)
    }

    return undefined
  }

  async getBundle () {
    this.assertReady()
    await this.ensureLocalKeyMaterial()

    const [preKeys, signedPreKeys, kyberPreKeys] = await Promise.all([
      this.loadPreKeys(),
      this.loadSignedPreKeys(),
      this.loadKyberPreKeys()
    ])
    const signedPreKey = getLatestById(signedPreKeys)
    const kyberPreKey = getLatestById(kyberPreKeys)

    if (!preKeys.length || !signedPreKey || !kyberPreKey) {
      throw new Error('Signal key bundle is incomplete.')
    }

    return {
      userId: this.userId,
      deviceId: this.client.get_local_device_id(),
      registrationId: this.client.get_registration_id(),
      identityKey: bytesToBase64(this.client.get_identity_public_key()),
      signedPreKey: mapSignedPreKeyForBundle(signedPreKey),
      kyberPreKey: mapKyberPreKeyForBundle(kyberPreKey),
      oneTimePreKeys: preKeys.map(mapPreKeyForBundle).filter(Boolean)
    }
  }

  async establishSessionFromBundle (bundle) {
    this.assertReady()
    if (!bundle?.userId) throw new Error('Recipient Signal bundle is missing.')

    const recipientId = String(bundle.userId)
    const recipientDeviceId = Number(bundle.deviceId || DEFAULT_DEVICE_ID)
    const hasSession = await this.client.has_session(recipientId, recipientDeviceId)

    if (hasSession) return

    const preKey = bundle.oneTimePreKey || bundle.oneTimePreKeys?.[0]
    const signedPreKey = bundle.signedPreKey
    const kyberPreKey = bundle.kyberPreKey

    if (!signedPreKey || !kyberPreKey) throw new Error('Recipient Signal bundle is incomplete.')

    await this.client.process_pre_key_bundle(
      recipientId,
      recipientDeviceId,
      Number(bundle.registrationId),
      base64ToBytes(bundle.identityKey),
      Number(signedPreKey.id),
      base64ToBytes(signedPreKey.publicKey),
      base64ToBytes(signedPreKey.signature),
      preKey?.id ? Number(preKey.id) : undefined,
      preKey?.publicKey ? base64ToBytes(preKey.publicKey) : undefined,
      Number(kyberPreKey.id),
      base64ToBytes(kyberPreKey.publicKey),
      base64ToBytes(kyberPreKey.signature)
    )

    await this.saveSession(recipientId, recipientDeviceId)
  }

  async encryptDmMessage ({ recipientId, bundle, plaintext, clientMessageId }) {
    return this.runSignalOperation(async () => {
      this.assertReady()
      await this.establishSessionFromBundle(bundle)

      const recipientDeviceId = Number(bundle.deviceId || DEFAULT_DEVICE_ID)
      const ciphertext = await this.client.encrypt_message(
        String(recipientId || bundle.userId),
        recipientDeviceId,
        textEncoder.encode(String(plaintext))
      )

      await this.saveSession(String(recipientId || bundle.userId), recipientDeviceId)

      return {
        encrypted: {
          protocol: 'signal',
          version: 1,
          clientMessageId,
          ciphertext: bytesToBase64(ciphertext.body),
          messageType: ciphertext.message_type,
          senderDeviceId: this.client.get_local_device_id(),
          recipientDeviceId
        }
      }
    })
  }

  async decryptDmMessage (message) {
    return this.runSignalOperation(async () => {
      this.assertReady()
      if (!isEncryptedDmMessage(message)) return message

      const encrypted = message.contents.encrypted
      const senderId = message?.meta?.poster?.uuid || encrypted.senderId
      const senderDeviceId = Number(encrypted.senderDeviceId || DEFAULT_DEVICE_ID)

      if (!senderId) throw new Error('Encrypted DM sender is missing.')

      const plaintext = await this.client.decrypt_message(
        String(senderId),
        senderDeviceId,
        base64ToBytes(encrypted.ciphertext),
        Number(encrypted.messageType)
      )

      await this.saveSession(String(senderId), senderDeviceId)

      return {
        ...message,
        contents: {
          ...message.contents,
          text: textDecoder.decode(plaintext)
        }
      }
    })
  }
}

export const initializeSignalDmClient = async ({ userId, deviceId = DEFAULT_DEVICE_ID }) => {
  if (!userId) throw new Error('A user id is required to initialize encrypted DMs.')

  const moduleRef = await loadWasmModule()
  const signalClient = new PubSubSignalDmClient({
    SignalClient: moduleRef.SignalClient,
    userId,
    deviceId
  })

  return signalClient.initialize()
}
